/**
 * Web Bluetooth manager for the PoooliPrint L1 mini thermal printer.
 *
 * Discovers the printer's GATT services/characteristics at connect time and
 * logs them to the debug console so the exact write characteristic can be
 * identified. Modular chunked send with inter-chunk delay to avoid BLE buffer
 * overflow.
 *
 * Includes Chrome-on-Linux specific diagnostics since Web Bluetooth on Linux
 * requires BlueZ running and can be gated behind chrome://flags.
 */

export type ConnStatus = 'disconnected' | 'connecting' | 'connected';

export interface BLELogEntry {
  time: string;
  level: 'info' | 'success' | 'warn' | 'error';
  message: string;
}

/**
 * Reports whether Web Bluetooth is available in the current browsing context.
 * Performs deeper checks than just `navigator.bluetooth` existence so we can
 * give Chrome-on-Linux users actionable hints.
 */
export function isWebBluetoothAvailable(): {
  available: boolean;
  hint?: string;
  detail?: string;
} {
  if (typeof navigator === 'undefined' || !('bluetooth' in navigator)) {
    return {
      available: false,
      hint:
        'Your browser does not expose Web Bluetooth. Use Chrome or Edge on desktop or Android.',
      detail: 'navigator.bluetooth is undefined.',
    };
  }

  // On Linux, Chrome exposes navigator.bluetooth only when BlueZ is active and
  // the feature is enabled. We can't probe further without calling requestDevice,
  // but we can note the platform.
  const ua = typeof navigator.userAgent === 'string' ? navigator.userAgent : '';
  const isLinux = ua.includes('Linux') && !ua.includes('Android');
  const isChrome = ua.includes('Chrome') && !ua.includes('Chromium');

  if (isLinux && isChrome) {
    return {
      available: true,
      hint:
        'On Chrome for Linux, Web Bluetooth requires BlueZ to be running and may need chrome://flags/#enable-experimental-web-platform-features enabled.',
      detail: 'Linux + Chrome detected.',
    };
  }

  return { available: true };
}

// Common thermal-printer / serial-over-BLE service UUIDs. These are hints only:
// the real PoooliPrint L1 service/characteristic UUIDs are discovered at
// runtime and logged, since they vary by firmware revision.
const COMMON_PRINTER_SERVICE_UUIDS: Array<string | number> = [
  '0000ffe0-0000-1000-8000-00805f9b34fb',
  '0000ffe1-0000-1000-8000-00805f9b34fb',
  '49535343-fe7d-4ae5-8fa9-9fafd205e455', // Nordic UART
  '00001800-0000-1000-8000-00805f9b34fb', // Generic Access
  '00001801-0000-1000-8000-00805f9b34fb', // Generic Attribute
  '6e400001-b5a3-f393-e0a9-e50e24dcca9e', // another common UART service
];

const LOG_LIMIT = 400;
const CHUNK_DELAY_MS = 10;

class BluetoothManager {
  private device: BluetoothDevice | null = null;
  private server: BluetoothRemoteGATTServer | null = null;
  private writeChar: BluetoothRemoteGATTCharacteristic | null = null;
  private status: ConnStatus = 'disconnected';
  private statusListeners = new Set<(status: ConnStatus) => void>();
  private logs: BLELogEntry[] = [];

  private now(): string {
    return new Date().toLocaleTimeString('en-US', { hour12: false });
  }

  private addLog(level: BLELogEntry['level'], message: string): void {
    const entry: BLELogEntry = { time: this.now(), level, message };
    this.logs.push(entry);
    if (this.logs.length > LOG_LIMIT) {
      this.logs.shift();
    }
    // Also surface to browser console for easier debugging
    if (level === 'error') {
      console.error('[PoooliStudio BLE]', message);
    } else if (level === 'warn') {
      console.warn('[PoooliStudio BLE]', message);
    } else {
      console.info('[PoooliStudio BLE]', message);
    }
  }

  getStatus(): ConnStatus {
    return this.status;
  }

  getLogs(): BLELogEntry[] {
    return this.logs.slice();
  }

  clearLogs(): void {
    this.logs = [];
  }

