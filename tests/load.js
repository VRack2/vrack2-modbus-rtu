/*
 * Бинарный проверочный тест вендора vrack2-modbus-rtu: весь набор устройств из
 * list.json собирается в сервис и стартует без ошибок инициализации.
 *
 *   node run/run-test.js devices/vrack2-modbus-rtu/tests/load.js
 *
 * Проверяется то, что ломается при переезде/переименовании устройств: пути
 * list.json, разрешение типа, правила опций по умолчанию, объявленные порты.
 * Шина не подключается — устройства стоят без входных рёбер и ничего не
 * опрашивают. Ведомые-стенды переехали в vrack2-owen и vrack2-modbus, здесь их нет.
 */

const assert = require('assert');

const DEVICES = [
    ['CWT308', 'vrack2-modbus-rtu.CWTMB308LRTU'],
    ['CWT318', 'vrack2-modbus-rtu.CWTMB318WRTU'],
    ['EBYTE1', 'vrack2-modbus-rtu.EBYTEAXCX4040'],
    ['GTTH1', 'vrack2-modbus-rtu.GTTH01'],
    ['SNYUX1', 'vrack2-modbus-rtu.SNYUXN01H'],
    ['WAVE1', 'vrack2-modbus-rtu.WAVESHARE8D'],
    ['WN901', 'vrack2-modbus-rtu.WN90LP'],
];

// интерфейс устройств вендора
const INTERFACE = {
    EBYTE1: { outputs: ['di1', 'di4', 'do1', 'do4'], inputs: ['bus', 'do1', 'do4'] },
    WAVE1: { outputs: ['di1', 'di8', 'do1', 'do8'], inputs: ['bus', 'do1', 'do8'] },
};

// устройства без выходных портов: интерфейс — действия и shares (значения публикуются
// в shares, а не в порты); проверяем, что после старта shares собраны
const SHARES_ONLY = {
    SNYUX1: ['settings'],
    WN901: ['sensor'],
};

function structure() {
    return {
        devices: DEVICES.map(([id, type]) => ({ id, type })),
        connections: [],
    };
}

async function run(container) {
    for (const [id, type] of DEVICES) {
        const dev = container.getDevice(id);
        assert.ok(dev, `${type}: устройство ${id} не создано`);
        assert.strictEqual(dev.type, type, `${id}: тип не разрешился: ${dev.type}`);

        const status = container.getDeviceStatus(id);
        assert.ok(status, `${id}: нет статуса устройства`);
        assert.strictEqual(status.state, 'started', `${id}: старт не завершён: ${status.state}`);
        assert.strictEqual(status.errorCount, 0, `${id}: ошибки старта: ${status.lastError && status.lastError.data}`);
        assert.ok('bus' in dev.ports.input, `${id}: нет входа bus — шина не сможет передать провайдера`);

        const iface = INTERFACE[id];
        if (iface) {
            for (const port of iface.outputs) assert.ok(Object.keys(dev.ports.output).includes(port), `${id}: нет выходного порта ${port}`);
            for (const port of iface.inputs) assert.ok(port in dev.ports.input, `${id}: нет входного порта ${port}`);
        }

        const outputs = Object.keys(dev.ports.output);
        const actions = Object.keys(dev.actions());
        if (id in SHARES_ONLY) {
            assert.deepStrictEqual(outputs, [], `${id}: ожидались значения в shares, а не в портах: ${outputs.join(', ')}`);
            assert.ok(actions.length > 0 || id === 'WN901', `${id}: нет ни действий, ни портов`);
            for (const key of SHARES_ONLY[id]) {
                assert.ok(key in dev.shares, `${id}: в shares нет блока ${key}: ${Object.keys(dev.shares).join(', ')}`);
            }
        } else {
            assert.ok(outputs.length > 0, `${id}: у устройства нет выходных портов (actions: ${actions.join(', ') || 'нет'})`);
        }
    }
}

module.exports = { structure, run };
