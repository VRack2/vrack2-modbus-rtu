/*
 * Бинарный тест CWTMB308LRTU: маска дискретных входов ставится экшеном `set`
 * стенда vrack2-modbus.ModbusRTUSlave, мастер читает её 0x02 через
 * vrack2-net.ConverterBus + vrack2-net.ConverterVirtual.
 *
 *   node run/run-test.js devices/vrack2-modbus-rtu/tests/cwt308.js
 *
 * Проверяется: побитовое разложение маски (бит 0 -> di1), пуш в порт di%d
 * только на изменения, снятие маски.
 */

const assert = require('assert');

const PORT = 15161;

function structure() {
    return {
        devices: [
            {
                id: 'Virt',
                type: 'vrack2-net.ConverterVirtual',
                options: { host: '127.0.0.1', port: PORT, timeout: 0 },
                connections: ['Virt.buffer -> Slave.buffer'],
            },
            {
                id: 'Slave',
                type: 'vrack2-modbus.ModbusRTUSlave',
                options: { address: 1 },
                connections: ['Slave.buffer -> Virt.buffer'],
            },
            {
                id: 'Bus',
                type: 'vrack2-net.ConverterBus',
                options: { devices: 1, socket: { host: '127.0.0.1', port: PORT }, debug: false },
                connections: ['Bus.dev1 -> CWT1.bus'],
            },
            {
                id: 'CWT1',
                type: 'vrack2-modbus-rtu.CWTMB308LRTU',
                options: { address: 1, countDI: 8, eachGate: false },
                connections: [
                    'CWT1.di1 -> S.in1',
                    'CWT1.di2 -> S.in2',
                    'CWT1.di3 -> S.in3',
                ],
            },
            { id: 'S', type: 'vrack2-test.Sink', options: { inputs: 3, limit: 100 } },
        ],
        connections: [],
    };
}

async function waitFor(cond, { wait, what, timeout = 20000 }) {
    const until = Date.now() + timeout;
    while (Date.now() < until) {
        if (cond()) return;
        await wait(50);
    }
    throw new Error(`timeout waiting for ${what}`);
}

function seen(container, device, port) {
    return container.getDevice(device).shares.values[port].length;
}

function last(container, device, port) {
    const values = container.getDevice(device).shares.values[port];
    return values.length ? values[values.length - 1] : undefined;
}

async function run(container, { wait }) {
    const slave = container.getDevice('Slave');
    const cwt = container.getDevice('CWT1');

    await waitFor(() => slave.shares.requests >= 2, { wait, what: 'first poll cycles' });

    // ---- маска 0b101: di1 и di3 поднимаются, di2 молчит
    await container.deviceAction('Slave', 'set', { area: 'discrete', address: 0, value: 1 });
    await container.deviceAction('Slave', 'set', { area: 'discrete', address: 2, value: 1 });

    await waitFor(() => cwt.shares.di[0] === 1 && cwt.shares.di[2] === 1, { wait, what: 'di1/di3 raised' });
    assert.strictEqual(cwt.shares.di[1], 0, 'di2 поднялся без основания');
    assert.strictEqual(last(container, 'S', 'in1'), 1, 'di1 не ушёл в порт');
    assert.strictEqual(last(container, 'S', 'in3'), 1, 'di3 не ушёл в порт');
    assert.strictEqual(seen(container, 'S', 'in2'), 0, 'на di2 пришёл пуш без изменения');

    // ---- повтор той же маски не даёт новых пушей
    const c1 = seen(container, 'S', 'in1');
    const reqA = slave.shares.requests;
    await waitFor(() => slave.shares.requests >= reqA + 4, { wait, what: 'two more poll cycles' });
    assert.strictEqual(seen(container, 'S', 'in1'), c1, 'повторный пуш при неизменной маске');

    // ---- снятие маски: di1 и di3 опускаются
    await container.deviceAction('Slave', 'set', { area: 'discrete', address: 0, value: 0 });
    await container.deviceAction('Slave', 'set', { area: 'discrete', address: 2, value: 0 });

    await waitFor(() => cwt.shares.di[0] === 0 && cwt.shares.di[2] === 0, { wait, what: 'mask cleared' });
    assert.strictEqual(last(container, 'S', 'in1'), 0, 'di1 не опустился в порт');

    for (const id of ['Slave', 'Virt', 'Bus', 'CWT1']) {
        const st = container.getDeviceStatus(id);
        assert.strictEqual(st.errorCount, 0, `${id}: ошибки: ${st.lastError && st.lastError.data}`);
    }
    assert.strictEqual(slave.shares.crcErrors, 0, 'стенд заругался на CRC');
}

module.exports = { structure, run };
module.exports.timeout = 60000;