  getDeviceName(): string | null {
    return this.device?.name ?? null;
  }

  getWriteCharacteristic(): BluetoothRemoteGATTCharacteristic | null {
    return this.writeChar;
  }

  onStatusChange(listener: (status: ConnStatus) => void): () => void {
    this.statusListeners.add(listener);
    listener(this.status);
    return () => {
      this.statusListeners.delete(listener);
    };
  }

  private setStatus(status: ConnStatus): void {
    if (this.status === status) {
      return;
    }
    this.status = status;
    this.addLog(
      status === 'connected'
        ? 'success'
        : status === 'connecting'
          ? 'info'
          : 'warn',
      `Status: ${status}`,
    );
    for (const listener of this.statusListeners) {
      listener(status);
    }
  }

  /**
   * Try requestDevice with acceptAllDevices first, then fall back to
   * optionalServices-only if the browser rejects acceptAllDevices.
   */
  private async requestDeviceWithFallback(): Promise<BluetoothDevice> {
    let lastErr: unknown = null;

    // Attempt 1: acceptAllDevices + optionalServices
    try {
      this.addLog('info', 'Attempting device request (acceptAllDevices)...');
      return await navigator.bluetooth!.requestDevice({
        acceptAllDevices: true,
        optionalServices: COMMON_PRINTER_SERVICE_UUIDS,
      });
    } catch (err: unknown) {
      lastErr = err;
      this.addLog(
        'warn',
        `acceptAllDevices request failed: ${
          err instanceof Error ? err.message : String(err)
        }`,
      );
    }

    // Attempt 2: optionalServices only (some Chrome/Linux builds dislike acceptAllDevices)
    try {
      this.addLog('info', 'Attempting device request (optionalServices only)...');
      return await navigator.bluetooth!.requestDevice({
        optionalServices: COMMON_PRINTER_SERVICE_UUIDS,
      });
    } catch (err: unknown) {
      lastErr = err;
      this.addLog(
        'warn',
        `optionalServices request failed: ${
          err instanceof Error ? err.message : String(err)
        }`,
      );
    }

    throw lastErr;
  }

