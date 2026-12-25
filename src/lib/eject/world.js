import { mulberry32 } from './noise.js'
import { generateClouds } from '../weather/field.js'
import { N, NM, PEAK, indexOf, regionOf, terrains } from './world-grid.js'
import { drawChart } from './world-chart.js'
import { geography } from './geography.js'
import { bandCount, bandSource, renderBand, stitch, createGrid } from './bands.js'
import { sitesFor } from './starting-points.js'
import { settle } from './settlements.js'

export { N, NM, NSHIFT } from './world-grid.js'

const RELIEF_STEP = 128
const columns = N / RELIEF_STEP
function reliefMap(grid) {
  const result = new Float32Array(columns * columns)
  for (let j = 0; j < columns; j++) {
    for (let i = 0; i < columns; i++) {
      let sum = 0
      for (let y = -6; y <= 6; y++) {
        for (let x = -6; x <= 6; x++) {
          const z = grid.heightMap[indexOf(i * RELIEF_STEP + x * 64, j * RELIEF_STEP + y * 64)]
          sum += (Math.min(z, 24) * 0.58 + Math.max(z - 24, 0) * 1.27) * (7 - Math.abs(x)) * (7 - Math.abs(y))
        }
      }
      result[j * columns + i] = Math.min(1.17, 0.14 + sum / 67500)
    }
  }
  return result
}

let cached

export function selectRegion(map, terrain) {
  return { ...map, spawn: map.starts[terrain] ?? map.starts.mixed, settings: { ...map.settings, terrain } }
}

export function generateMap(settings) {
  const { terrain, seed, land } = settings
  if (cached?.settings.seed === seed && cached.settings.land === land) return selectRegion(cached, terrain)
  const field = geography(seed, land)
  const grid = createGrid()
  for (let index = 0; index < bandCount; index++) {
    stitch(grid, renderBand(bandSource(field, index), index, seed))
  }
  cached = finishMap(settings, grid, field)
  return cached
}

export function finishMap({ terrain, seed, land }, grid, field) {
  const nz = new Uint8Array(256 * 256)
  const rng = mulberry32(Math.imul(seed, 7919) + 13)
  for (let i = 0; i < nz.length; i++) nz[i] = (rng() * 256) | 0
  settle(grid, field, seed)
  sitesFor(grid, field)
  const volume = generateClouds(seed)
  const result = {
    ...grid, volume, nz, top: PEAK, starts: field.starts, regions: field.regions,
    relief: reliefMap(grid), overview: drawChart(grid),
    settings: { seed, land },
  }
  return selectRegion(result, terrain)
}

export function createWorld() {
  let map
  let revision = 0
  const spawn = { x: 0, y: 0 }
  const offset = { x: 0, y: 0 }
  const at = (x, y) => indexOf(Math.floor(x) + offset.x, Math.floor(y) + offset.y)
  const groundAt = (x, y) => map.heightMap[at(x, y)]
  const region = (x, y) => terrains[map.regions[regionOf(x + offset.x, y + offset.y)]]

  function install(chart, anchor) {
    revision++
    map = chart
    spawn.x = anchor ? Math.floor(anchor.x) : map.spawn.x
    spawn.y = anchor ? Math.floor(anchor.y) : map.spawn.y
    offset.x = (map.spawn.x - spawn.x) & NM
    offset.y = (map.spawn.y - spawn.y) & NM
  }

  function skyline(x, y) {
    const a = (x + offset.x) / RELIEF_STEP, b = (y + offset.y) / RELIEF_STEP
    const ix = Math.floor(a), iy = Math.floor(b)
    const col = ix & (columns - 1), next = (ix + 1) & (columns - 1)
    const row = (iy & (columns - 1)) * columns, below = ((iy + 1) & (columns - 1)) * columns
    const r = map.relief
    const u = r[row + col] + (a - ix) * (r[row + next] - r[row + col])
    const v = r[below + col] + (a - ix) * (r[below + next] - r[below + col])
    return u + (b - iy) * (v - u)
  }

  /** the tallest ground under a jet and along the next stretch of its path */
  function groundAhead(j, speed) {
    const sn = Math.sin(j.yaw)
    const cs = Math.cos(j.yaw)
    let top = 0
    for (let i = 0; i <= 4; i++) {
      const d = speed * 0.16 * i
      for (let side = -1; side <= 1; side++) {
        const h = groundAt(j.x + sn * d + cs * side * 7, j.y - cs * d + sn * side * 7)
        if (h > top) top = h
      }
    }
    return top
  }

  return {
    install, spawn, offset, at, groundAt, groundAhead, region, skyline,
    build(options) { install(generateMap(options), null) },
    get heightMap() { return map.heightMap },
    get matMap() { return map.matMap },
    get volume() { return map.volume },
    get nz() { return map.nz },
    get top() { return map.top },
    get revision() { return revision },
  }
}
