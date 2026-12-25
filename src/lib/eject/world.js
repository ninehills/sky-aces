import { clamp, hash8 } from './math.js'
import { N, NM, NSHIFT, PEAK } from './world-grid.js'
import { shapeLand, plantForest, landCover } from './landscape.js'
import { settle } from './settlements.js'

export { N, NM, NSHIFT }
export const NC = 1024 // cloud map size (wraps)
export const NCM = NC - 1
export const NCSHIFT = 10
export const CK = 8 // cloud stack height
export const CLOUD_ALT = 40
export const ZTOP = CLOUD_ALT + CK
const CUT_N = 1 << 16 // cells of cloud cut away at once
const CUT_HEAL = 11 // seconds a cut in a cloud takes to close up

function mulberry32(seed) {
  let a = seed | 0
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

// tileable value noise, one octave added into `field`
function addOctave(field, n, cell, amp, rnd) {
  const P = n / cell
  const lat = new Float32Array(P * P)
  for (let i = 0; i < lat.length; i++) lat[i] = rnd()
  const x0 = new Int32Array(n)
  const x1 = new Int32Array(n)
  const tx = new Float32Array(n)
  for (let x = 0; x < n; x++) {
    const g = x / cell
    const i = Math.floor(g)
    const f = g - i
    x0[x] = i % P
    x1[x] = (i + 1) % P
    tx[x] = f * f * (3 - 2 * f)
  }
  for (let y = 0; y < n; y++) {
    const ra = x0[y] * P
    const rb = x1[y] * P
    const ty = tx[y]
    const row = y * n
    for (let x = 0; x < n; x++) {
      const a0 = lat[ra + x0[x]]
      const b0 = lat[rb + x0[x]]
      const va = a0 + (lat[ra + x1[x]] - a0) * tx[x]
      const vb = b0 + (lat[rb + x1[x]] - b0) * tx[x]
      field[row + x] += amp * (va + (vb - va) * ty)
    }
  }
}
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
  const { heightMap, matMap, spawn, top, cloudN, nz } = world
  return { heightMap, matMap, spawn, top, cloudN, nz, settings: { terrain, seed, land } }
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
  const cloudN = new Uint8Array(NC * NC)
  // the clouds as they were made, and the cells cut out of them since (which, and when): a jet
  // flying through a cloud tears a channel through it, and the oldest cuts are put back in turn
  const cloudBase = new Uint8Array(NC * NC)
  const cutIdx = new Int32Array(CUT_N)
  const cutAt = new Float32Array(CUT_N)
  let cutHead = 0
  let cutTail = 0
  const nz = new Uint8Array(256 * 256)
  let revision = 0
  let cloudRevision = 0
  let top = ZTOP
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
    cloudN.set(map.cloudN)
    cloudBase.set(cloudN)
    cutHead = cutTail = 0
    top = map.top
  }

  function build(p) {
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
    top = p.terrain === 'islands' || p.terrain === 'ocean' ? ZTOP : PEAK

    // clouds: clusters of round puffs. Each cell holds (rank << 4) | thickness; a cloud shows
    // when its rank is under the cover setting, so the slider adds and removes whole clouds.
    cloudN.fill(0)
    for (let i = 0; i < 200; i++) {
      const rank = i & 15
      const cx = rnd() * NC
      const cy = rnd() * NC
      const sc = 0.6 + rnd() * rnd() * 1.25
      const ang = 0.35 + (rnd() - 0.5) * 1.3
      const len = (12 + rnd() * 24) * sc
      const puffs = 4 + ((rnd() * 7) | 0)
      for (let q = 0; q < puffs; q++) {
        const t = (q / (puffs - 1)) * 2 - 1
        const pxc = cx + Math.cos(ang) * t * len + (rnd() - 0.5) * 9 * sc
        const pyc = cy + Math.sin(ang) * t * len + (rnd() - 0.5) * 9 * sc
        const r = (6 + rnd() * 8) * sc * (1 - 0.45 * Math.abs(t))
        const maxT = clamp(Math.round(r * 0.6), 2, CK)
        const ri = Math.ceil(r)
        for (let dy = -ri; dy <= ri; dy++) {
          for (let dx = -ri; dx <= ri; dx++) {
            const d2 = (dx * dx + dy * dy) / (r * r)
            if (d2 > 1) continue
            const tk = Math.max(1, Math.round(Math.sqrt(1 - d2) * maxT))
            const xx = (Math.round(pxc) + dx) & NCM
            const yy = (Math.round(pyc) + dy) & NCM
            const oo = (yy << NCSHIFT) | xx
            if (tk > (cloudN[oo] & 15)) cloudN[oo] = (rank << 4) | tk
          }
        }
      }
    }
    cloudBase.set(cloudN)
    cutHead = 0
    cutTail = 0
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

  function cutCloud(p, time, x, y, z, r) {
    if (!p.cloudCut || z < CLOUD_ALT - 3 || z > ZTOP + 3) return false
    const rankMax = Math.round(clamp(p.clouds, 0, 1) * 16)
    if (rankMax <= 0) return false
    const mx = (x - ((time * 7) % NC) + NC) | 0
    const my = (y - ((time * 3) % NC) + NC) | 0
    const here = cloudBase[((my & NCM) << NCSHIFT) | (mx & NCM)]
    const ri = Math.ceil(r) + 4
    for (let dy = -ri; dy <= ri; dy++) {
      for (let dx = -ri; dx <= ri; dx++) {
        const xx = (mx + dx) & NCM
        const yy = (my + dy) & NCM
        const oo = (yy << NCSHIFT) | xx
        const cv = cloudN[oo]
        if (cv === 0) continue
        const d = Math.sqrt(dx * dx + dy * dy) - (hash8(xx * 7 + yy * 13) / 255 - 0.5) * 3
        let next = cv
        if (d <= r) next = 0
        else if (d <= r + 3 && cv === cloudBase[oo] && (cv & 15) > 1) next = (cv & 0xf0) | Math.max(1, (cv & 15) - 2)
        if (next === cv) continue
        cloudRevision++
        cloudN[oo] = next
        const full = ((cutHead + 1) & (CUT_N - 1)) === cutTail
        if (full) { cloudN[cutIdx[cutTail]] = cloudBase[cutIdx[cutTail]]; cutTail = (cutTail + 1) & (CUT_N - 1) }
        cutIdx[cutHead] = oo
        cutAt[cutHead] = time
        cutHead = (cutHead + 1) & (CUT_N - 1)
      }
    }
    return here !== 0 && here >> 4 < rankMax
  }

  function restoreClouds(time) {
    while (cutTail !== cutHead && time - cutAt[cutTail] > CUT_HEAL) {
      const oo = cutIdx[cutTail]
      // (a cell still inside a newer cut stays cut: that one will put it back)
      cloudRevision++
      cloudN[oo] = cloudBase[oo]
      cutTail = (cutTail + 1) & (CUT_N - 1)
    }
  }

  return {
    build, install, spawn, heightMap, matMap, cloudN, nz, groundAt, groundAhead, cutCloud, restoreClouds,
    get top() { return top },
    get revision() { return revision },
    get cloudRevision() { return cloudRevision },
  }
}
