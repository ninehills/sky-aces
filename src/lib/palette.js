import { JET_PALETTE } from './jet-model.js'

function clamp255(v) {
  return v < 0 ? 0 : v > 255 ? 255 : v | 0
}
export const pack = (r, g, b) => ((255 << 24) | (clamp255(b) << 16) | (clamp255(g) << 8) | clamp255(r)) >>> 0

const lum = (c) => 0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2]

/** colour grading per time of day (amount 0..1) */
export function grade(c, tod, amount) {
  if (tod === 'day' || amount <= 0) return c
  let r, g, b
  if (tod === 'sunset') {
    r = 0.95 * c[0] + 0.1 * c[1] + 12
    g = 0.72 * c[1] + 0.05 * c[0] + 4
    b = 0.7 * c[2] + 0.08 * c[0] + 10
  } else {
    r = 0.22 * c[0] + 2
    g = 0.3 * c[1] + 6
    b = 0.5 * c[2] + 22
  }
  return [c[0] + (r - c[0]) * amount, c[1] + (g - c[1]) * amount, c[2] + (b - c[2]) * amount]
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
  const amount = timeOfDay === 'sunset' ? 0.5 : timeOfDay === 'night' ? 0.16 : 0
  for (const [index, r, g, b, family] of JET_PALETTE) {
    const color = [r, g, b]
    const rgb = family === 3 ? color : grade(tint(color, family, colors[family]), timeOfDay, amount)
    palette[index] = pack(...rgb)
  }
  for (const [index, , , , family] of JET_PALETTE) {
    lit[index] = family < 3 && palette[index + 1] ? palette[index + 1] : palette[index]
    dim[index] = family < 3 && palette[index - 1] ? palette[index - 1] : palette[index]
  }
}
