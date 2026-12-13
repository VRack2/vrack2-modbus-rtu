import { BitRegisterGroup, NumericRegisterGroup } from '../classes/register/map'

export function cwtDI(countKey: string, defaultCount = 8): BitRegisterGroup {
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
  }
}

export function cwtAI(countKey: string, defaultCount = 8): NumericRegisterGroup {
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
  }
}

export function cwtPT(countKey: string, defaultCount = 8): NumericRegisterGroup {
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
  }
}
