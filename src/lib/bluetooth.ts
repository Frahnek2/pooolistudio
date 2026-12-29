/**
 * Web Bluetooth manager for the PoooliPrint L1 mini thermal printer.
 *
 * Discovers the printer's GATT services/characteristics at connect time and
 * logs them to the debug console so the exact write characteristic can be
 * identified. Modular chunked send with inter-chunk delay to avoid BLE buffer
 * overflow.
 */

export type ConnStatus = 'disconnected' | 'connecting' | 'connected';

export interface BLELogEntry {
  time: string;
  level: 'info' | 'success' | 'warn' | 'error';
  message: string;
}

/**
 * Reports whether Web Bluetooth is available in the current browsing context.
 * Only checks for the existence of navigator.bluetooth; the actual
 * requestDevice() call will enforce secure-context and permission requirements
 * and surface the real error if it fails.
 */
export function isWebBluetoothAvailable(): { available: boolean; hint?: string } {
  if (typeof navigator === 'undefined' || !('bluetooth' in navigator)) {
    return {
      available: false,
      hint: 'Your browser does not support Web Bluetooth. Use Chrome or Edge on desktop or Android.',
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

  async connect(): Promise<void> {
    if (this.status === 'connecting') {
      return;
    }
    if (!navigator.bluetooth) {
      const info = isWebBluetoothAvailable();
      throw new Error(
        `Web Bluetooth is not available in this browser. ${info.hint ?? ''}`,
      );
    }

    this.setStatus('connecting');

    try {
      this.addLog('info', 'Requesting Bluetooth device...');

      const device = await navigator.bluetooth.requestDevice({
        // acceptAllDevices lets us pair with the PoooliPrint L1 even when its
        // advertised service UUIDs are unknown; optionalServices hints common
        // thermal printer / serial UUIDs for graceful filtering.
        acceptAllDevices: true,
        optionalServices: COMMON_PRINTER_SERVICE_UUIDS,
      });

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
      throw new Error(message);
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
