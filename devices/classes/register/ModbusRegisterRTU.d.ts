import { BasicPort, BasicType } from 'vrack2-core';
import DeviceRTU from '../../../../vrack2-modbus/devices/DeviceRTU';
import { RegisterGroup } from './map';
export default class ModbusRegisterRTU extends DeviceRTU {
    description(): string;
    checkOptions(): {
        [key: string]: BasicType;
    };
    outputs(): {
        [key: string]: BasicPort;
    };
    metrics(): {
        [key: string]: any;
    };
    onRegister(): void;
    protected registerGroups(): RegisterGroup[];
    update(): Promise<void>;
}
