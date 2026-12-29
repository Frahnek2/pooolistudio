// Minimal ambient type declarations for the Web Bluetooth API, which is not
// part of the standard DOM type library.

declare global {
  interface CharacteristicProperties {
    broadcast: boolean;
    read: boolean;
    write: boolean;
    writeWithoutResponse: boolean;
    notify: boolean;
    indicate: boolean;
    signedWrite: boolean;
    reliableWrite: boolean;
    writableAuxiliaries: boolean;
  }

  interface BluetoothRemoteGATTCharacteristic {
    readonly uuid: string;
    readonly properties: CharacteristicProperties;
    writeValue(data: BufferSource): Promise<void>;
  }

  interface BluetoothRemoteGATTService {
    readonly uuid: string;
    getCharacteristics(): Promise<BluetoothRemoteGATTCharacteristic[]>;
  }

  interface BluetoothRemoteGATTServer {
    readonly connected: boolean;
    readonly device: BluetoothDevice;
    connect(): Promise<BluetoothRemoteGATTServer>;
    disconnect(): void;
    getPrimaryServices(serviceUUID?: string | number): Promise<BluetoothRemoteGATTService[]>;
  }

  interface BluetoothDevice {
    readonly id: string;
    readonly name: string | null;
    readonly gatt: BluetoothRemoteGATTServer;
    addEventListener(type: string, listener: EventListenerOrEventListenerObject): void;
    removeEventListener(type: string, listener: EventListenerOrEventListenerObject): void;
  }

  interface RequestDeviceOptions {
    acceptAllDevices?: boolean;
    optionalServices?: Array<string | number>;
    filters?: unknown;
  }

  interface Bluetooth {
    requestDevice(options: RequestDeviceOptions): Promise<BluetoothDevice>;
  }

  interface Navigator {
    bluetooth?: Bluetooth;
  }
}

export {};
