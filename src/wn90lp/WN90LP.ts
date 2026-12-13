import { ErrorManager, Rule } from 'vrack2-core'
import ModbusRegisterRTU from '../classes/register/ModbusRegisterRTU'
import { NumericRegisterGroup, RegisterGroup, renderRegisterMap } from '../classes/register/map'
import { applyRegisterMap } from '../classes/register/engine'

interface MemoryList {
  name: string;
  length?: number;
  method?: keyof Buffer;
  transform?: (value: number) => any;
}

class PressureTrend {
  private readonly windowMs = 6 * 60 * 60 * 1000;
  private readonly smoothMs = 10 * 60 * 1000;
  private readonly risingThreshold = 3.0;
  private readonly fallingThreshold = 3.0;
  private data: { time: number; pressure: number }[] = [];

  add(pressure: number): void {
    const now = Date.now();
    this.data.push({ time: now, pressure });
    const cutoff = now - (this.windowMs + this.smoothMs);
    this.data = this.data.filter(item => item.time >= cutoff);
  }

  getTrend(): { trend: string; delta: number | null } {
    if (this.data.length === 0) return { trend: 'данные отсутствуют', delta: null };

    const now = Date.now();
    const pastCenter = now - this.windowMs;

    const currentAvg = this._getAvg(now - this.smoothMs, now);
    if (currentAvg === null) return { trend: 'nodata', delta: null };

    const pastAvg = this._getAvg(pastCenter - this.smoothMs / 2, pastCenter + this.smoothMs / 2);
    if (pastAvg === null) return { trend: 'nodata', delta: null };

    const delta = Math.round((currentAvg - pastAvg) * 10) / 10;

    if (delta > this.risingThreshold) return { trend: 'up', delta };
    if (delta < -this.fallingThreshold) return { trend: 'down', delta };
    return { trend: 'mid', delta };
  }

  private _getAvg(start: number, end: number): number | null {
    const points = this.data.filter(item => item.time >= start && item.time <= end);
    return points.length > 0
      ? points.reduce((sum, p) => sum + p.pressure, 0) / points.length
      : null;
  }
}

class WindAggregator {
  private windowMs: number;
  private gustThreshold: number;
  private data: Array<{ timestamp: number; speed: number }> = [];

  constructor(windowMinutes = 10, gustThreshold = 1.5) {
    this.windowMs = windowMinutes * 60 * 1000;
    this.gustThreshold = gustThreshold;
  }

  addReading(speed: number): void {
    const now = Date.now();
    this.data.push({ timestamp: now, speed });

    const cutoff = now - this.windowMs;
    this.data = this.data.filter(item => item.timestamp >= cutoff);
  }

  getForecastFormat(): string {
    if (this.data.length === 0) return '—';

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

  private _mean(values: number[]): number {
    return values.reduce((a, b) => a + b, 0) / values.length;
  }

  private _round(value: number): number {
    return Math.round(value * 10) / 10;
  }
}

ErrorManager.register(
  'WN90LP',
  'V2WN90LP_BUFFER_TOO_SHORT',
  'Modbus response buffer is too short for the configured WN90LP field',
  {
    name: Rule.string().description('Field name'),
    length: Rule.number().description('Field length in bytes'),
    offset: Rule.number().description('Buffer offset'),
  }
)

ErrorManager.register(
  'WN90LP',
  'V2WN90LP_BAD_DIRECTION',
  'WN90LP returned an invalid wind direction angle',
  {
    degrees: Rule.number().description('Wind direction in degrees'),
  }
)

export default class WN90LP extends ModbusRegisterRTU {

  description(): string {
    return 'WN90LP через ConverterBus. Register-часть описана картой регистров, производные значения считаются отдельно.\n\n' + renderRegisterMap(this.registerGroups())
  }

  WindAggregator = new WindAggregator(10, 1.5)
  PressureTrend = new PressureTrend()

