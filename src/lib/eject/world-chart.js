import { N } from './world-grid.js'
import { materials } from './terrain-materials.js'

export const CHART_SIZE = 256
const step = N / CHART_SIZE
const mask = CHART_SIZE - 1
const spacing = step / 4

export function drawChart({ heightMap, matMap }) {
  const pixels = new Uint8ClampedArray(CHART_SIZE * CHART_SIZE * 4)
  const relief = new Float32Array(CHART_SIZE * CHART_SIZE)
  const colors = materials.map(([lit]) => lit)
  for (let y = 0; y < CHART_SIZE; y++) {
    for (let x = 0; x < CHART_SIZE; x++) {
      let r = 0, g = 0, b = 0, h = 0
      for (let j = 0; j < 4; j++) {
        const row = (y * step + j * spacing + 3) * N + x * step
        for (let i = 0; i < 4; i++) {
          const idx = row + i * spacing + 3
          const color = colors[matMap[idx]]
          r += color >> 16
          g += (color >> 8) & 255
          b += color & 255
          h += heightMap[idx]
        }
      }
      const pos = y * CHART_SIZE + x
      relief[pos] = h / 16
      pixels[4 * pos] = r / 16
      pixels[4 * pos + 1] = g / 16
      pixels[4 * pos + 2] = b / 16
      pixels[4 * pos + 3] = 255
    }
  }
  for (let y = 0; y < CHART_SIZE; y++) {
    const above = ((y - 1) & mask) * CHART_SIZE
    const below = ((y + 1) & mask) * CHART_SIZE
    for (let x = 0; x < CHART_SIZE; x++) {
      const i = (y * CHART_SIZE + x) * 4
      const slope = relief[below + ((x + 1) & mask)] - relief[above + ((x - 1) & mask)]
      const light = Math.max(0.65, Math.min(1.21, 0.96 + slope * 0.013))
      pixels[i] *= light
      pixels[i + 1] *= light
      pixels[i + 2] *= light
    }
  }
  return pixels
}
