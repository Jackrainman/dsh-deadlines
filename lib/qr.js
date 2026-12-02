/**
 * Minimal QR Code encoder (byte mode, error-correction level M, versions 1-15).
 *
 * Only what the deadline page needs: encode a short login URL into an SVG that
 * the panel renders. Ported from the public QR specification tables; no runtime
 * dependency, no network.
 */

// [ecCodewordsPerBlock, group1Blocks, group1DataCodewords, group2Blocks, group2DataCodewords]
const RS_BLOCKS = {
  1: [10, 1, 16],
  2: [16, 1, 28],
  3: [26, 1, 44],
  4: [18, 2, 32],
  5: [24, 2, 43],
  6: [16, 4, 27],
  7: [18, 4, 31],
  8: [22, 2, 38, 2, 39],
  9: [22, 3, 36, 2, 37],
  10: [26, 4, 43, 1, 44],
  11: [30, 1, 50, 4, 51],
  12: [22, 6, 36, 2, 37],
  13: [22, 8, 37, 1, 38],
  14: [24, 4, 40, 5, 41],
  15: [24, 5, 41, 5, 42],
}

const ALIGN = {
  1: [],
  2: [6, 18],
  3: [6, 22],
  4: [6, 26],
  5: [6, 30],
  6: [6, 34],
  7: [6, 22, 38],
  8: [6, 24, 42],
  9: [6, 26, 46],
  10: [6, 28, 50],
  11: [6, 30, 54],
  12: [6, 32, 58],
  13: [6, 34, 62],
  14: [6, 26, 46, 66],
  15: [6, 26, 48, 70],
}

const MAX_VERSION = 15

/* --------------------------------------------------------------- galois */

const EXP = new Uint8Array(512)
const LOG = new Uint8Array(256)
;(() => {
  let x = 1
  for (let i = 0; i < 255; i += 1) {
    EXP[i] = x
    LOG[x] = i
    x <<= 1
    if (x & 0x100) x ^= 0x11d
  }
  for (let i = 255; i < 512; i += 1) EXP[i] = EXP[i - 255]
})()

function gfMul(a, b) {
  if (a === 0 || b === 0) return 0
  return EXP[LOG[a] + LOG[b]]
}

function rsGenerator(degree) {
  let poly = [1]
  for (let i = 0; i < degree; i += 1) {
    const next = new Array(poly.length + 1).fill(0)
    for (let j = 0; j < poly.length; j += 1) {
      next[j] ^= poly[j]
      next[j + 1] ^= gfMul(poly[j], EXP[i])
    }
    poly = next
  }
  return poly
}

function rsEncode(data, ecCount) {
  const gen = rsGenerator(ecCount)
  const result = new Array(ecCount).fill(0)
  for (const byte of data) {
    const factor = byte ^ result[0]
    result.shift()
    result.push(0)
    if (factor !== 0) {
      for (let i = 0; i < ecCount; i += 1) result[i] ^= gfMul(gen[i + 1], factor)
    }
  }
  return result
}

/* ----------------------------------------------------------- bit buffer */

function capacityBits(version) {
  const [ec, g1, d1, g2 = 0, d2 = 0] = RS_BLOCKS[version]
  void ec
  return (g1 * d1 + g2 * d2) * 8
}

function pickVersion(byteLength) {
  for (let version = 1; version <= MAX_VERSION; version += 1) {
    const countBits = version < 10 ? 8 : 16
    if (4 + countBits + byteLength * 8 <= capacityBits(version)) return version
  }
  throw new Error('QR payload too large')
}

function buildCodewords(bytes, version) {
  const bits = []
  const push = (value, length) => {
    for (let i = length - 1; i >= 0; i -= 1) bits.push((value >>> i) & 1)
  }
  push(0b0100, 4)
  push(bytes.length, version < 10 ? 8 : 16)
  for (const byte of bytes) push(byte, 8)

  const capacity = capacityBits(version)
  for (let i = 0; i < 4 && bits.length < capacity; i += 1) bits.push(0)
  while (bits.length % 8 !== 0) bits.push(0)

  const data = []
  for (let i = 0; i < bits.length; i += 8) {
    let value = 0
    for (let j = 0; j < 8; j += 1) value = (value << 1) | bits[i + j]
    data.push(value)
  }
  let pad = true
  while (data.length * 8 < capacity) {
    data.push(pad ? 0xec : 0x11)
    pad = !pad
  }

  const [ecCount, g1, d1, g2 = 0, d2 = 0] = RS_BLOCKS[version]
  const blocks = []
  let offset = 0
  for (let i = 0; i < g1; i += 1) {
    blocks.push(data.slice(offset, offset + d1))
    offset += d1
  }
  for (let i = 0; i < g2; i += 1) {
    blocks.push(data.slice(offset, offset + d2))
    offset += d2
  }
  const ecBlocks = blocks.map((block) => rsEncode(block, ecCount))

  const out = []
  const maxData = Math.max(...blocks.map((block) => block.length))
  for (let i = 0; i < maxData; i += 1) {
    for (const block of blocks) if (i < block.length) out.push(block[i])
  }
  for (let i = 0; i < ecCount; i += 1) {
    for (const block of ecBlocks) out.push(block[i])
  }
  return out
}

