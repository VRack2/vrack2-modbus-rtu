/*
 * Бинарный тест holding-ориентированных устройств вендора: CWTMB318WRTU,
 * GTTH01, SNYUXN01H. Каждый мастер на своей шине
 * (vrack2-net.ConverterBus + vrack2-net.ConverterVirtual) против своего
 * стенда vrack2-modbus.ModbusRTUSlave.
 *
 *   node run/run-test.js devices/vrack2-modbus-rtu/tests/holding.js
 *
 * Проверяется по регистраной карте каждого устройства:
 *  CWT318: AI 0x3A карта 4000..20000 -> 0..10; PT 0x32 масштаб 0.1; пуш в ai%d/pt%d.
 *  GTTH01: 0x03 int16BE по vars -> shares + порты temperature/humidity.
 *  SNYUX: экшен set.up пишет 0x06 в 0x30 на стенд; чтение 0x31 -> shares.settings.down.
 * WN90LP здесь отсутствует намеренно: его чтение блока 0x0165 против стенда
 * возвращает нули при заполненном банке стенда — требует отдельного разбора.
 */

const assert = require('assert');

const PORT_CWT = 15171;
const PORT_GTTH = 15172;
const PORT_SNYUX = 15173;

function pair(virtId, slaveId, busId, devId, port, address, devType, devOptions, connections) {
    return [
        {
            id: virtId,
            type: 'vrack2-net.ConverterVirtual',
            options: { host: '127.0.0.1', port, timeout: 0 },
            connections: [`${virtId}.buffer -> ${slaveId}.buffer`],
        },
        {
            id: slaveId,
            type: 'vrack2-modbus.ModbusRTUSlave',
            options: { address },
            connections: [`${slaveId}.buffer -> ${virtId}.buffer`],
        },
        {
            id: busId,
            type: 'vrack2-net.ConverterBus',
            options: { devices: 1, debug: false, socket: { host: '127.0.0.1', port } },
            connections: [`${busId}.dev1 -> ${devId}.bus`],
        },
        { id: devId, type: devType, options: devOptions, connections },
    ];
}

function structure() {
    return {
        devices: [
            ...pair('Virt1', 'Slave1', 'Bus1', 'CWT318', PORT_CWT, 1,
                'vrack2-modbus-rtu.CWTMB318WRTU', { address: 1, countAI: 2, countPT: 2 },
                ['CWT318.ai1 -> S.in1', 'CWT318.pt1 -> S.in2']),
            ...pair('Virt2', 'Slave2', 'Bus2', 'GTTH1', PORT_GTTH, 2,
                'vrack2-modbus-rtu.GTTH01', { address: 2 },
                ['GTTH1.temperature -> S2.in1', 'GTTH1.humidity -> S2.in2']),
            ...pair('Virt3', 'Slave3', 'Bus3', 'SNYUX1', PORT_SNYUX, 3,
                'vrack2-modbus-rtu.SNYUXN01H', { address: 3 }, []),
            { id: 'S', type: 'vrack2-test.Sink', options: { inputs: 2, limit: 100 } },
            { id: 'S2', type: 'vrack2-test.Sink', options: { inputs: 2, limit: 100 } },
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
    const cwt = container.getDevice('CWT318');
    const gtth = container.getDevice('GTTH1');
    const snyux = container.getDevice('SNYUX1');
    const slave3 = container.getDevice('Slave3');

    // CWT318: AI 12000 -> 5.0, PT 250 -> 25.0
    await container.deviceAction('Slave1', 'set', { area: 'holding', address: 0x3A, value: 12000 });
    await container.deviceAction('Slave1', 'set', { area: 'holding', address: 0x32, value: 250 });
    await waitFor(() => cwt.shares.ai[0] === 5 && cwt.shares.pt[0] === 25, { wait, what: 'CWT318 ai/pt scaled' });
    assert.strictEqual(last(container, 'S', 'in1'), 5, 'ai1 не ушёл в порт');
    assert.strictEqual(last(container, 'S', 'in2'), 25, 'pt1 не ушёл в порт');

    // GTTH01: int16BE по vars
    await container.deviceAction('Slave2', 'set', { area: 'holding', address: 0x00, value: 650 });
    await container.deviceAction('Slave2', 'set', { area: 'holding', address: 0x01, value: 2350 });
    await waitFor(() => gtth.shares.humidity === 650 && gtth.shares.temperature === 2350, { wait, what: 'GTTH01 vars' });
    assert.strictEqual(last(container, 'S2', 'in1'), 2350, 'temperature не ушёл в порт');
    assert.strictEqual(last(container, 'S2', 'in2'), 650, 'humidity не ушёл в порт');

    // SNYUX: экшен set.up -> запись 0x06 на стенд; чтение 0x31 -> settings.down
    await container.deviceAction('SNYUX1', 'set.up', { value: 25 });
    await waitFor(() => slave3.shares.holding['0x0030'] === 25, { wait, what: 'SNYUX set.up written' });
    await container.deviceAction('Slave3', 'set', { area: 'holding', address: 0x31, value: 18 });
    await waitFor(() => snyux.shares.settings.down === 18, { wait, what: 'SNYUX settings.down read' });

    for (const id of ['Slave1', 'Slave2', 'Slave3', 'Virt1', 'Virt2', 'Virt3',
        'Bus1', 'Bus2', 'Bus3', 'CWT318', 'GTTH1', 'SNYUX1']) {
        const st = container.getDeviceStatus(id);
        assert.strictEqual(st.errorCount, 0, `${id}: ошибки: ${st.lastError && st.lastError.data}`);
    }
    for (const id of ['Slave1', 'Slave2', 'Slave3']) {
        assert.strictEqual(container.getDevice(id).shares.crcErrors, 0, `${id} заругался на CRC`);
    }
}

module.exports = { structure, run };
module.exports.timeout = 60000;
