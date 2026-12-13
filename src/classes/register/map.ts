import { BasicPort, Metric, MetricOne, Port } from 'vrack2-core'

export type NumericFormat = 'uint16be' | 'int16be' | 'uint32beswap' | 'int32beswap' | 'float32beswap'

/**
 * How many Holding registers one value occupies. 32 bit formats are word swapped on the
 * wire (low word first), which is what OWEN and most Chinese units do.
 */
export function formatWords(format?: NumericFormat): number {
  return format && format.indexOf('32') >= 0 ? 2 : 1
}

export interface RegisterTransform {
  from: [number, number]
  to: [number, number]
}

export interface NumericItemSpec {
  name: string
  title?: string
  format?: NumericFormat
  scale?: number
  offset?: number
  map?: RegisterTransform
  precision?: number
  invalid?: number[]
  unit?: string
  output?: string
  metric?: string
  transform?: (value: number) => number
}

export interface NumericRegisterGroup {
  kind: 'numeric'
  id: string
  title: string
  func: number
  address: number
  count?: number | string
  defaultCount?: number
  quantity?: number
  format?: NumericFormat
  scale?: number
  offset?: number
  map?: RegisterTransform
  precision?: number
  invalid?: number[]
  unit?: string
  shareArray?: string
  shareObject?: string
  outputTemplate?: string
  metricTemplate?: string
  items?: NumericItemSpec[]
}

export interface BitRegisterGroup {
  kind: 'bits'
  id: string
  title: string
  func: number
  address: number
  count: number | string
  defaultCount?: number
  quantity?: number
  shareArray?: string
  outputTemplate?: string
  metricTemplate?: string
  invert?: boolean
  invertOption?: string
}

export interface BitWordRegisterGroup {
  kind: 'bitWords'
  id: string
  title: string
  func: number
  address: number
  count: number | string
  defaultCount?: number
  quantity?: number
  wordOrder?: 'be' | 'swap'
  shareArray?: string
  outputTemplate?: string
  metricTemplate?: string
  invert?: boolean
  invertOption?: string
}

export type RegisterGroup = NumericRegisterGroup | BitRegisterGroup | BitWordRegisterGroup

export function resolveCount(group: NumericRegisterGroup | BitRegisterGroup | BitWordRegisterGroup, options: any): number {
  if (group.kind === 'numeric' && group.items) return group.items.length
  if (typeof group.count === 'number') return group.count

  if (typeof group.count === 'string') {
    const value = Number(options ? options[group.count] : undefined)
    if (!Number.isFinite(value) || value <= 0) return group.defaultCount ?? 0
    return value
  }

  if (group.kind === 'numeric') return group.quantity ?? group.defaultCount ?? 0
  return group.defaultCount ?? 0
}

export function numericQuantity(group: NumericRegisterGroup, options: any): number {
  if (group.items) return group.items.length
  if (group.quantity) return group.quantity
  return resolveCount(group, options)
}

export function bitQuantity(group: BitRegisterGroup, options: any): number {
  if (group.quantity) return group.quantity
  return Math.ceil(resolveCount(group, options) / 8) * 8
}

export function bitWordQuantity(group: BitWordRegisterGroup, options: any): number {
  if (group.quantity) return group.quantity
  return Math.ceil(resolveCount(group, options) / 16)
}

export function templateName(template: string | undefined, index: number): string | undefined {
  if (!template) return undefined
  if (template.includes('%d')) return template.replace('%d', String(index + 1))
  return `${template}${index + 1}`
}

export function buildOutputs(groups: RegisterGroup[], options: any): { [key: string]: BasicPort } {
  const result: { [key: string]: BasicPort } = {}

  for (const group of groups) {
    if (group.kind === 'bits' || group.kind === 'bitWords') {
      if (!group.outputTemplate) continue
      const count = resolveCount(group, options)
      for (let i = 0; i < count; i++) {
        const name = templateName(group.outputTemplate, i)
        if (name) result[name] = Port.standard().description(`${group.title} ${name}`)
      }
      continue
    }

    if (group.items) {
      for (let i = 0; i < group.items.length; i++) {
        const item: NumericItemSpec = group.items[i]
        const name = item.output ?? templateName(group.outputTemplate, i)
        if (name) result[name] = Port.standard().description(`${item.title ?? item.name} ${name}`)
      }
      continue
    }

    if (!group.outputTemplate) continue
    const count = numericQuantity(group, options)
    for (let i = 0; i < count; i++) {
      const name = templateName(group.outputTemplate, i)
      if (name) result[name] = Port.standard().description(`${group.title} ${name}`)
    }
  }

  return result
}