/* ------------------------------------------------------------- matrix */

function createMatrix(version, codewords) {
  const size = version * 4 + 17
  const modules = Array.from({ length: size }, () => new Array(size).fill(null))
  const isFunction = Array.from({ length: size }, () => new Array(size).fill(false))

  const set = (row, col, dark, fn = true) => {
    modules[row][col] = Boolean(dark)
    if (fn) isFunction[row][col] = true
  }

  const finder = (row, col) => {
    for (let r = -1; r <= 7; r += 1) {
      for (let c = -1; c <= 7; c += 1) {
        const rr = row + r
        const cc = col + c
        if (rr < 0 || rr >= size || cc < 0 || cc >= size) continue
        const inner = r >= 0 && r <= 6 && c >= 0 && c <= 6
        const dark = inner && (r === 0 || r === 6 || c === 0 || c === 6 || (r >= 2 && r <= 4 && c >= 2 && c <= 4))
        set(rr, cc, dark)
      }
    }
  }

  finder(0, 0)
  finder(0, size - 7)
  finder(size - 7, 0)

  for (let i = 8; i < size - 8; i += 1) {
    set(6, i, i % 2 === 0)
    set(i, 6, i % 2 === 0)
  }

  for (const row of ALIGN[version]) {
    for (const col of ALIGN[version]) {
      if ((row === 6 && col === 6) || (row === 6 && col === size - 7) || (row === size - 7 && col === 6)) continue
      for (let r = -2; r <= 2; r += 1) {
        for (let c = -2; c <= 2; c += 1) {
          const dark = Math.max(Math.abs(r), Math.abs(c)) !== 1
          set(row + r, col + c, dark)
        }
      }
    }
  }

  // Reserve format areas.
  for (let i = 0; i < 9; i += 1) {
    if (i !== 6) {
      if (modules[8][i] === null) set(8, i, false)
      if (modules[i][8] === null) set(i, 8, false)
    }
  }
  for (let i = 0; i < 8; i += 1) {
    set(8, size - 1 - i, false)
    set(size - 1 - i, 8, false)
  }
  set(size - 8, 8, true)

  if (version >= 7) {
    for (let i = 0; i < 18; i += 1) {
      const a = Math.floor(i / 3)
      const b = (i % 3) + size - 8 - 3
      set(b, a, false)
      set(a, b, false)
    }
  }

  // Data placement.
  let byteIndex = 0
  let bitIndex = 7
  let row = size - 1
  let direction = -1
  for (let col = size - 1; col > 0; col -= 2) {
    if (col === 6) col -= 1
    for (;;) {
      for (let c = 0; c < 2; c += 1) {
        const target = col - c
        if (!isFunction[row][target]) {
          let dark = false
          if (byteIndex < codewords.length) dark = ((codewords[byteIndex] >>> bitIndex) & 1) === 1
          modules[row][target] = dark
          bitIndex -= 1
          if (bitIndex < 0) {
            byteIndex += 1
            bitIndex = 7
          }
        }
      }
      row += direction
      if (row < 0 || row >= size) {
        row -= direction
        direction = -direction
        break
      }
    }
  }
  return { size, modules, isFunction }
}

