import { BasicType } from 'vrack2-core';
import ModbusRegisterRTU from '../classes/register/ModbusRegisterRTU';
import { RegisterGroup } from '../classes/register/map';
export default class MB318WRTU extends ModbusRegisterRTU {
    description(): string;
    checkOptions(): {
        [key: string]: BasicType;
    };
    protected registerGroups(): RegisterGroup[];
}
