import { hash8 } from './math.js'
import {
  N, NM, NSHIFT, indexOf, PEAK, REGION_N as R, REGION_SHIFT as S,
  MIXED, ALPINE, FOREST, ISLANDS, CANYON, DUNES, VALLEY, FJORD,
} from './world-grid.js'
import { SURFACE as M } from './terrain-materials.js'
import { addOctave } from './noise.js'

const width = 1 << S
const sand = [M.drift, M.dune, M.ochre, M.dune]
const terraces = [M.clay, M.mesa, M.redstone, M.rim]
const cropPairs = [M.wheat, M.crops, M.tilled, M.crops, M.pasture, M.wheat]

function fields(x, y, h, n, seed) {
  const block = ((x >> 6) * 193 + (y >> 6) * 491 + seed)
  const m = hash8(block)
  if (m < 34 || h < 2 || h > 23) return n < 30 ? M.meadow : M.grass
  if (!(x & 63) || !(y & 63)) return m > 223 ? M.beach : M.grove
  const stripe = ((m & 2 ? x : y) >> 2) & 1
  const crop = cropPairs[(m >> 2) % cropPairs.length]
  return crop === M.pasture ? (n < 25 ? M.grass : crop) : crop + stripe
}

function ground(style, x, y, h, slope, n, seed) {
  if (h < 0) return h < -9 ? M.deep : h < -3.1 ? M.water : h < -0.76 ? M.reef : M.foam
  if (h < 1.05 && style !== FJORD) return n < 34 ? M.shingle : style === ISLANDS ? M.sandbar : M.beach
  if (style === DUNES) {
    if (slope < -1.7 || h > 26) return M.drift
    if (slope > 1.4) return M.ochre
    return n > 246 ? M.drift : sand[(h >> 3) & 3]
  }
  if (style === CANYON) {
    if (h < 4) return M.ochre
    return terraces[((h + n / 210) >> 2) & 3]
  }
  if (style === MIXED) return n < 30 ? M.meadow : n > 232 ? M.ochre : M.steppe
  if (style === VALLEY) return fields(x, y, h, n, seed)
  if (style === FJORD) {
    if (h < 11) return h > 6 ? M.moraine : M.tundra
    if (h > 38 + (n >> 6)) return slope > 3.3 ? M.crevasse : slope > 0 ? M.glacier : M.snow
    return slope > 0.5 ? M.moraine : M.scree
  }
  const steep = Math.abs(slope)
  if (h > 51 + Math.min(9, steep) + (n - 128) * 0.017) return slope > 0.45 ? M.ice : M.snow
  if (h > (style === ALPINE ? 26 : 43) || steep > 4.7)
    return slope < -1.4 ? M.granite : slope > 0.8 || n < 18 ? M.cliff : M.stone
  return slope < -1.2 ? M.sunlit : slope > 0.9 || n < 20 ? M.meadow : n > 245 ? M.sunlit : M.grass
}

export function shapeLand({ heightMap, matMap, start, rows }, field, seed, rng) {
  const { height, biome, rugged } = field
  const rock = new Float32Array(512 * 512)
  addOctave(rock, 512, 8, 1, rng)
  addOctave(rock, 512, 4, 0.55, rng)
  addOctave(rock, 512, 2, 0.32, rng)
  for (let y = 0; y < rows; y++) {
    const wy = (y + start) & NM
    const grid = (y >> S) * R
    const south = grid + R
    const sy = (y & (width - 1)) / width
    const row = y << NSHIFT
    const detailRow = (wy & 511) << 9
    let a = height[grid] + sy * (height[south] - height[grid])
    for (let gx = 0; gx < R; gx++) {
      const next = (gx + 1) & (R - 1)
      const b = height[grid + next] + sy * (height[south + next] - height[grid + next])
      const dx = (b - a) / width
      const delta = b - a + height[south + gx] - height[grid + gx]
      const roughness = rugged[grid + gx] / 38
      for (let x = gx << S, j = 0; j < width; j++, x++) {
        const i = row + x
        const n = hash8((wy << NSHIFT) + x + seed)
        const at = detailRow + (x & 511)
        const style = biome[(((y + (n & 7)) & NM) >> S) * R + (((x + ((n >> 3) & 7)) & NM) >> S)]
        const h = a + j * dx + (rock[at] - 0.935) * roughness
        const slope = delta + roughness * (rock[at] - rock[(at - 1026) & 262143])
        const level = h < 1 ? 0 : style === CANYON ? (h >> 2) * 4 + 2 : ((h + 1) >> 1) * 2
        heightMap[i] = level > PEAK ? PEAK : level
        matMap[i] = ground(style, x, wy, h, slope, n, seed)
      }
      a = b
    }
  }
}

export function plantForest({ heightMap, matMap, start, rows }, { biome, forest }, seed) {
  for (let gy = 0; gy < rows; gy += 4) {
    const wy = (gy + start) & NM
    const row = (gy >> S) * R
    for (let gx = 0; gx < N; gx += 4) {
      const cell = row + (gx >> S)
      const hs = hash8(wy * 977 + gx * 131 + seed)
      if (hs >= forest[cell]) continue
      const jitter = hash8(wy * 113 + gx * 337 + seed)
      const cx = gx + (jitter & 3)
      const cy = gy + ((jitter >> 2) & 3)
      const o = indexOf(cx, cy)
      if (matMap[o] < M.grass || matMap[o] > M.sunlit) continue
      const h0 = heightMap[o]
      const kind = biome[cell]
      if (h0 > 40 || kind === DUNES || kind === CANYON) continue
      const leaf = hash8(((gx >> 6) * 6113 + (wy >> 6) * 997) + seed)
      const larch = kind === FOREST && leaf + (jitter >> 3) > 241
      const conifer = !larch && (kind === ALPINE || kind === FOREST && leaf > 60)
      const top = larch ? M.larchTop : conifer ? M.firTop : M.crown
      const r = 2 + ((jitter >> 4) & 1) + Number(larch)
      const base = r + (conifer ? 4 + (jitter >> 6) : 1)
      for (let dy = -r; dy <= r; dy++) {
        for (let dx = -r; dx <= r; dx++) {
          const dist = Math.sqrt(dx * dx + dy * dy)
          if (dist > r + 0.3) continue
          if (cy + dy < 0 || cy + dy >= rows) continue
          const idx = indexOf(cx + dx, cy + dy)
          if (matMap[idx] < M.beach || matMap[idx] > M.larchDark) continue
          const nh = h0 + 1 + Math.round((1 - dist / (r + 0.5)) * base)
          if (nh <= heightMap[idx]) continue
          heightMap[idx] = nh
          matMap[idx] = top + (dist < 1.1 ? 0 : dist < r - 0.5 ? 1 : 2)
        }
      }
    }
  }
}
