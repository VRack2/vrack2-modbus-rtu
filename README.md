> Часть экосистемы VRack2. Основной репозиторий: [VRack2](https://github.com/VRack2/vrack2)

# vrack2-modbus-rtu

Modbus **RTU** устройства для VRack2: дискретные входы, реле, АЦП, метеостанции, регуляторы.
Прибор сидит за RS-485 через конвертер (TCP-сокет), поэтому транспорт общий —
шина `vrack2-net.ConverterBus`: устройство получает провайдера во вход `bus`.

## Устройства

| ключ | железо | что отдаёт | чем управляется |
|---|---|---|---|
| `CWTMB308LRTU` | CWT MB308L: дискретные входы (`0x02`) | порты `di%d`, `shares.di` | опция `countDI` (по умолчанию 24) |
| `CWTMB318WRTU` | CWT MB318W: аналог AI, PT100, DI | `ai%d`, `pt%d`, `di%d`, соответствующие `shares` | — |
| `EBYTEAXCX4040` | 4 DI + 4 DO | `di1..di4`, `do1..do4` (текущее состояние) | входы `do1..do4` — чем управлять |
| `WAVESHARE8D` | 8 DI + 8 DO | `di1..di8`, `do1..do8` | входы `do1..do8` |
| `GTTH01` | датчик температуры/влажности | `temperature`, `humidity` в `shares` + порты по параметрам | — |
| `WN90LP` | метеостанция | только `shares`: датчики (`sensor`), направление и прогноз ветра (`direct`, `wind`), ощущаемая температура (`likeA`), тренд давления | — |
| `SNYUXN01H` | регулятор | `shares.settings` (уставки) | экшены `set.up`, `set.down`, `set.gist`, `set.speed`, `set.address` |

OWEN-устройства (MB110/MK110 и их стенды) из этого вендора удалены: они переехали
в полностью динамический вендор `devices/vrack2-owen` (`OwenRTU` / `OwenETH` +
стенды `OwenSlaveRTU` / `OwenSlaveETH`).

Карта регистров каждого устройства видна в `vendorDeviceInfo` (`description()` содержит
таблицу регистров) — здесь она не дублируется.

## Сервис и результат

```json
{ "devices": [
  { "id": "Bus", "type": "vrack2-net.ConverterBus",
    "options": { "socket": { "host": "127.0.0.1", "port": 4001 }, "devices": 2, "internalTimer": 250 } },
  { "id": "CWT1", "type": "vrack2-modbus-rtu.CWTMB308LRTU", "options": { "address": 1 } },
  { "id": "EB1",  "type": "vrack2-modbus-rtu.EBYTEAXCX4040", "options": { "address": 3 } },
  { "id": "Watch", "type": "vrack2-test.Sink" }
],
"connections": [
  "Bus.dev1 -> CWT1.bus",
  "Bus.dev2 -> EB1.bus",
  "CWT1.di1 -> Watch.in1",
  "EB1.di1 -> Watch.in2",
  "EB1.do1 -> Watch.in3",
  "CWT1.status -> Watch.in7"
] }
```

Значения уходят в порты при каждом цикле опроса (`eachGate: false` — только изменившиеся) и
лежат в `shares`; `status` — онлайн/оффлайн прибора. Реле пишутся только когда желание
расходится с прочитанным состоянием — повторных записей нет.

Пример сервиса в вендоре: `services/rtu-example.json`. Живые лабораторные связки
на платформе — `services/pulsar-*` (шина) и `services/owen-vendor-*` (OWEN уже в новом вендоре).

## Стенд без железа

Ведомые для тестов и лабораторных сервисов лежат не здесь:

- `vrack2-modbus.ModbusRTUSlave` — банк `coils`/`discrete`/`holding` (0x01–0x10), экшены `set` / `read`;
- `vrack2-owen.OwenSlaveRTU` / `OwenSlaveETH` — динамические OWEN-стенды.

Оба подключаются портами `buffer` к `vrack2-net.ConverterVirtual`, мастера ходят по `ConverterBus`.

## Проверки

```bash
cd devices/vrack2-modbus-rtu
npm run build && npm test
# tests/load.js — все ключи собираются и стартуют
# npm run register-map-test — движок карты регистров без железа
```

## Ловушка частоты шины

`internalTimer` у `ConverterBus` по умолчанию **1 мс** — тысячи обращений в секунду на каждое
устройство, а журнал сервисов с шиной разрастается мегабайтами в минуту. В живых сервисах
держите 200..300 мс и не включайте `journalPorts`/`journalMetrics` для шин
(лабораторные `pulsar-*`/`owen-vendor-*` конфигурированы именно так).

## OWEN

Динамические OWEN-устройства (`OwenRTU`, `OwenETH`) и их стенды (`OwenSlaveRTU`, `OwenSlaveETH`) —
в отдельном вендоре `devices/vrack2-owen`. Modbus TCP приборы OWEN (`MB210*`, `MK210*`, `MU210*`) —
в вендоре `devices/vrack2-modbus-tcp`.

## Как добавить устройство

1. Карта регистров в `src/<family>/<family>.map.ts`, класс от `ModbusRegisterRTU`.
2. В классе — `checkOptions()` и `registerGroups()`; `description()` = пара строк про железо + `renderRegisterMap(this.registerGroups())`.
3. Ключ в `list.json` (без точек), `npm run build`, тип добавлен в `tests/load.js`.