  async connect(): Promise<void> {
    if (this.status === 'connecting') {
      return;
    }

    // Pre-flight availability check with richer diagnostics.
    const availability = isWebBluetoothAvailable();
    if (!availability.available) {
      const msg = `Web Bluetooth is not available in this browser. ${availability.hint ?? ''}`;
      this.addLog('error', msg);
      throw new Error(msg);
    }

    if (!navigator.bluetooth) {
      const msg = 'navigator.bluetooth is undefined at call time.';
      this.addLog('error', msg);
      throw new Error(msg);
    }

    this.setStatus('connecting');

    try {
      this.addLog('info', 'Requesting Bluetooth device...');

      const device = await this.requestDeviceWithFallback();

      this.device = device;
      this.addLog(
        'info',
        `Selected: ${device.name ?? 'Unknown device'} (${device.id})`,
      );
      device.addEventListener('gattserverdisconnected', () =>
        this.handleDisconnect(),
      );

      this.addLog('info', 'Connecting to GATT server...');
      const server = await device.gatt!.connect();
      this.server = server;
      this.addLog('success', 'GATT server connected');

      await this.discoverServices(server);

      if (!this.writeChar) {
        this.addLog(
          'warn',
          'No writable characteristic found — sendBytes will fail until one is identified',
        );
      }

      this.setStatus('connected');
      this.addLog(
        'success',
        `Connected. Write characteristic: ${this.writeChar?.uuid ?? 'none'}`,
      );
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err);
      this.addLog('error', `Connection failed: ${message}`);
      this.setStatus('disconnected');

      // Chrome-on-Linux specific hints
      let hint = '';
      const ua = typeof navigator.userAgent === 'string' ? navigator.userAgent : '';
      if (ua.includes('Linux') && !ua.includes('Android')) {
        hint =
          '\n\nChrome on Linux troubleshooting:\n' +
          '1. Ensure Bluetooth is enabled in system settings.\n' +
          '2. Ensure BlueZ is running: sudo systemctl status bluetooth\n' +
          '3. In Chrome, visit chrome://flags/#enable-experimental-web-platform-features and enable it, then restart Chrome.\n' +
          '4. If using a Flatpak/Snap Chrome, it may lack BlueZ access — use the native .deb build of Chrome instead.';
      }

      throw new Error(message + hint);
    }
  }

  async disconnect(): Promise<void> {
    try {
      await this.server?.disconnect();
    } catch {
      /* ignore disconnect errors */
    }
    this.handleDisconnect();
  }

  private handleDisconnect(): void {
    this.device = null;
    this.server = null;
    this.writeChar = null;
    this.setStatus('disconnected');
    this.addLog('warn', 'Device disconnected');
  }

  /**
   * Discovers every GATT service and characteristic, logging UUIDs and
   * properties (write, writeWithoutResponse, notify, …) so the exact PoooliPrint
   * L1 write characteristic can be pinpointed from the Debug Console.
   */
  private async discoverServices(
    server: BluetoothRemoteGATTServer,
  ): Promise<void> {
    const services = await server.getPrimaryServices();
    this.addLog('info', `Discovered ${services.length} service(s)`);

    for (const service of services) {
      this.addLog('info', `Service: ${service.uuid}`);

      let characteristics: BluetoothRemoteGATTCharacteristic[];
      try {
        characteristics = await service.getCharacteristics();
      } catch {
        this.addLog(
          'warn',
          `  Could not read characteristics for ${service.uuid}`,
        );
        continue;
      }

      for (const ch of characteristics) {
        const props: string[] = [];
        if (ch.properties.broadcast) {
          props.push('broadcast');
        }
        if (ch.properties.read) {
          props.push('read');
        }
        if (ch.properties.write) {
          props.push('write');
        }
        if (ch.properties.writeWithoutResponse) {
          props.push('writeWithoutResponse');
        }
        if (ch.properties.notify) {
          props.push('notify');
        }
        if (ch.properties.indicate) {
          props.push('indicate');
        }

        this.addLog(
          'info',
          `  Characteristic: ${ch.uuid} [${props.join(', ') || '—'}]`,
        );

        // Heuristic: first writable characteristic becomes the print target.
        if (
          !this.writeChar &&
          (ch.properties.writeWithoutResponse || ch.properties.write)
        ) {
          this.writeChar = ch;
          this.addLog('info', `    ^ selected as write characteristic`);
        }
      }
    }
  }

  /**
   * Send bytes to the printer in chunks with a small delay between chunks to
   * prevent BLE buffer overflow.
   */
  async sendBytes(data: Uint8Array, chunkSize = 64): Promise<void> {
    if (!this.writeChar) {
      throw new Error(
        'No writable characteristic found. Open the Debug Console to inspect discovered characteristics.',
      );
    }
    if (this.status !== 'connected') {
      throw new Error('Printer is not connected');
    }
    if (data.length === 0) {
      return;
    }

    const chunks: Uint8Array[] = [];
    for (let i = 0; i < data.length; i += chunkSize) {
      chunks.push(data.slice(i, i + chunkSize));
    }

    this.addLog(
      'info',
      `Sending ${data.length} bytes in ${chunks.length} chunk(s) of ${chunkSize}`,
    );

    for (let i = 0; i < chunks.length; i++) {
      const chunk = chunks[i];
      try {
        await this.writeChar.writeValue(chunk as unknown as BufferSource);
        this.addLog(
          'info',
          `Sent chunk ${i + 1}/${chunks.length} (${
            chunk.length
          } bytes, offset ${i * chunkSize})`,
        );
      } catch (err: unknown) {
        const message = err instanceof Error ? err.message : String(err);
        this.addLog(
          'error',
          `Write failed at chunk ${i + 1}/${chunks.length}: ${message}`,
        );
        throw new Error(message);
      }

      if (i + 1 < chunks.length) {
        await new Promise((resolve) =>
          setTimeout(resolve, CHUNK_DELAY_MS),
        );
      }
    }

    this.addLog('success', `Transfer complete: ${data.length} bytes`);
  }
}

export const bluetooth = new BluetoothManager();
