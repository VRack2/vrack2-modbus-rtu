"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const vrack2_core_1 = require("vrack2-core");
const DeviceRTU_1 = __importDefault(require("../../../../vrack2-modbus/devices/DeviceRTU"));
const map_1 = require("./map");
const engine_1 = require("./engine");
class ModbusRegisterRTU extends DeviceRTU_1.default {
    description() {
        return 'Базовое Modbus RTU устройство на основе register-map.\n\n' + (0, map_1.renderRegisterMap)(this.registerGroups());
    }
    checkOptions() {
        return {
            ...super.checkOptions(),
            eachGate: vrack2_core_1.Rule.boolean().default(true).description('Отправлять значение в порты при каждом опросе. false — только при изменении'),
        };
    }
    outputs() {
        return {
            ...super.outputs(),
            ...(0, map_1.buildOutputs)(this.registerGroups(), this.options),
        };
    }
    metrics() {
        return {
            ...super.metrics(),
            ...(0, map_1.buildMetrics)(this.registerGroups(), this.options),
        };
    }
    onRegister() {
        super.onRegister();
        (0, map_1.initializeRegisterShares)(this, this.registerGroups());
    }
    registerGroups() {
        return [];
    }
    async update() {
        await (0, engine_1.applyRegisterMap)(this, this.registerGroups());
    }
}
exports.default = ModbusRegisterRTU;
