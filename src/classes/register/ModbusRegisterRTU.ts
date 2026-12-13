import { BasicPort, BasicType, Rule } from 'vrack2-core'
import DeviceRTU from '../../../../vrack2-modbus/devices/DeviceRTU'
import { RegisterGroup, buildMetrics, buildOutputs, initializeRegisterShares, renderRegisterMap } from './map'
import { applyRegisterMap } from './engine'

export default class ModbusRegisterRTU extends DeviceRTU {

  description(): string {
    return 'Базовое Modbus RTU устройство на основе register-map.\n\n' + renderRegisterMap(this.registerGroups())
  }

  checkOptions(): { [key: string]: BasicType } {
    return {
      ...super.checkOptions(),
      eachGate: Rule.boolean().default(true).description('Отправлять значение в порты при каждом опросе. false — только при изменении'),
    }
  }

  outputs(): { [key: string]: BasicPort } {
    return {
      ...super.outputs(),
      ...buildOutputs(this.registerGroups(), this.options),
    }
  }

  metrics(): { [key: string]: any } {
    return {
      ...super.metrics(),
      ...buildMetrics(this.registerGroups(), this.options),
    }
  }

  onRegister(): void {
    super.onRegister()
    initializeRegisterShares(this, this.registerGroups())
  }

  protected registerGroups(): RegisterGroup[] {
    return []
  }

  async update(): Promise<void> {
    await applyRegisterMap(this, this.registerGroups())
  }
}
