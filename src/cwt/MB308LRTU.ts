import { BasicType, Rule } from 'vrack2-core'
import ModbusRegisterRTU from '../classes/register/ModbusRegisterRTU'
import { cwtDI } from './cwt.map'
import { RegisterGroup, renderRegisterMap } from '../classes/register/map'

export default class MB308LRTU extends ModbusRegisterRTU {

  description(): string {
    return 'CWT MB308L RTU через `vrack2-net.ConverterBus`. Читает дискретные входы командой `0x02`.\n\n' + renderRegisterMap(this.registerGroups())
  }

  checkOptions(): { [key: string]: BasicType } {
    return {
      ...super.checkOptions(),
      countDI: Rule.number().integer().default(24).min(1).max(32).description('Количество обрабатываемых DI (Modbus читает байтами)'),
    }
  }

  protected registerGroups(): RegisterGroup[] {
    return [cwtDI('countDI', 24)]
  }
}
