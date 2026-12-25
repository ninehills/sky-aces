import { mulberry32, addOctave } from './noise.js'
import { clamp } from './math.js'
import {
  N, NM, REGION_N as R, REGION_SHIFT, terrains, MIXED, ALPINE, OCEAN, FOREST, CITY, ISLANDS, CANYON, DUNES, VALLEY, FJORD,
} from './world-grid.js'

const side = 6
const spacing = R / side
const count = R * R
const shift = 1 << REGION_SHIFT
const wrap = i => (i + side) % side
const nearest = (a, b) => a - b - Math.round((a - b) / side) * side
const distance = (a, b) => Math.hypot(nearest(a.x, b.x), nearest(a.y, b.y))

function centers(rng) {
  const sites = Array.from({ length: side * side }, (_, i) => ({
    x: i % side + 0.25 + 0.5 * rng(), y: Math.floor(i / side) + 0.25 + 0.5 * rng(),
    region: -1, best: -Infinity, point: { x: 0, y: 0 }, prominence: 0.89 + 0.22 * rng(),
  }))
  const assign = (region, n, weight, noise) => {
    for (let step = 0; step < n; step++) {
      let best = -Infinity, choice
      for (const site of sites) {
        if (site.region !== -1) continue
        const score = weight(site, step) + noise * rng()
        if (score <= best) continue
        best = score
        choice = site
      }
      choice.region = region
    }
  }
  const near = (point, type) => {
    let d = side
    for (const site of sites) {
      if (site.region === type) d = Math.min(d, distance(point, site))
    }
    return d
  }
  const phase = Array.from({ length: 4 }, () => rng() * Math.PI * 2)
  const shelf = ({ x, y }) => {
    x *= 2 * Math.PI / side
    y *= 2 * Math.PI / side
    return Math.sin(x + phase[0]) + Math.cos(y + phase[1]) + 0.83 * Math.sin(x + y + phase[2]) + 0.72 * Math.cos(x - y + phase[3])
  }
  assign(OCEAN, 6, shelf, 0.75)
  assign(ALPINE, 3, (p, i) => (i ? -near(p, ALPINE) : 0) - Math.abs(near(p, OCEAN) - 2.1), 1.1)
  assign(FJORD, 3, p => -near(p, ALPINE) - 0.91 * near(p, OCEAN), 0.63)
  assign(ISLANDS, 5, p => shelf(p) * 0.38 - near(p, OCEAN), 0.68)
  assign(DUNES, 3, (p, i) => near(p, ALPINE) * 0.45 + near(p, FJORD) * 0.51 + near(p, OCEAN) * 0.38 - (i ? near(p, DUNES) : 0), 0.6)
  assign(CANYON, 2, p => -near(p, DUNES) + near(p, FJORD) * 0.28 - 0.18 * shelf(p), 0.75)
  assign(CITY, 2, (p, i) => (i ? near(p, CITY) * 0.7 : 0) - Math.min(near(p, OCEAN), near(p, ISLANDS)), 0.85)
  assign(VALLEY, 3, p => -near(p, CITY) * 0.61 - near(p, CANYON) * 0.4, 0.83)
  assign(FOREST, 5, p => -near(p, ALPINE) * 0.4 + near(p, DUNES) * 0.24 - near(p, VALLEY) * 0.3, 0.96)
  for (const site of sites) if (site.region < 0) site.region = MIXED
  return Array.from({ length: side }, (_, i) => sites.slice(i * side, (i + 1) * side))
}

function layer(rng, cell, octaves, gain) {
  const map = new Float32Array(count)
  let sum = 0, power = 1
  for (let i = 0; i < octaves; i++) {
    addOctave(map, R, cell, power, rng)
    sum += power
    power *= gain
    cell /= 2
  }
  for (let i = 0; i < count; i++) map[i] = (map[i] - sum * 0.5) / sum
  return map
}

function mixRegions(cells, w, x, y) {
  const a = Math.floor(x), b = Math.floor(y)
  let high = 0, sum = 0, closest
  w.fill(0)
  for (let j = b - 1; j <= b + 1; j++) {
    const jy = wrap(j)
    for (let i = a - 1; i <= a + 1; i++) {
      const ix = wrap(i)
      const c = cells[jy][ix]
      const dx = x - (c.x + i - ix), dy = y - (c.y + j - jy)
      const f = 1.34 - (dx * dx + dy * dy) / c.prominence
      if (f <= 0) continue
      const strength = f * f * f
      w[c.region] += strength
      sum += strength
      if (strength > high) {
        high = strength
        closest = c
      }
    }
  }
  for (let i = 0; i < w.length; i++) w[i] /= sum
  return closest
}

