const path = require('path')

const mapModule = require(path.join(__dirname, '../devices/classes/register/map.js'))
const engine = require(path.join(__dirname, '../devices/classes/register/engine.js'))
const { cwtAI, cwtDI } = require(path.join(__dirname, '../devices/cwt/cwt.map.js'))

const groups = [
  cwtAI('countAI', 1),
  cwtDI('countDI', 8),
]

const options = { countAI: 1, countDI: 8, eachGate: true }
const shares = {}
const pushed = {}
const metrics = {}

const ctx = {
  options,
  shares,
  ports: {
    output: {
      ai1: { push: (value) => { pushed.ai1 = value } },
      di1: { push: (value) => { pushed.di1 = value } },
      di3: { push: (value) => { pushed.di3 = value } },
    },
  },
  metric: (name, value) => { metrics[name] = value },
  async simpleRequest(cmd, addr, quantity) {
    if (cmd === 0x03 && addr === 0x3A && quantity === 1) {
      const data = Buffer.alloc(2)
      data.writeUInt16BE(12000, 0)
      return { data }
    }

    if (cmd === 0x02 && addr === 0x00 && quantity === 8) {
      return { data: Buffer.from([0b00000101]) }
    }

    throw new Error('Unexpected request ' + cmd + ' ' + addr + ' ' + quantity)
  },
}

// ------------------------------------------- 32 bit word-swapped values + transform

const wideGroup = {
  kind: 'numeric', id: 'wide', title: 'Wide block', func: 0x03, address: 0x2000,
  quantity: 3, format: 'uint32beswap', shareArray: 'w', outputTemplate: 'w%d',
  items: [
    { name: 'w1' },
    { name: 'w2', transform: (value) => value * 2 + 1 },
    { name: 'w3', format: 'float32beswap' },
  ],
}

const signedGroup = {
  kind: 'numeric', id: 'signed', title: 'Signed wide', func: 0x03, address: 0x2100,
  quantity: 1, format: 'int32beswap', shareArray: 's', outputTemplate: 's%d',
}

const wideShares = {}
const widePushed = []
const wideRequests = []

const wideCtx = {
  options: { eachGate: true },
  shares: wideShares,
  ports: {
    output: {
      w1: { push: (v) => widePushed.push(['w1', v]) },
      w2: { push: (v) => widePushed.push(['w2', v]) },
      w3: { push: (v) => widePushed.push(['w3', v]) },
      s1: { push: (v) => widePushed.push(['s1', v]) },
    },
  },
  metric: () => { },
  async simpleRequest(cmd, addr, quantity) {
    wideRequests.push({ addr, quantity })
    if (addr === 0x2000) {
      const data = Buffer.alloc(12)
      data.writeUInt16BE(0x0002, 0); data.writeUInt16BE(0x0001, 2)   // 65538
      data.writeUInt16BE(0x0005, 4); data.writeUInt16BE(0x0000, 6)   // 5
      data.writeUInt16BE(0x0000, 8); data.writeUInt16BE(0x3fc0, 10)  // float 1.5
      return { data }
    }
    const full = Buffer.alloc(4)
    full.writeUInt16BE(0xfffd, 0)
    full.writeUInt16BE(0xffff, 2)
    return { data: full }
  },
}
mapModule.initializeRegisterShares(ctx, groups)
mapModule.initializeRegisterShares(wideCtx, [wideGroup, signedGroup])
engine.applyRegisterMap(ctx, groups)
  .then(() => {
    console.log('shares.ai:', shares.ai)
    console.log('shares.di:', shares.di)
    console.log('pushed:', pushed)
    console.log('metrics:', metrics)

    if (!Array.isArray(shares.di) || shares.di.join('') !== '10100000') throw Error('Unexpected DI shares')
    if (shares.ai[0] !== 5) throw Error('Unexpected AI mapped value')
    if (pushed.ai1 !== 5) throw Error('Unexpected AI push')

    console.log('register-map test ok')
  })
  .catch((err) => {
    console.error('register-map test failed:', err && (err.vShort || err.message || err))
    process.exit(1)
  })
