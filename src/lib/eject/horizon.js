import { hash8 } from './math.js'

export const WIDTH = 4096
export const MASK = WIDTH - 1
export const HEIGHT = 394
export const ANGLE = WIDTH / (2 * Math.PI)

function noise(x, size) {
  const a = Math.floor(x / size)
  const t = x / size - a
  const p = hash8((a * size & MASK) * 971 + size)
  const q = hash8(((a + 1) * size & MASK) * 971 + size)
  return (p + (q - p) * t) / 255
}

function mountains() {
  const profile = new Float32Array(WIDTH)
  const heights = new Uint8Array(WIDTH)
  const face = new Uint8Array(WIDTH * 160)
  for (let x = 0; x < WIDTH; x++) {
    const peaks = 1 - Math.abs(noise(x, 128) * 2 - 1)
    profile[x] = 6 + 37 * noise(x, 256) + 58 * peaks + 12 * noise(x, 32) + 6 * noise(x, 8) + 4 * noise(x, 2)
  }
  for (let z = 0; z < 160; z++) {
    for (let x = 0; x < WIDTH; x++) {
      const offset = Math.floor(x + z * 0.76 + 4 * Math.sin(0.07 * z + x * 0.03))
      const sample = offset & MASK
      const h = Math.max(0, Math.floor(profile[sample] - z * 0.82 + 3 * Math.sin(0.045 * x - z * 0.17)))
      const slope = profile[(sample - 4) & MASK] - profile[(sample + 4) & MASK]
      const lit = slope > 2 ? 1 : slope < -1 ? 3 : 2
      const snow = h + (hash8((x >> 2) + (z >> 3)) & 7) > 71 + slope * 1.6 && lit < 3
      if (z === 0) heights[x] = h
      const start = Math.max(0, h - 4)
      for (let y = start; y <= h; y++) face[y * WIDTH + x] = snow ? lit + 3 : lit
    }
  }
  return { heights, face }
}

function clouds() {
  const map = new Uint8Array(WIDTH * HEIGHT)
  function stroke(left, y, width, code) {
    if (y < 0 || y >= HEIGHT) return
    const start = y * WIDTH
    for (let i = left; i < left + width; i++) map[start + (i & MASK)] = code
  }
  function puff(x, base, w, h, rank) {
    for (let k = 0; k < h; k++) {
      const half = Math.round(w * Math.sqrt(1 - (k / h) ** 2))
      const offset = Math.round(k * 0.22)
      const left = x - half + offset
      const shade = k < h * 0.12 ? 1 : k < h * 0.43 ? 2 : k < h * 0.84 ? 3 : 4
      const rim = Math.max(1, Math.round((k / h) ** 2 * 6))
      stroke(left, base + k, half * 2, rank | shade)
      stroke(left, base + k, rim, rank | 4)
    }
  }
  for (let layer = 0; layer < 72; layer++) {
    const n = 317 * (layer + 1)
    const x = (hash8(n) * 41 + hash8(n + 1)) & MASK
    const base = 6 + (hash8(n + 4) % 84)
    const rank = (layer & 15) << 3
    const width = 36 + hash8(n + 7) % 120
    const height = 17 + hash8(n + 9) % 74
    for (let j = 0; j < 10; j++) {
      const r = (hash8(n + 26 + j) - 128) / 128
      const half = 13 + (hash8(n + 71 + j) % 54)
      const tall = Math.round(height * (0.25 + 0.73 * (1 - Math.abs(r))) * (0.37 + hash8(n + 118 + j) / 330))
      puff(x + Math.round(width * r), base + (j & 3), half, tall, rank)
    }
    for (let j = 0; j < 8; j++) {
      const extent = width - (hash8(n + 42 + j) % 38)
      stroke(x - extent, base + j, extent * 2, rank | (j < 3 ? 1 : 2))
    }
  }
  for (let i = 0; i < 225; i++) {
    const n = 7 + i * 499
    const x = (hash8(n + 17) * 33 + hash8(n)) & MASK
    const y = 9 + (hash8(n + 42) % 207) + (hash8(n + 1) % 97)
    const width = 22 + (hash8(n + 2) % 123)
    const rank = (i % 16) << 3
    for (let j = 0; j <= 3; j++) {
      const dx = hash8(n + j * 3) % 27
      stroke(x + dx, y + j, width - dx, rank | (j < 2 ? 5 : 6))
    }
  }
  return map
}

export const cloudMap = clouds()
export const ridges = mountains()
