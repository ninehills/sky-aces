import { maxParts } from './shapes.js'

const bins = 32
const words = Math.ceil(maxParts / 32)
const axisStride = bins * words

export function createSlices() {
  return new Uint32Array(3 * axisStride)
}

function include(slices, axis, start, end, index) {
  const first = Math.max(0, Math.floor(start))
  const last = Math.min(bins - 1, Math.floor(end))
  const offset = axis * axisStride + (index >>> 5)
  const bit = 1 << (index & 31)
  for (let k = first; k <= last; k++) slices[offset + k * words] |= bit
}

export function indexParts(bank) {
  const { slices, parts, span, low, top } = bank
  const xy = bins / (2 * span)
  const z = bins / (top - low)
  bank.xyScale = xy
  bank.zScale = z
  bank.groups = Math.ceil(bank.count / 32)
  slices.fill(0)
  for (let i = 0; i < bank.count; i++) {
    const p = parts[i]
    include(slices, 0, (p.x - p.r + span) * xy, (p.x + p.r + span) * xy, i)
    include(slices, 1, (p.y - p.r + span) * xy, (p.y + p.r + span) * xy, i)
    include(slices, 2, (p.floor - p.skirt * p.h - low) * z, (p.floor + p.h - low) * z, i)
  }
}

export function mass(bank, x, y, z) {
  const { slices, parts, span, xyScale } = bank
  if (z < bank.low || z >= bank.top || Math.abs(x) >= span || Math.abs(y) >= span) return 0
  const u = Math.floor((x + span) * xyScale) * words
  const v = Math.floor((y + span) * xyScale) * words + axisStride
  const h = Math.floor((z - bank.low) * bank.zScale) * words + axisStride * 2
  let high = 0
  for (let k = 0; k < bank.groups; k++) {
    let mask = slices[u + k] & slices[v + k] & slices[h + k]
    while (mask) {
      const i = 31 - Math.clz32(mask & -mask)
      mask &= mask - 1
      const part = parts[k * 32 + i]
      const dz = (z - part.floor) * part.invHeight
      if (dz < -part.skirt || dz >= 1) continue
      const dx = x - part.x, dy = y - part.y
      const val = 1 - (dx * dx + dy * dy) * part.invRadius2 - dz * dz
      if (val > 0.32) return 1
      high = Math.max(high, val * 3.125)
    }
  }
  return high
}
