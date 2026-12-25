import { clamp, hash8 } from './math.js'
import { N, NM, NSHIFT, indexOf, PEAK } from './world-grid.js'
import { SURFACE as M } from './terrain-materials.js'

export function landCover(p) {
  if (p.terrain === 'alpine') return clamp(0.55 + 0.69 * p.land, 0.45, 0.96)
  if (p.terrain === 'forest') return clamp(0.51 + 0.77 * p.land, 0.43, 0.96)
  if (p.terrain === 'city') return clamp(0.18 + 0.91 * p.land, 0.16, 0.86)
  if (p.terrain === 'ocean') return clamp(p.land * 0.24, 0.01, 0.21)
  return clamp(p.land, 0.02, 0.9)
}

export function shapeLand({ heightMap, matMap }, elevation, sea, terrain) {
  const alpine = terrain === 'alpine'
  const forest = terrain === 'forest'
  const ocean = terrain === 'ocean'
  const mixed = terrain === 'mixed'
  const sand = ocean ? 0.026 : alpine ? 0.004 : 0.012
  const span = 1 / Math.max(0.05, 1 - sea - sand)
  for (let y = 0; y < N; y++) {
    const row = y << NSHIFT
    const rowNW = ((y - 3) & NM) << NSHIFT
    const rowSE = ((y + 3) & NM) << NSHIFT
    for (let x = 0; x < N; x++) {
      const o = row | x
      const hs = hash8(o)
      const d = elevation[o] - sea
      if (d < 0) {
        const depth = (-d + (hs - 128) * 0.00004) * (ocean ? 0.58 : 1)
        matMap[o] = depth > 0.074 ? M.deep : depth > 0.032 ? M.water : depth > 0.008 ? M.reef : M.foam
        heightMap[o] = 0
        continue
      }
      if (d < sand) {
        matMap[o] = hs < 34 ? M.shingle : ocean ? M.sandbar : M.beach
        heightMap[o] = 0
        continue
      }
      const h = (d - sand) * span
      const slope = elevation[rowNW | ((x - 3) & NM)] - elevation[rowSE | ((x + 3) & NM)]
      const lit = slope < -0.01
      const shade = slope > 0.01
      let lv = h < 0.5 ? 1 + (h * 16 | 0) : h < 0.78 ? 9 + ((h - 0.5) / 0.07 | 0) : 13 + ((h - 0.78) / 0.09 | 0)
      lv = Math.min(lv, 15)
      let height = lv <= 8 ? lv * 2 : 16 + (lv - 8) * 3
      if (alpine || mixed && h > 0.4) {
        const fault = elevation[indexOf(y + 337, -x + 97)]
        const ridge = Math.max(0, 1 - 4 * Math.abs(fault - 0.52))
        const base = alpine ? h * (93 + ridge * 51) : 13 + (h - 0.4) * (59 + ridge * 23)
        height = Math.min(PEAK, Math.ceil(base / 2) * 2)
        const snow = alpine ? 54 : 36
        const snowline = snow + Math.min(12, Math.abs(slope * 182)) + (hs - 128) * 0.014 + (shade ? 2 : 0)
        lv = height > snowline ? 13 : height > snow * 0.54 || Math.abs(slope) > 0.046 ? 9 : 5
      } else if (ocean || terrain === 'city' || forest) {
        height = Math.ceil(h * (ocean ? 14 : forest ? 30 : 17)) * 2
        lv = ocean || terrain === 'city' ? 4 : height > 43 ? 9 : 5
      }
      heightMap[o] = height
      if (lv >= 13) matMap[o] = shade ? M.ice : M.snow
      else if (lv >= 9) matMap[o] = lit ? M.granite : shade ? M.cliff : hs < 18 ? M.cliff : M.stone
      else matMap[o] = lit ? M.sunlit : shade ? M.meadow : hs < 20 ? M.meadow : hs > 242 ? M.sunlit : M.grass
    }
  }
}

export function plantForest({ heightMap, matMap }, elevation, sea, terrain) {
  const forest = terrain === 'forest'
  const pine = terrain === 'alpine'
  const step = forest ? 4 : 5
  for (let gy = 0; gy < N; gy += step) {
    for (let gx = 0; gx < N; gx += step) {
      const hs = hash8(gy * 977 + gx * 131 + 7)
      const cx = (gx + (hs & 3)) & NM
      const cy = (gy + ((hs >> 2) & 3)) & NM
      const o = indexOf(cx, cy)
      if (matMap[o] < M.grass || matMap[o] > M.sunlit) continue
      const h0 = heightMap[o]
      if (h0 > (forest ? 43 : pine ? 26 : 14)) continue
      const trees = elevation[indexOf(910 - cx, cy + 613)]
      const density = forest ? (trees - 0.28) * 5 : pine ? (trees - 0.35) * 4 : (trees - sea) * 30
      if (density <= 0 || density * 255 < hash8(o + 99)) continue
      const field = elevation[indexOf(cy - 310, cx + 134)]
      const larch = forest && field > 0.69
      const conifer = !larch && (pine || forest && field > 0.32 || terrain === 'mixed' && field > 0.59)
      const top = larch ? M.larchTop : conifer ? M.firTop : M.crown
      const r = 2 + ((hs >> 4) & 1) + Number(larch)
      const base = r + (conifer ? 4 + (hs >> 6) : 1)
      for (let dy = -r; dy <= r; dy++) {
        for (let dx = -r; dx <= r; dx++) {
          const dist = Math.sqrt(dx * dx + dy * dy)
          if (dist > r + 0.3) continue
          const idx = indexOf(cx + dx, cy + dy)
          if (matMap[idx] < M.beach) continue
          const nh = h0 + 1 + Math.round((1 - dist / (r + 0.5)) * base)
          if (nh <= heightMap[idx]) continue
          heightMap[idx] = nh
          matMap[idx] = top + (dist < 1.1 ? 0 : dist < r - 0.5 ? 1 : 2)
        }
      }
    }
  }
}