export function geography(seed, land) {
  const rng = mulberry32(Math.imul(seed, 2179) + 71)
  const cells = centers(mulberry32(Math.imul(seed, 3989) + 273))
  const xNoise = layer(rng, 64, 4, 0.48), yNoise = layer(rng, 64, 4, 0.48)
  const base = layer(rng, 64, 6, 0.62), fault = layer(rng, 128, 6, 0.54)
  const moisture = layer(rng, 32, 5, 0.62)
  const w = new Float64Array(terrains.length)
  const height = new Float32Array(count)
  const regions = new Uint8Array(count)
  const biome = new Uint8Array(count)
  const forest = new Uint8Array(count)
  const rugged = new Uint8Array(count)
  const skew = rng() > 0.5 ? 1 : -1
  const waterline = (0.33 - land) * 33
  for (let y = 0; y < R; y++) {
    for (let x = 0; x < R; x++) {
      const i = y * R + x
      const nx = xNoise[i], ny = yNoise[i], h = base[i], z = fault[i], wet = moisture[i]
      const closest = mixRegions(cells, w, x / spacing + 0.78 * nx, y / spacing + 0.78 * ny)
      const snow = w[ALPINE] + w[FJORD]
      const dry = w[DUNES] + w[CANYON]
      const coast = w[OCEAN] + w[ISLANDS] + w[MIXED]
      const wood = w[FOREST] + w[ALPINE] * 0.42
      const cut = Math.abs(z + 0.24 * nx)
      const ridge = Math.max(0, 1 - Math.abs(ny - h * 0.48) * 5)
      const inland = 15 + 85 * h + 19 * wet
      const peak = 31 + h * 151 + ridge * (36 + 18 * wet)
      const inlet = clamp((cut - 0.021) * 12, 0, 1)
      const canyon = Math.min(1, Math.max(0, (cut - 0.026) * 10))
      const valley = Math.min(1, cut * 14)
      const dune = (x + y * skew) * (2 * Math.PI * 78 / R) + 7 * ny + 3 * Math.sin(nx * 18)
      let level = (w[MIXED] * 0.73 + w[FOREST]) * inland
        + w[OCEAN] * (-16 + h * 57 + 11 * wet)
        + w[ISLANDS] * (-3 + h * 92 + 17 * wet)
        + w[ALPINE] * peak
        + w[FJORD] * ((75 + h * 59 + 31 * ridge) * inlet - 27)
        + w[CITY] * (6 + h * 37 + 21 * z)
        + w[VALLEY] * (2 + 9 * valley + 29 * h + 18 * z - 13 * (1 - valley) ** 2)
        + w[CANYON] * (-5 + 53 * canyon + h * 53 + 9 * wet)
        + w[DUNES] * (13 + h * 42 + (0.5 + 0.5 * Math.sin(dune)) ** 2 * 13)
      level -= waterline * (0.65 + coast * 0.64)
      level += (nx - ny) * 9
      height[i] = level
      regions[i] = closest.region
      const detail = wet * 0.4 + h * 0.14
      const style = dry + detail > 0.55 ? w[CANYON] > w[DUNES] ? CANYON : DUNES
        : snow - detail > 0.53 ? w[FJORD] > w[ALPINE] ? FJORD : ALPINE
        : w[VALLEY] + detail > 0.41 ? VALLEY
        : dry + detail > 0.32 ? MIXED
        : coast > 0.72 ? ISLANDS : FOREST
      biome[i] = style
      const density = (wood * 1.15 + w[MIXED] * 0.33 + w[ISLANDS] * 0.19 + 0.1 + wet * 1.8) *
        (1 - dry) * (1 - w[CITY] * 0.92) * (1 - w[VALLEY] * 0.9)
      forest[i] = clamp(density * 255, 0, 255)
      rugged[i] = clamp(34 + snow * 121 + w[CANYON] * 103 + w[FOREST] * 42 - w[VALLEY] * 24, 10, 185)
      const type = closest.region
      const target = type === OCEAN ? -18 : type === FJORD || type === ISLANDS ? -1 :
        type === ALPINE ? 44 : type === CANYON ? 26 : type === CITY ? 7 : 14
      const score = w[type] - Math.abs(level - target) * 0.006 - (Math.abs(nx) + Math.abs(ny)) * 0.06
      if (score > closest.best) {
        closest.best = score
        closest.point.x = x * shift
        closest.point.y = y * shift
      }
    }
  }
  const anchors = cells.flat()
  const starts = {}
  for (const [index, name] of terrains.entries()) {
    const list = anchors.filter(c => c.region === index).sort((a, b) => b.best - a.best)
    const candidate = list.find(({ point: p }) => p.x > N / 15 && p.y > N / 15 && p.x < N * 14 / 15 && p.y < N * 14 / 15) ?? list[0]
    const { x, y } = candidate.point
    starts[name] = { x: (x - 175) & NM, y: (y + 140) & NM }
  }
  return { regions, biome, forest, height, rugged, starts, anchors }
}