export function buildMetrics(groups: RegisterGroup[], options: any): { [key: string]: MetricOne } {
  const result: { [key: string]: MetricOne } = {}

  for (const group of groups) {
    if (group.kind === 'bits' || group.kind === 'bitWords') {
      if (!group.metricTemplate) continue
      const count = resolveCount(group, options)
      for (let i = 0; i < count; i++) {
        const name = templateName(group.metricTemplate, i)
        if (name) result[name] = Metric.one().descriptions(`${group.title} ${name}`)
      }
      continue
    }

    if (group.items) {
      for (let i = 0; i < group.items.length; i++) {
        const item: NumericItemSpec = group.items[i]
        const name = item.metric ?? templateName(group.metricTemplate, i)
        if (name) result[name] = Metric.one().descriptions(`${item.title ?? item.name} ${item.unit ?? ''}`.trim())
      }
      continue
    }

    if (!group.metricTemplate) continue
    const count = numericQuantity(group, options)
    for (let i = 0; i < count; i++) {
      const name = templateName(group.metricTemplate, i)
      if (name) result[name] = Metric.one().descriptions(`${group.title} ${name} ${group.unit ?? ''}`.trim())
    }
  }

  return result
}

export function initializeRegisterShares(ctx: any, groups: RegisterGroup[]): void {
  if (!ctx.shares) ctx.shares = {}

  for (const group of groups) {
    if (group.kind === 'bits' || group.kind === 'bitWords') {
      if (!group.shareArray) continue
      const count = resolveCount(group, ctx.options)
      if (!Array.isArray(ctx.shares[group.shareArray]) || ctx.shares[group.shareArray].length !== count) {
        ctx.shares[group.shareArray] = new Array(count).fill(0)
      }
      continue
    }

    if (group.shareArray) {
      const count = numericQuantity(group, ctx.options)
      if (!Array.isArray(ctx.shares[group.shareArray]) || ctx.shares[group.shareArray].length !== count) {
        ctx.shares[group.shareArray] = new Array(count).fill(0)
      }
    }

    if (group.shareObject && !ctx.shares[group.shareObject]) {
      ctx.shares[group.shareObject] = {}
    }
  }
}

export function renderRegisterMap(groups: RegisterGroup[]): string {
  const rows = [
    '| name | func | address | count | parse | transform | invalid | unit | port | metric |',
    '|---|---|---:|---:|---|---|---|---|---|---|',
  ]

  for (const group of groups) {
    if (group.kind === 'bits' || group.kind === 'bitWords') {
      const count = resolveCount(group, {})
      rows.push([
        group.id,
        hex(group.func),
        hex(group.address),
        count,
        group.kind === 'bits' ? 'bits' : `bitWords:${group.wordOrder ?? 'be'}`,
        group.invertOption ? `invert:${group.invertOption}` : '',
        '',
        '',
        group.outputTemplate ?? '',
        group.metricTemplate ?? '',
      ].join(' | '))
      continue
    }

    if (group.items) {
      group.items.forEach((item, index) => {
        rows.push([
          item.name,
          hex(group.func),
          hex(group.address + index * 2),
          1,
          item.format ?? group.format ?? 'uint16be',
          transformText(item, group),
          invalidText(item.invalid ?? group.invalid),
          item.unit ?? group.unit ?? '',
          item.output ?? templateName(group.outputTemplate, index) ?? '',
          item.metric ?? templateName(group.metricTemplate, index) ?? '',
        ].join(' | '))
      })
      continue
    }

    rows.push([
      group.id,
      hex(group.func),
      hex(group.address),
      numericQuantity(group, {}),
      group.format ?? 'uint16be',
      transformText(undefined, group),
      invalidText(group.invalid),
      group.unit ?? '',
      group.outputTemplate ?? '',
      group.metricTemplate ?? '',
    ].join(' | '))
  }

  return '## Register map\n\n' + rows.join('\n')
}

function transformText(item: NumericItemSpec | undefined, group: NumericRegisterGroup): string {
  const map = item?.map ?? group.map
  const offset = item?.offset ?? group.offset
  const scale = item?.scale ?? group.scale
  const precision = item?.precision ?? group.precision
  const parts: string[] = []

  if (offset !== undefined) parts.push(`raw - ${offset}`)
  if (map) parts.push(`${map.from[0]}..${map.from[1]} -> ${map.to[0]}..${map.to[1]}`)
  if (scale !== undefined) parts.push(`* ${scale}`)
  if (precision !== undefined) parts.push(`round:${precision}`)

  return parts.join(', ')
}

function invalidText(values?: number[]): string {
  return values ? values.join(', ') : ''
}

function hex(value: number): string {
  return `0x${value.toString(16).padStart(2, '0').toUpperCase()}`
}
