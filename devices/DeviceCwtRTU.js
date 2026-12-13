"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const vrack2_core_1 = require("vrack2-core");
const DeviceRTU_1 = __importDefault(require("../../vrack2-modbus/devices/DeviceRTU"));
vrack2_core_1.ErrorManager.register('DeviceCwtRTU', 'V2CWT_RTU_EXCEPTION', 'CWT Modbus RTU device returned a Modbus exception response', {
    id: vrack2_core_1.Rule.string().description('Device id'),
    address: vrack2_core_1.Rule.number().description('Modbus slave address'),
    functionCode: vrack2_core_1.Rule.number().description('Modbus function code'),
    registerAddress: vrack2_core_1.Rule.number().description('Modbus register address'),
    quantity: vrack2_core_1.Rule.number().description('Requested count'),
    exceptionCode: vrack2_core_1.Rule.number().description('Modbus exception code'),
});
class DeviceCwtRTU extends DeviceRTU_1.default {
    description() {
        return 'Базовое CWT устройство для работы через ConverterBus/TCPProvider. Потомки реализуют update().';
    }
    checkOptions() {
        return {
            ...super.checkOptions(),
            invert: vrack2_core_1.Rule.boolean().default(false).description('Инвертировать состояние DI (0->1, 1->0)'),
            eachGate: vrack2_core_1.Rule.boolean().default(true).description('Отправлять значение в порты при каждом опросе. false — только при изменении'),
        };
    }
    outputs() {
        return {
            ...super.outputs(),
            status: vrack2_core_1.Port.standard().description('Состояние online/offline устройства'),
        };
    }
    async simpleRequest(cmd, addr, quantity, writeData) {
        // ModbusRTU.parseResponse бросает V2MODBUS_EXCEPTION на ответ-исключение —
        // перехватываем и превращаем в свою ошибку с контекстом регистра
        let resp;
        try {
            resp = await super.simpleRequest(cmd, addr, quantity, writeData);
        }
        catch (err) {
            const e = err;
            if (e.vShort !== 'V2MODBUS_EXCEPTION')
                throw err;
            throw vrack2_core_1.ErrorManager.make('V2CWT_RTU_EXCEPTION', {
                id: this.id,
                address: this.options.address,
                functionCode: e.functionCode ?? cmd,
                registerAddress: addr,
                quantity,
                exceptionCode: e.exceptionCode,
            }).add(err);
        }
        return resp;
    }
    async inputBus(provider) {
        try {
            await super.inputBus(provider);
            this.pushStatus(true);
        }
        catch (err) {
            this.pushStatus(false);
            throw err;
        }
    }
    pushStatus(value) {
        const status = this.ports.output.status;
        if (status)
            status.push(value);
    }
}
exports.default = DeviceCwtRTU;
