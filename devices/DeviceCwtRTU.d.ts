import { BasicPort, BasicType } from 'vrack2-core';
import DeviceRTU from '../../vrack2-modbus/devices/DeviceRTU';
export default class DeviceCwtRTU extends DeviceRTU {
    description(): string;
    checkOptions(): {
        [key: string]: BasicType;
    };
    outputs(): {
        [key: string]: BasicPort;
    };
    simpleRequest(cmd: number, addr: number, quantity: number, writeData?: number[]): Promise<import("../../vrack2-modbus/devices/classes/ModbusRTU").ModbusResponse>;
    inputBus(provider: any): Promise<void>;
    protected pushStatus(value: boolean): void;
}
