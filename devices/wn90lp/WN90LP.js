"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const vrack2_core_1 = require("vrack2-core");
const ModbusRegisterRTU_1 = __importDefault(require("../classes/register/ModbusRegisterRTU"));
const map_1 = require("../classes/register/map");
const engine_1 = require("../classes/register/engine");
class PressureTrend {
    constructor() {
        this.windowMs = 6 * 60 * 60 * 1000;
        this.smoothMs = 10 * 60 * 1000;
        this.risingThreshold = 3.0;
        this.fallingThreshold = 3.0;
        this.data = [];
    }
    add(pressure) {
        const now = Date.now();
        this.data.push({ time: now, pressure });
        const cutoff = now - (this.windowMs + this.smoothMs);
        this.data = this.data.filter(item => item.time >= cutoff);
    }
    getTrend() {
        if (this.data.length === 0)
            return { trend: 'данные отсутствуют', delta: null };
        const now = Date.now();
        const pastCenter = now - this.windowMs;
        const currentAvg = this._getAvg(now - this.smoothMs, now);
        if (currentAvg === null)
            return { trend: 'nodata', delta: null };
        const pastAvg = this._getAvg(pastCenter - this.smoothMs / 2, pastCenter + this.smoothMs / 2);
        if (pastAvg === null)
            return { trend: 'nodata', delta: null };
        const delta = Math.round((currentAvg - pastAvg) * 10) / 10;
        if (delta > this.risingThreshold)
            return { trend: 'up', delta };
        if (delta < -this.fallingThreshold)
            return { trend: 'down', delta };
        return { trend: 'mid', delta };
    }
    _getAvg(start, end) {
        const points = this.data.filter(item => item.time >= start && item.time <= end);
        return points.length > 0
            ? points.reduce((sum, p) => sum + p.pressure, 0) / points.length
            : null;
    }
}
class WindAggregator {
    constructor(windowMinutes = 10, gustThreshold = 1.5) {
        this.data = [];
        this.windowMs = windowMinutes * 60 * 1000;
        this.gustThreshold = gustThreshold;
    }
    addReading(speed) {
        const now = Date.now();
        this.data.push({ timestamp: now, speed });
        const cutoff = now - this.windowMs;
        this.data = this.data.filter(item => item.timestamp >= cutoff);
    }
    getForecastFormat() {
        if (this.data.length === 0)
            return '—';
        const speeds = this.data.map(d => d.speed);
        const avg = this._round(this._mean(speeds));
        const max = this._round(Math.max(...speeds));
        const min = this._round(Math.min(...speeds));
        const gusts = speeds.filter(s => s >= avg * this.gustThreshold);
        const hasGusts = gusts.length > Math.floor(this.data.length * 0.1);
        const maxGust = hasGusts ? this._round(Math.max(...gusts)) : null;
        if (maxGust && maxGust > avg + 2) {
            return `${avg}–${max} м/с, порывы до ${maxGust} м/с`;
        }
        if (max - min >= 3) {
            return `${min}–${max} м/с`;
        }
        return `${avg} м/с`;
    }
    _mean(values) {
        return values.reduce((a, b) => a + b, 0) / values.length;
    }
    _round(value) {
        return Math.round(value * 10) / 10;
    }
}
vrack2_core_1.ErrorManager.register('WN90LP', 'V2WN90LP_BUFFER_TOO_SHORT', 'Modbus response buffer is too short for the configured WN90LP field', {
    name: vrack2_core_1.Rule.string().description('Field name'),
    length: vrack2_core_1.Rule.number().description('Field length in bytes'),
    offset: vrack2_core_1.Rule.number().description('Buffer offset'),
});
vrack2_core_1.ErrorManager.register('WN90LP', 'V2WN90LP_BAD_DIRECTION', 'WN90LP returned an invalid wind direction angle', {
    degrees: vrack2_core_1.Rule.number().description('Wind direction in degrees'),
});
class WN90LP extends ModbusRegisterRTU_1.default {
    constructor() {
        super(...arguments);
        this.WindAggregator = new WindAggregator(10, 1.5);
        this.PressureTrend = new PressureTrend();
        this.speeds = {
            1: 4800,
            2: 9600,
            3: 19200,
            4: 115200
        };
        this.connMem = [
            { name: 'model' },
            { name: 'speed', transform: (val) => { return this.speeds[val]; } },
            { name: 'address' },
        ];
    }
    description() {
        return 'WN90LP через ConverterBus. Register-часть описана картой регистров, производные значения считаются отдельно.\n\n' + (0, map_1.renderRegisterMap)(this.registerGroups());
    }
    onRegister() {
        super.onRegister();
        this.shares.sensor = {
            light: 0,
            uvIndex: 0,
            temperature: 20,
            humidity: 20,
            windspeed: 0,
            gustspeed: 0,
            direction: 0,
            rain: 0,
            pressure: 1000,
        };
        this.shares.likeA = 0;
        this.shares.direct = '';
        this.shares.wind = {};
        this.shares.pressure = 1000;
        this.shares.updated = false;
    }
    registerGroups() {
        const general = {
            kind: 'numeric',
            id: 'sensor',
            title: 'Sensor block',
            func: 0x03,
            address: 0x0165,
            shareObject: 'sensor',
            items: [
                { name: 'light', title: 'light', scale: 10, unit: 'lux', metric: 'light' },
                { name: 'uvIndex', title: 'UV index', scale: 0.1, unit: 'uvi', metric: 'uvIndex' },
                { name: 'temperature', title: 'temperature', offset: 400, scale: 0.1, unit: 'C', metric: 'temperature' },
                { name: 'humidity', title: 'humidity', unit: '%', metric: 'humidity' },
                { name: 'windspeed', title: 'wind speed', scale: 0.1, unit: 'm/s', metric: 'windspeed' },
                { name: 'gustspeed', title: 'gust speed', scale: 0.1, unit: 'm/s', metric: 'gustspeed' },
                { name: 'direction', title: 'direction', unit: '°', metric: 'direction' },
                { name: 'rain', title: 'rain', scale: 0.1, unit: 'mm', metric: 'rain' },
                { name: 'pressure', title: 'pressure', scale: 0.1, unit: 'hPa', metric: 'pressure' },
            ],
        };
        return [general];
    }
    async update() {
        await this.runQueue();
        const respConn = await this.simpleRequest(0x03, 0x0160, 0x03);
        this.fillBufferData(this.connMem, respConn.data, this.shares);
        await (0, engine_1.applyRegisterMap)(this, this.registerGroups());
        this.shares.direct = this.degreesToDirection(this.shares.sensor.direction);
        this.shares.likeA = this.getFeelsLikeText(this.shares.sensor.temperature, this.shares.sensor.humidity, this.shares.sensor.windspeed);
        this.WindAggregator.addReading(this.shares.sensor.windspeed);
        this.PressureTrend.add(this.shares.sensor.pressure);
        this.shares.wind = this.WindAggregator.getForecastFormat();
        this.shares.pressure = this.PressureTrend.getTrend();
        this.shares.updated = Date.now();
    }
    degreesToDirection(degrees, locale = 'ru') {
        if (degrees < 0 || degrees >= 360) {
            throw vrack2_core_1.ErrorManager.make('V2WN90LP_BAD_DIRECTION', { degrees });
        }
        const directions = {
            ru: ['С', 'СВ', 'В', 'ЮВ', 'Ю', 'ЮЗ', 'З', 'СЗ'],
            en: ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW']
        };
        const index = Math.floor(((degrees + 22.5) % 360) / 45) % 8;
        return directions[locale][index];
    }
    getFeelsLikeText(tempC, humidity, windSpeedMs = 0) {
        let feelsLike = tempC;
        if (tempC <= 10 && windSpeedMs > 1.3) {
            const v = windSpeedMs * 3.6;
            feelsLike = 13.12 + 0.6215 * tempC
                - 11.37 * Math.pow(v, 0.16)
                + 0.3965 * tempC * Math.pow(v, 0.16);
        }
        else if (tempC >= 27 && humidity >= 40) {
            const t = tempC, rh = humidity;
            feelsLike = -8.7847 + 1.6114 * t + 2.3385 * rh
                - 0.1461 * t * rh - 0.0123 * t * t
                - 0.0164 * rh * rh + 0.0022 * t * t * rh
                + 0.0007 * t * rh * rh - 0.00000358 * t * t * rh * rh;
        }
        const real = Math.round(tempC);
        const feels = Math.round(feelsLike);
        return Math.abs(real - feels) >= 1
            ? { real, feels }
            : { real };
    }
    fillBufferData(dataList, buf, resultObject = {}) {
        let offset = 0;
        for (let { length, name, method, transform } of dataList) {
            if (length === undefined)
                length = 2;
            if (method === undefined)
                method = 'readInt16BE';
            if (offset + length > buf.length) {
                throw vrack2_core_1.ErrorManager.make('V2WN90LP_BUFFER_TOO_SHORT', { name, length, offset });
            }
            if (typeof buf[method] !== 'function') {
                throw vrack2_core_1.ErrorManager.make('V2WN90LP_BUFFER_TOO_SHORT', { name, length, offset });
            }
            // @ts-expect-error: метод точно существует по проверке выше
            let value = buf[method](offset);
            if (transform)
                value = transform(value);
            resultObject[name] = value;
            offset += length;
        }
    }
}
exports.default = WN90LP;