  onRegister(): void {
    super.onRegister()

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
    }

    this.shares.likeA = 0
    this.shares.direct = ''
    this.shares.wind = {}
    this.shares.pressure = 1000
    this.shares.updated = false
  }

  speeds: { [key: number]: number } = {
    1: 4800,
    2: 9600,
    3: 19200,
    4: 115200
  }

  connMem: Array<MemoryList> = [
    { name: 'model' },
    { name: 'speed', transform: (val: number) => { return this.speeds[val] } },
    { name: 'address' },
  ]

  protected registerGroups(): RegisterGroup[] {
    const general: NumericRegisterGroup = {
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
    }

    return [general]
  }

  async update(): Promise<void> {
    await this.runQueue()

    const respConn = await this.simpleRequest(0x03, 0x0160, 0x03)
    this.fillBufferData(this.connMem, respConn.data, this.shares)

    await applyRegisterMap(this, this.registerGroups())

    this.shares.direct = this.degreesToDirection(this.shares.sensor.direction)
    this.shares.likeA = this.getFeelsLikeText(this.shares.sensor.temperature, this.shares.sensor.humidity, this.shares.sensor.windspeed)

    this.WindAggregator.addReading(this.shares.sensor.windspeed)
    this.PressureTrend.add(this.shares.sensor.pressure)

    this.shares.wind = this.WindAggregator.getForecastFormat()
    this.shares.pressure = this.PressureTrend.getTrend()
    this.shares.updated = Date.now()
  }

  degreesToDirection(degrees: number, locale: 'ru' | 'en' = 'ru'): string {
    if (degrees < 0 || degrees >= 360) {
      throw ErrorManager.make('V2WN90LP_BAD_DIRECTION', { degrees })
    }

    const directions = {
      ru: ['С', 'СВ', 'В', 'ЮВ', 'Ю', 'ЮЗ', 'З', 'СЗ'],
      en: ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW']
    };

    const index = Math.floor(((degrees + 22.5) % 360) / 45) % 8;
    return directions[locale][index];
  }

  getFeelsLikeText(tempC: number, humidity: number, windSpeedMs: number = 0) {
    let feelsLike = tempC;

    if (tempC <= 10 && windSpeedMs > 1.3) {
      const v = windSpeedMs * 3.6;
      feelsLike = 13.12 + 0.6215 * tempC
                  - 11.37 * Math.pow(v, 0.16)
                  + 0.3965 * tempC * Math.pow(v, 0.16);
    }
    else if (tempC >= 27 && humidity >= 40) {
      const t = tempC, rh = humidity;
      feelsLike = -8.7847 + 1.6114*t + 2.3385*rh
                  - 0.1461*t*rh - 0.0123*t*t
                  - 0.0164*rh*rh + 0.0022*t*t*rh
                  + 0.0007*t*rh*rh - 0.00000358*t*t*rh*rh;
    }

    const real = Math.round(tempC);
    const feels = Math.round(feelsLike);

    return Math.abs(real - feels) >= 1
      ? { real, feels }
      : { real }
  }

  fillBufferData(
    dataList: Array<MemoryList>,
    buf: Buffer,
    resultObject: Record<string, any> = {}
  ) {
    let offset = 0;

    for (let { length, name, method, transform } of dataList) {
      if (length === undefined) length = 2
      if (method === undefined) method = 'readInt16BE'

      if (offset + length > buf.length) {
        throw ErrorManager.make('V2WN90LP_BUFFER_TOO_SHORT', { name, length, offset })
      }

      if (typeof buf[method] !== 'function') {
        throw ErrorManager.make('V2WN90LP_BUFFER_TOO_SHORT', { name, length, offset })
      }

      // @ts-expect-error: метод точно существует по проверке выше
      let value = buf[method](offset);
      if (transform) value = transform(value);

      resultObject[name] = value;
      offset += length;
    }
  }
}
