"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.cwtDI = cwtDI;
exports.cwtAI = cwtAI;
exports.cwtPT = cwtPT;
function cwtDI(countKey, defaultCount = 8) {
    return {
        kind: 'bits',
        id: 'di',
        title: 'DI',
        func: 0x02,
        address: 0x00,
        count: countKey,
        defaultCount,
        shareArray: 'di',
        outputTemplate: 'di%d',
        metricTemplate: 'di.%d',
        invertOption: 'invert',
    };
}
function cwtAI(countKey, defaultCount = 8) {
    return {
        kind: 'numeric',
        id: 'ai',
        title: 'AI',
        func: 0x03,
        address: 0x3A,
        count: countKey,
        defaultCount,
        format: 'uint16be',
        map: { from: [4000, 20000], to: [0, 10] },
        precision: 1,
        invalid: [0],
        shareArray: 'ai',
        outputTemplate: 'ai%d',
        metricTemplate: 'ai.%d',
    };
}
function cwtPT(countKey, defaultCount = 8) {
    return {
        kind: 'numeric',
        id: 'pt',
        title: 'PT100',
        func: 0x03,
        address: 0x32,
        count: countKey,
        defaultCount,
        format: 'int16be',
        scale: 0.1,
        precision: 1,
        invalid: [10000],
        unit: '°C',
        shareArray: 'pt',
        outputTemplate: 'pt%d',
        metricTemplate: 'pt.%d',
    };
}
