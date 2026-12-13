/*
 * Бинарный тест EBYTEAXCX4040 и WAVESHARE8D: оба мастера на своих шинах
 * (vrack2-net.ConverterBus + vrack2-net.ConverterVirtual) против двух
 * стендов vrack2-modbus.ModbusRTUSlave.
 *
 *   node run/run-test.js devices/vrack2-modbus-rtu/tests/ebyte-waveshare.js
 *
 * Проверяется направление чтения: маска 0x02 -> порты di%d (у EBYTE бит 0,
 * у Waveshare бит 7). Проверяется направление записи: push в input doN ->
 * мастер пишет 0x0F -> coil стенда меняется; снятие желания -> coil сбрасывается.
 */

const assert = require('assert');

const PORT_EB = 15162;
const PORT_WAVE = 15163;

function structure() {
    return {
        devices: [
            {
                id: 'Virt1',
                type: 'vrack2-net.ConverterVirtual',
                options: { host: '127.0.0.1', port: PORT_EB, timeout: 0 },
                connections: ['Virt1.buffer -> Slave1.buffer'],
            },
            {
                id: 'Slave1',
                type: 'vrack2-modbus.ModbusRTUSlave',
                options: { address: 1 },
                connections: ['Slave1.buffer -> Virt1.buffer'],
            },
            {
                id: 'Virt2',
                type: 'vrack2-net.ConverterVirtual',
                options: { host: '127.0.0.1', port: PORT_WAVE, timeout: 0 },
                connections: ['Virt2.buffer -> Slave2.buffer'],
            },
            {
                id: 'Slave2',
                type: 'vrack2-modbus.ModbusRTUSlave',
                options: { address: 2 },
                connections: ['Slave2.buffer -> Virt2.buffer'],
            },
            {
                id: 'Bus1',
                type: 'vrack2-net.ConverterBus',
                options: { devices: 1, debug: false, socket: { host: '127.0.0.1', port: PORT_EB } },
                connections: ['Bus1.dev1 -> EB1.bus'],
            },
            {
                id: 'Bus2',
                type: 'vrack2-net.ConverterBus',
                options: { devices: 1, debug: false, socket: { host: '127.0.0.1', port: PORT_WAVE } },
                connections: ['Bus2.dev1 -> WAVE1.bus'],
            },
            {
                id: 'EB1',
                type: 'vrack2-modbus-rtu.EBYTEAXCX4040',
                options: { address: 1 },
                connections: ['EB1.di1 -> S.in1'],
            },
            {
                id: 'WAVE1',
                type: 'vrack2-modbus-rtu.WAVESHARE8D',
                options: { address: 2 },
                connections: ['WAVE1.di8 -> S2.in1'],
            },
            { id: 'S', type: 'vrack2-test.Sink', options: { inputs: 1, limit: 100 } },
            { id: 'S2', type: 'vrack2-test.Sink', options: { inputs: 1, limit: 100 } },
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

function last(container, device, port) {
    const values = container.getDevice(device).shares.values[port];
    return values.length ? values[values.length - 1] : undefined;
}

async function run(container, { wait }) {
    const eb = container.getDevice('EB1');
    const wave = container.getDevice('WAVE1');
    const slave1 = container.getDevice('Slave1');
    const slave2 = container.getDevice('Slave2');

    await waitFor(() => slave1.shares.requests >= 2 && slave2.shares.requests >= 2, { wait, what: 'first poll cycles' });

    // ---- чтение DI: EBYTE бит 0 маски 0x02 -> di1 в порт
    await container.deviceAction('Slave1', 'set', { area: 'discrete', address: 0, value: 1 });
    await waitFor(() => eb.shares.di[0] === 1, { wait, what: 'EBYTE di1 raised' });
    assert.strictEqual(last(container, 'S', 'in1'), 1, 'EBYTE di1 не ушёл в порт');

    // ---- чтение DI: Waveshare бит 7 -> di8 в порт
    await container.deviceAction('Slave2', 'set', { area: 'discrete', address: 7, value: 1 });
    await waitFor(() => wave.shares.di[7] === 1, { wait, what: 'WAVESHARE di8 raised' });
    assert.strictEqual(last(container, 'S2', 'in1'), 1, 'WAVESHARE di8 не ушёл в порт');

    // ---- запись DO: желание do1=1 -> мастер пишет 0x0F -> coil стенда
    eb.ports.input.do1.push(1);
    await waitFor(() => slave1.shares.coils['0x0000'] === 1, { wait, what: 'EBYTE coil 0 written' });

    // ---- снятие желания: coil сбрасывается
    eb.ports.input.do1.push(0);
    await waitFor(() => slave1.shares.coils['0x0000'] === 0, { wait, what: 'EBYTE coil 0 cleared' });

    // ---- запись DO у Waveshare: do8=1 -> coil 7 стенда
    wave.ports.input.do8.push(1);
    await waitFor(() => slave2.shares.coils['0x0007'] === 1, { wait, what: 'WAVESHARE coil 7 written' });

    for (const id of ['Slave1', 'Slave2', 'Virt1', 'Virt2', 'Bus1', 'Bus2', 'EB1', 'WAVE1']) {
        const st = container.getDeviceStatus(id);
        assert.strictEqual(st.errorCount, 0, `${id}: ошибки: ${st.lastError && st.lastError.data}`);
    }
    assert.strictEqual(slave1.shares.crcErrors, 0, 'Slave1 заругался на CRC');
    assert.strictEqual(slave2.shares.crcErrors, 0, 'Slave2 заругался на CRC');
}

module.exports = { structure, run };
module.exports.timeout = 60000;
