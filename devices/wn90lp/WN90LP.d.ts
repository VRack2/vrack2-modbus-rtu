import ModbusRegisterRTU from '../classes/register/ModbusRegisterRTU';
import { RegisterGroup } from '../classes/register/map';
interface MemoryList {
    name: string;
    length?: number;
    method?: keyof Buffer;
    transform?: (value: number) => any;
}
declare class PressureTrend {
    private readonly windowMs;
    private readonly smoothMs;
    private readonly risingThreshold;
    private readonly fallingThreshold;
    private data;
    add(pressure: number): void;
    getTrend(): {
        trend: string;
        delta: number | null;
    };
    private _getAvg;
}
declare class WindAggregator {
    private windowMs;
    private gustThreshold;
    private data;
    constructor(windowMinutes?: number, gustThreshold?: number);
    addReading(speed: number): void;
    getForecastFormat(): string;
    private _mean;
    private _round;
}
export default class WN90LP extends ModbusRegisterRTU {
    description(): string;
    WindAggregator: WindAggregator;
    PressureTrend: PressureTrend;
    onRegister(): void;
    speeds: {
        [key: number]: number;
    };
    connMem: Array<MemoryList>;
    protected registerGroups(): RegisterGroup[];
    update(): Promise<void>;
    degreesToDirection(degrees: number, locale?: 'ru' | 'en'): string;
    getFeelsLikeText(tempC: number, humidity: number, windSpeedMs?: number): {
        real: number;
        feels: number;
    } | {
        real: number;
        feels?: undefined;
    };
    fillBufferData(dataList: Array<MemoryList>, buf: Buffer, resultObject?: Record<string, any>): void;
}
export {};
