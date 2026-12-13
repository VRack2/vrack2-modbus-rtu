import { BasicPort, BasicType, ErrorManager, Port, Rule } from 'vrack2-core'

import DeviceRTU from '../../vrack2-modbus/devices/DeviceRTU'

ErrorManager.register('DeviceCwtRTU', 'V2CWT_RTU_EXCEPTION',
  'CWT Modbus RTU device returned a Modbus exception response', {
  id: Rule.string().description('Device id'),
  address: Rule.number().description('Modbus slave address'),
  functionCode: Rule.number().description('Modbus function code'),
  registerAddress: Rule.number().description('Modbus register address'),
  quantity: Rule.number().description('Requested count'),
  exceptionCode: Rule.number().description('Modbus exception code'),
})

export default class DeviceCwtRTU extends DeviceRTU {

  description(): string {
    return 'Базовое CWT устройство для работы через ConverterBus/TCPProvider. Потомки реализуют update().'
  }

  checkOptions(): { [key: string]: BasicType } {
    return {
      ...super.checkOptions(),
      invert: Rule.boolean().default(false).description('Инвертировать состояние DI (0->1, 1->0)'),
      eachGate: Rule.boolean().default(true).description('Отправлять значение в порты при каждом опросе. false — только при изменении'),
    }
  }

  outputs(): { [key: string]: BasicPort } {
    return {
      ...super.outputs(),
      status: Port.standard().description('Состояние online/offline устройства'),
    }
  }

  async simpleRequest(cmd: number, addr: number, quantity: number, writeData?: number[]) {
    // ModbusRTU.parseResponse бросает V2MODBUS_EXCEPTION на ответ-исключение —
    // перехватываем и превращаем в свою ошибку с контекстом регистра
    let resp
    try {
      resp = await super.simpleRequest(cmd, addr, quantity, writeData)
    } catch (err) {
      const e = err as { vShort?: string; functionCode?: number; exceptionCode?: number }
      if (e.vShort !== 'V2MODBUS_EXCEPTION') throw err
      throw ErrorManager.make('V2CWT_RTU_EXCEPTION', {
        id: this.id,
        address: this.options.address,
        functionCode: e.functionCode ?? cmd,
        registerAddress: addr,
        quantity,
        exceptionCode: e.exceptionCode,
      }).add(err as Error)
    }

    return resp
  }

  async inputBus(provider: any): Promise<void> {
    try {
      await super.inputBus(provider)
      this.pushStatus(true)
    } catch (err) {
      this.pushStatus(false)
      throw err
    }
  }

  protected pushStatus(value: boolean): void {
    const status = (this.ports.output as any).status
    if (status) status.push(value)
  }
}
