import { JET_PALETTE } from './jet-model.js'

function clamp255(v) {
  return v < 0 ? 0 : v > 255 ? 255 : v | 0
}
export const pack = (r, g, b) => ((255 << 24) | (clamp255(b) << 16) | (clamp255(g) << 8) | clamp255(r)) >>> 0

const lum = (c) => 0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2]

/** colour grading per time of day (amount 0..1) */
export function grade(c, tod, amount) {
  if (amount <= 0) return c
  const { dusk, night, dawn } = tod
  const [r, g, b] = c
  return [
    r + amount * (dusk * (0.1 * g - 0.05 * r + 13) + dawn * (0.05 * g - 0.07 * r + 14) + night * (3 - 0.77 * r)),
    g + amount * (dusk * (0.06 * r - 0.28 * g + 5) + dawn * (0.03 * r - 0.21 * g + 6) + night * (6 - 0.69 * g)),
    b + amount * (dusk * (0.13 * r - 0.39 * b + 14) + dawn * (0.06 * r - 0.19 * b + 19) + night * (22 - 0.48 * b)),
  ]
}

export const baseColors = [5, 20, 36].map((key) => JET_PALETTE.find((row) => row[0] === key).slice(1, 4))
const levels = baseColors.map(lum)

export function newPalette() {
  return Array.from({ length: 3 }, () => new Uint32Array(96))
}

function tint(color, family, key) {
  if (key.every((value, i) => value === baseColors[family][i])) return color
  const level = lum(color)
  const mid = levels[family]
  if (level <= mid) return key.map((value) => value * (level / mid))
  const ratio = (level - mid) / (255 - mid)
  return key.map((value) => value + (255 - value) * ratio)
}

export function paintPalette([dim, palette, lit], colors, timeOfDay) {
  const amount = 0.5 - timeOfDay.night * 0.33
  for (const [index, r, g, b, family] of JET_PALETTE) {
    const color = [r, g, b]
    const rgb = family === 3 ? color : grade(tint(color, family, colors[family]), timeOfDay, amount)
    palette[index] = pack(...rgb)
  }
  const marks = [[20, 22, 33], [42, 42, 49], [82, 69, 62], [167, 166, 159]]
  for (let i = 0; i < marks.length; i++) {
    const [r, g, b] = grade(marks[i], timeOfDay, amount)
    dim[56 + i] = pack(r * 0.78, g * 0.78, b * 0.78)
    palette[56 + i] = pack(r, g, b)
    lit[56 + i] = pack(r * 1.18, g * 1.18, b * 1.18)
  }
  for (const [index, , , , family] of JET_PALETTE) {
    lit[index] = family < 3 && palette[index + 1] ? palette[index + 1] : palette[index]
    dim[index] = family < 3 && palette[index - 1] ? palette[index - 1] : palette[index]
  }
}

export function parseColor(str, fallback) {
  if (!str) return fallback
  let s = String(str).trim()
  if (s[0] === '#') {
    s = s.slice(1)
    if (s.length === 3 || s.length === 4) s = s.split('').map((ch) => ch + ch).join('')
    if (s.length >= 6) {
      const n = parseInt(s.slice(0, 6), 16)
      if (!isNaN(n)) return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
    }
    return fallback
  }
  const m = s.match(/rgba?\(([^)]+)\)/)
  if (m) {
    const parts = m[1].split(/[ ,/]+/).map(parseFloat)
    if (parts.length >= 3 && !isNaN(parts[0]) && !isNaN(parts[1]) && !isNaN(parts[2])) return [parts[0], parts[1], parts[2]]
  }
  return fallback
}
