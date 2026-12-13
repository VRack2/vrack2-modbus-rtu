import { ErrorManager, Rule } from 'vrack2-core'
import {
  BitRegisterGroup,
  BitWordRegisterGroup,
  NumericItemSpec,
  NumericRegisterGroup,
  RegisterGroup,
  bitQuantity,
  bitWordQuantity,
  numericQuantity,
  formatWords,
  resolveCount,
  templateName,
} from './map'

ErrorManager.register(
  'ModbusRegisterMap',
  'V2MODBUS_MAP_SHORT_RESPONSE',
  'Modbus register map response payload is shorter than expected',
  {
    groupId: Rule.string().description('Register group id'),
    requestedBytes: Rule.number().description('Expected payload size'),
    receivedBytes: Rule.number().description('Received payload size'),
  }
)

ErrorManager.register(
  'ModbusRegisterMap',
  'V2MODBUS_MAP_UNSUPPORTED_FORMAT',
  'Unsupported Modbus register map parser format',
  {
    groupId: Rule.string().description('Register group id'),
    format: Rule.string().description('Unsupported parser format'),
  }
)

export interface RegisterResponse {
  data: Buffer
}

export interface RegisterApplyContext {
  options: any
  shares: any
  ports: { output: any }
  metric(name: string, value: number): void
  simpleRequest(cmd: number, addr: number, quantity: number): Promise<RegisterResponse>
  runQueue?(): Promise<void> | void
}

export async function applyRegisterMap(ctx: RegisterApplyContext, groups: RegisterGroup[]): Promise<void> {
  for (const group of groups) {
    if (typeof ctx.runQueue === 'function') await ctx.runQueue()

    if (group.kind === 'bits') {
      await applyBitGroup(ctx, group)
      continue
    }

    if (group.kind === 'bitWords') {
      await applyBitWordGroup(ctx, group)
      continue
    }

    await applyNumericGroup(ctx, group)
  }
}

async function applyNumericGroup(ctx: RegisterApplyContext, group: NumericRegisterGroup): Promise<void> {
  const quantity = numericQuantity(group, ctx.options)
  if (quantity <= 0) return

  // quantity counts values; a 32 bit value takes two registers
  const words = formatWords(group.format)
  const resp = await ctx.simpleRequest(group.func, group.address, quantity * words)
  const expectedBytes = quantity * words * 2

  if (!resp || !resp.data || resp.data.length < expectedBytes) {
    throw ErrorManager.make('V2MODBUS_MAP_SHORT_RESPONSE', {
      groupId: group.id,
      requestedBytes: expectedBytes,
      receivedBytes: resp && resp.data ? resp.data.length : 0,
    })
  }

  for (let i = 0; i < quantity; i++) {
    const item = group.items ? group.items[i] : undefined
    const raw = readNumeric(resp.data, i * words * 2, item?.format ?? group.format ?? 'uint16be', group)
    const invalid = item?.invalid ?? group.invalid

    if (invalid && invalid.includes(raw)) continue

    let value = raw
    const offset = item?.offset ?? group.offset
    const map = item?.map ?? group.map
    const scale = item?.scale ?? group.scale
    const precision = item?.precision ?? group.precision

    if (offset !== undefined) value -= offset
    if (map) value = mapRange(value, map.from[0], map.from[1], map.to[0], map.to[1])
    if (scale !== undefined) value *= scale
    if (precision !== undefined) value = Number(value.toFixed(precision))
    if (item?.transform) value = item.transform(value)

    const outputName = item?.output ?? templateName(group.outputTemplate, i)
    const metricName = item?.metric ?? templateName(group.metricTemplate, i)

    // previous must be read before shares are overwritten, otherwise every value
    // looks unchanged and eachGate:false never emits
    const previous = getNumericPrevious(ctx, group, item, i)

    if (group.shareArray) {
      ctx.shares[group.shareArray][i] = value
    }

    if (group.shareObject) {
      ctx.shares[group.shareObject][item?.name ?? group.id + (i + 1)] = value
    }

    if (outputName) {
      if (previous !== value || shouldEmit(ctx)) {
        const port = ctx.ports.output ? ctx.ports.output[outputName] : undefined
        if (port) port.push(value)
      }
    }

    if (metricName) ctx.metric(metricName, value)
  }
}

