import { mulberry32, addOctave } from './noise.js'
import { generateClouds } from '../weather/field.js'
import { N, NM, NSHIFT, PEAK } from './world-grid.js'
import { shapeLand, plantForest, landCover } from './landscape.js'
import { settle } from './settlements.js'

export { N, NM, NSHIFT }
function normalise(field) {
  let mn = Infinity
  let mx = -Infinity
  for (let i = 0; i < field.length; i++) {
    const v = field[i]
    if (v < mn) mn = v
    if (v > mx) mx = v
  }
  const k = 1 / (mx - mn || 1)
  for (let i = 0; i < field.length; i++) field[i] = (field[i] - mn) * k
}

export function generateMap(params) {
  const { terrain, seed, land } = params
  const world = createWorld()
  world.build(params)
  const { heightMap, matMap, spawn, top, volume, nz } = world
  return { heightMap, matMap, spawn, top, volume, nz, settings: { terrain, seed, land } }
}

function tileMap(source, target, dx, dy) {
  if (!dx && !dy) return target.set(source)
  for (let y = 0; y < N; y++) {
    const from = y * N
    const row = ((y + dy) & NM) * N
    target.set(source.subarray(from, from + N - dx), row + dx)
    target.set(source.subarray(from + N - dx, from + N), row)
  }
}

export function createWorld() {
  const heightMap = new Uint8Array(N * N)
  const matMap = new Uint8Array(N * N)
  let volume
  const nz = new Uint8Array(256 * 256)
  let revision = 0
  let top = PEAK
  const spawn = { x: N / 2, y: N / 2 }

  function install(map, anchor) {
    revision++
    const dx = anchor ? ((anchor.x | 0) - map.spawn.x) & NM : 0
    const dy = anchor ? ((anchor.y | 0) - map.spawn.y) & NM : 0
    tileMap(map.heightMap, heightMap, dx, dy)
    tileMap(map.matMap, matMap, dx, dy)
    spawn.x = (map.spawn.x + dx) & NM
    spawn.y = (map.spawn.y + dy) & NM
    nz.set(map.nz)
    volume = map.volume
    top = map.top
  }

  function build(options) {
    const p = options.terrain === 'shuffle' ? { ...options, terrain: 'mixed' } : options
    revision++
    const rnd = mulberry32((p.seed | 0) * 7919 + 13)
    for (let i = 0; i < nz.length; i++) nz[i] = (rnd() * 256) | 0

    const E = new Float32Array(N * N)
    addOctave(E, N, 512, 0.55, rnd)
    addOctave(E, N, 256, 1, rnd)
    addOctave(E, N, 128, 0.5, rnd)
    addOctave(E, N, 64, 0.25, rnd)
    addOctave(E, N, 32, 0.11, rnd)
    addOctave(E, N, 16, 0.05, rnd)
    normalise(E)

    // sea level from the wanted share of land
    const bins = new Uint32Array(1024)
    for (let o = 0; o < E.length; o++) bins[(E[o] * 1023) | 0]++
    const land = landCover(p)
    let acc = 0
    let sea = 1
    const target = (1 - land) * E.length
    for (let b = 0; b < 1024; b++) {
      acc += bins[b]
      if (acc >= target) { sea = (b + 1) / 1023; break }
    }
    const grid = { heightMap, matMap, spawn }
    shapeLand(grid, E, sea, p.terrain)
    plantForest(grid, E, sea, p.terrain)

    // a start over open water next to land
    let best = -1
    for (let tries = 0; tries < 400; tries++) {
      const x = (rnd() * N) | 0
      const y = (rnd() * N) | 0
      const here = matMap[(y << NSHIFT) | x]
      if (here > 2) continue
      let landNear = 0
      for (let a = 0; a < 8; a++) {
        const xx = (x + Math.cos(a * 0.785) * 120) & NM
        const yy = (y + Math.sin(a * 0.785) * 120) & NM
        if (matMap[(yy << NSHIFT) | xx] >= 4) landNear++
      }
      if (landNear > best && landNear <= 5) { best = landNear; spawn.x = x; spawn.y = y }
    }

    settle(grid, p)
    top = p.terrain === 'islands' || p.terrain === 'ocean' ? 48 : PEAK
    volume = generateClouds(p.seed)
  }

  const groundAt = (x, y) => heightMap[(((y | 0) & NM) << NSHIFT) | ((x | 0) & NM)]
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
    build, install, spawn, heightMap, matMap, nz, groundAt, groundAhead,
    get volume() { return volume },
    get top() { return top },
    get revision() { return revision },
  }
}
