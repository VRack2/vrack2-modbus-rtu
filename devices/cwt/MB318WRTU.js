"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const vrack2_core_1 = require("vrack2-core");
const ModbusRegisterRTU_1 = __importDefault(require("../classes/register/ModbusRegisterRTU"));
const cwt_map_1 = require("./cwt.map");
const map_1 = require("../classes/register/map");
class MB318WRTU extends ModbusRegisterRTU_1.default {
    description() {
        return 'CWT MB318W RTU через `vrack2-net.ConverterBus`. Читает AI, PT100 и DI.\n\n' + (0, map_1.renderRegisterMap)(this.registerGroups());
    }
    checkOptions() {
        return {
            ...super.checkOptions(),
            countAI: vrack2_core_1.Rule.number().integer().default(8).min(1).max(8).description('Количество аналоговых входов AI'),
            countPt: vrack2_core_1.Rule.number().integer().default(8).min(1).max(8).description('Количество входов PT100'),
            countDI: vrack2_core_1.Rule.number().integer().default(8).min(1).max(8).description('Количество дискретных входов DI'),
        };
    }
    registerGroups() {
        return [
            (0, cwt_map_1.cwtAI)('countAI', 8),
            (0, cwt_map_1.cwtPT)('countPt', 8),
            (0, cwt_map_1.cwtDI)('countDI', 8),
        ];
    }
}
exports.default = MB318WRTU;