async function applyBitGroup(ctx: RegisterApplyContext, group: BitRegisterGroup): Promise<void> {
  const count = resolveCount(group, ctx.options)
  const quantity = bitQuantity(group, ctx.options)
  if (count <= 0) return

  const resp = await ctx.simpleRequest(group.func, group.address, quantity)
  const expectedBytes = Math.ceil(quantity / 8)

  if (!resp || !resp.data || resp.data.length < expectedBytes) {
    throw ErrorManager.make('V2MODBUS_MAP_SHORT_RESPONSE', {
      groupId: group.id,
      requestedBytes: expectedBytes,
      receivedBytes: resp && resp.data ? resp.data.length : 0,
    })
  }

  const invert = group.invertOption ? Boolean(ctx.options?.[group.invertOption]) : Boolean(group.invert)

  for (let i = 0; i < count; i++) {
    const byte = resp.data.readUInt8(Math.floor(i / 8))
    let value = (byte >> (i % 8)) & 1
    if (invert) value = value ? 0 : 1

    const outputName = templateName(group.outputTemplate, i)
    const metricName = templateName(group.metricTemplate, i)
    const previous = group.shareArray ? ctx.shares[group.shareArray][i] : undefined

    if (group.shareArray) {
      ctx.shares[group.shareArray][i] = value
    }

    if (outputName) {
      if (previous !== value || shouldEmit(ctx)) {
        const port = ctx.ports.output ? ctx.ports.output[outputName] : undefined
        if (port) port.push(value)
      }
    }

    if (metricName) ctx.metric(metricName, value)
  }
}

async function applyBitWordGroup(ctx: RegisterApplyContext, group: BitWordRegisterGroup): Promise<void> {
  const count = resolveCount(group, ctx.options)
  const words = bitWordQuantity(group, ctx.options)
  if (count <= 0 || words <= 0) return

  const resp = await ctx.simpleRequest(group.func, group.address, words)
  const expectedBytes = words * 2

  if (!resp || !resp.data || resp.data.length < expectedBytes) {
    throw ErrorManager.make('V2MODBUS_MAP_SHORT_RESPONSE', {
      groupId: group.id,
      requestedBytes: expectedBytes,
      receivedBytes: resp && resp.data ? resp.data.length : 0,
    })
  }

  const invert = group.invertOption ? Boolean(ctx.options?.[group.invertOption]) : Boolean(group.invert)
  const swap = group.wordOrder === 'swap'

  for (let i = 0; i < count; i++) {
    // flags live inside holding registers: bit i%16 of the word covering this bit.
    // wordOrder 'swap' means the wire carries the most significant word first
    const word = swap ? words - 1 - Math.floor(i / 16) : Math.floor(i / 16)
    let value = (resp.data.readUInt16BE(word * 2) >> (i % 16)) & 1
    if (invert) value = value ? 0 : 1

    const outputName = templateName(group.outputTemplate, i)
    const metricName = templateName(group.metricTemplate, i)
    const previous = group.shareArray ? ctx.shares[group.shareArray][i] : undefined

    if (group.shareArray) {
      ctx.shares[group.shareArray][i] = value
    }

    if (outputName) {
      if (previous !== value || shouldEmit(ctx)) {
        const port = ctx.ports.output ? ctx.ports.output[outputName] : undefined
        if (port) port.push(value)
      }
    }

    if (metricName) ctx.metric(metricName, value)
  }
}

function readNumeric(buffer: Buffer, offset: number, format: string, group: NumericRegisterGroup): number {
  if (format === 'uint16be') return buffer.readUInt16BE(offset)
  if (format === 'int16be') return buffer.readInt16BE(offset)

  if (format === 'uint32beswap') {
    const low = buffer.readUInt16BE(offset)
    const high = buffer.readUInt16BE(offset + 2)
    return ((high << 16) | low) >>> 0
  }

  if (format === 'int32beswap') {
    const low = buffer.readUInt16BE(offset)
    const high = buffer.readUInt16BE(offset + 2)
    return (high << 16) | low
  }

  if (format === 'float32beswap') {
    const swapped = Buffer.alloc(4)
    swapped.writeUInt16BE(buffer.readUInt16BE(offset + 2), 0)
    swapped.writeUInt16BE(buffer.readUInt16BE(offset), 2)
    return swapped.readFloatBE(0)
  }

  throw ErrorManager.make('V2MODBUS_MAP_UNSUPPORTED_FORMAT', {
    groupId: group.id,
    format,
  })
}

function getNumericPrevious(ctx: RegisterApplyContext, group: NumericRegisterGroup, item: NumericItemSpec | undefined, index: number): any {
  if (group.shareArray) return ctx.shares[group.shareArray][index]
  if (group.shareObject) return ctx.shares[group.shareObject][item?.name ?? group.id + (index + 1)]
  return undefined
}

function shouldEmit(ctx: RegisterApplyContext): boolean {
  const option = ctx.options ? ctx.options.eachGate : undefined
  return option === undefined ? true : Boolean(option)
}

function mapRange(value: number, fromMin: number, fromMax: number, toMin: number, toMax: number): number {
  return toMin + (value - fromMin) * (toMax - toMin) / (fromMax - fromMin)
}