const MASKS = [
  (r, c) => (r + c) % 2 === 0,
  (r) => r % 2 === 0,
  (r, c) => c % 3 === 0,
  (r, c) => (r + c) % 3 === 0,
  (r, c) => (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0,
  (r, c) => ((r * c) % 2) + ((r * c) % 3) === 0,
  (r, c) => (((r * c) % 2) + ((r * c) % 3)) % 2 === 0,
  (r, c) => (((r + c) % 2) + ((r * c) % 3)) % 2 === 0,
]

function penalty(matrix) {
  const { size, modules } = matrix
  let score = 0
  const lineScore = (line) => {
    let total = 0
    let run = 1
    for (let i = 1; i < line.length; i += 1) {
      if (line[i] === line[i - 1]) run += 1
      else {
        if (run >= 5) total += run - 2
        run = 1
      }
    }
    if (run >= 5) total += run - 2
    for (let i = 0; i + 6 < line.length; i += 1) {
      if (
        line[i] && !line[i + 1] && line[i + 2] && line[i + 3] && line[i + 4] && !line[i + 5] && line[i + 6]
      ) total += 40
    }
    return total
  }
  for (let r = 0; r < size; r += 1) score += lineScore(modules[r])
  for (let c = 0; c < size; c += 1) {
    const col = []
    for (let r = 0; r < size; r += 1) col.push(modules[r][c])
    score += lineScore(col)
  }
  let dark = 0
  for (let r = 0; r < size; r += 1) {
    for (let c = 0; c < size; c += 1) if (modules[r][c]) dark += 1
  }
  const ratio = (dark * 100) / (size * size)
  score += Math.floor(Math.abs(ratio - 50) / 5) * 10
  return score
}

function formatBits(mask) {
  let data = (0b00 << 3) | mask // level M = 0b00
  let rem = data
  for (let i = 0; i < 10; i += 1) rem = (rem << 1) ^ ((rem >>> 9) * 0x537)
  return ((data << 10) | rem) ^ 0x5412
}

function versionBits(version) {
  let rem = version
  for (let i = 0; i < 12; i += 1) rem = (rem << 1) ^ ((rem >>> 11) * 0x1f25)
  return (version << 12) | rem
}

function applyFormat(matrix, mask) {
  const { size, modules } = matrix
  const bits = formatBits(mask)
  for (let i = 0; i < 15; i += 1) {
    const dark = ((bits >>> i) & 1) === 1
    if (i < 6) modules[i][8] = dark
    else if (i < 8) modules[i + 1][8] = dark
    else modules[size - 15 + i][8] = dark

    if (i < 8) modules[8][size - i - 1] = dark
    else if (i < 9) modules[8][15 - i - 1 + 1] = dark
    else modules[8][15 - i - 1] = dark
  }
  modules[size - 8][8] = true
}

function applyVersion(matrix, version) {
  const { size, modules } = matrix
  const bits = versionBits(version)
  for (let i = 0; i < 18; i += 1) {
    const dark = ((bits >>> i) & 1) === 1
    modules[Math.floor(i / 3)][(i % 3) + size - 8 - 3] = dark
    modules[(i % 3) + size - 8 - 3][Math.floor(i / 3)] = dark
  }
}

/** Encode text (UTF-8) into a boolean module matrix. */
export function encodeMatrix(text) {
  const bytes = [...new TextEncoder().encode(text)]
  const version = pickVersion(bytes.length)
  const codewords = buildCodewords(bytes, version)

  let best = null
  let bestScore = Infinity
  for (let mask = 0; mask < 8; mask += 1) {
    const base = createMatrix(version, codewords)
    const { size, modules } = base
    for (let r = 0; r < size; r += 1) {
      for (let c = 0; c < size; c += 1) {
        if (base.isFunction[r][c]) continue
        if (MASKS[mask](r, c)) modules[r][c] = !modules[r][c]
      }
    }
    if (version >= 7) applyVersion(base, version)
    applyFormat(base, mask)
    const score = penalty(base)
    if (score < bestScore) {
      bestScore = score
      best = base
    }
  }
  return best.modules
}

/** Render text as a standalone SVG string. */
export function qrSvg(text, options = {}) {
  const margin = options.margin ?? 2
  const modules = encodeMatrix(text)
  const size = modules.length
  const total = size + margin * 2
  let path = ''
  for (let r = 0; r < size; r += 1) {
    for (let c = 0; c < size; c += 1) {
      if (modules[r][c]) path += `M${c + margin} ${r + margin}h1v1h-1z`
    }
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${total}" height="${total}" viewBox="0 0 ${total} ${total}" shape-rendering="crispEdges"><rect width="100%" height="100%" fill="#fff"/><path d="${path}" fill="#000"/></svg>`
}

/** Render text as a data URL usable in an <img src>. */
export function qrDataUrl(text, options = {}) {
  const svg = qrSvg(text, options)
  return `data:image/svg+xml;base64,${Buffer.from(svg, 'utf8').toString('base64')}`
}
