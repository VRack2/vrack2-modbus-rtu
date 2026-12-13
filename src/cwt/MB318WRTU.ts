import { BasicType, Rule } from 'vrack2-core'
import ModbusRegisterRTU from '../classes/register/ModbusRegisterRTU'
import { cwtAI, cwtDI, cwtPT } from './cwt.map'
import { RegisterGroup, renderRegisterMap } from '../classes/register/map'

export default class MB318WRTU extends ModbusRegisterRTU {

  description(): string {
    return 'CWT MB318W RTU через `vrack2-net.ConverterBus`. Читает AI, PT100 и DI.\n\n' + renderRegisterMap(this.registerGroups())
  }

  checkOptions(): { [key: string]: BasicType } {
    return {
      ...super.checkOptions(),
      countAI: Rule.number().integer().default(8).min(1).max(8).description('Количество аналоговых входов AI'),
      countPt: Rule.number().integer().default(8).min(1).max(8).description('Количество входов PT100'),
      countDI: Rule.number().integer().default(8).min(1).max(8).description('Количество дискретных входов DI'),
    }
  }

  protected registerGroups(): RegisterGroup[] {
    return [
      cwtAI('countAI', 8),
      cwtPT('countPt', 8),
      cwtDI('countDI', 8),
    ]
  }
}
