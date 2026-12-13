"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const vrack2_core_1 = require("vrack2-core");
const ModbusRegisterRTU_1 = __importDefault(require("../classes/register/ModbusRegisterRTU"));
const cwt_map_1 = require("./cwt.map");
const map_1 = require("../classes/register/map");
class MB308LRTU extends ModbusRegisterRTU_1.default {
    description() {
        return 'CWT MB308L RTU через `vrack2-net.ConverterBus`. Читает дискретные входы командой `0x02`.\n\n' + (0, map_1.renderRegisterMap)(this.registerGroups());
    }
    checkOptions() {
        return {
            ...super.checkOptions(),
            countDI: vrack2_core_1.Rule.number().integer().default(24).min(1).max(32).description('Количество обрабатываемых DI (Modbus читает байтами)'),
        };
    }
    registerGroups() {
        return [(0, cwt_map_1.cwtDI)('countDI', 24)];
    }
}
exports.default = MB308LRTU;
