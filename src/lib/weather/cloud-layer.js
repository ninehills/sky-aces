import { clamp, hash8 } from '../eject/math.js'
import { deckNoise, deckOpacity } from './ceiling.js'
import { createShowers } from './showers.js'
import { createSlices, indexParts, mass } from './density.js'
import { maxParts, sculpt } from './shapes.js'
import { COUNT, SIDE, GRID } from './field.js'

const wrap = x => x - SIDE * Math.round(x / SIDE)
const smooth = x => x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x)
export function createCloudLayer(world, air) {
  const clouds = Array.from({ length: COUNT }, () => ({
    slices: createSlices(),
    parts: Array.from({ length: maxParts }, () => ({})),
    shaft: { x: 0, y: 0, floor: -2, r: 0, h: 0 },
  }))
  const active = []
  const rain = createShowers(air, clouds, mass)
  const cuts = new Uint8Array(GRID * GRID)
  const touched = new Uint16Array(GRID * GRID)
  let count = 0, age = 0, revision = 0, last = -1, layout = -1
  let shapeRevision = 0
  let focusX = 0, focusY = 0

  function arrange() {
    const field = world.volume
    const cover = clamp((0.927 - air.threshold) * 1.58, 0, 1)
    const key = world.revision * 1048576 + Math.round(cover * 512) * 1024 + Math.round(air.convection * 512)
    if (layout === key) return
    layout = key
    shapeRevision++
    active.length = 0
    for (let i = 0; i < COUNT; i++) {
      const bank = clouds[i]
      const off = i * 8
      const rank = field[off + 5]
      const growth = smooth((cover - rank) * 6.2)
      const sameSize = bank.size === growth
      bank.size = growth
      bank.on = growth > 0.02
      if (!bank.on) continue
      const angle = field[off + 6], variety = field[off + 7]
      const r = field[off + 3] * (0.64 + growth * 0.36)
      const h = field[off + 4] * (0.5 + growth * 0.5)
      const humid = hash8(i * 37 + Math.round(variety * 511)) / 255
      const onset = 0.3 + 0.32 * humid
      const storm = i % 3 !== 0 ? smooth((air.convection - onset) / 0.49) : 0
      bank.cx = field[off] + focusX
      bank.cy = field[off + 1] + focusY
      active.push(bank)
      const updraft = growth * smooth((variety - 0.21) / 0.55) * smooth((storm - 0.65) / 0.35)
      if (sameSize && bank.storm === storm && bank.revision === world.revision &&
          (!updraft || bank.ceiling === air.ceiling)) continue
      bank.storm = storm
      bank.revision = world.revision
      bank.ceiling = air.ceiling
      const high = field[off + 2] > 130
      bank.base = field[off + 2] - (high ? 59 : 16) * storm
      bank.radius = r
      sculpt(bank, i, angle, variety, h * (high ? 1 + 0.2 * storm : 1), air.ceiling, updraft)
      indexParts(bank)
      bank.shaft.h = bank.base + 10
      bank.shaft.r = r * 1.09
    }
  }
  function align(spawn, yaw) {
    const sn = Math.sin(yaw), cs = Math.cos(yaw)
    let best = -Infinity
    const field = world.volume
    for (let a = 0; a < SIDE; a += 32) {
      for (let b = 0; b < SIDE; b += 32) {
        let left = 0, right = 0, penalty = 0
        for (let i = 0; i < COUNT; i++) {
          const o = i * 8
          const x = wrap(field[o] - a), y = wrap(field[o + 1] - b)
          if (x * x + y * y < 238 ** 2) { penalty += 150; break }
          const d = x * sn - y * cs
          if (d <= 0 || d > 1150) continue
          const u = x * cs + y * sn
          if (d < 770 && Math.abs(u) < field[o + 3] + 83 && field[o + 2] < 145) penalty += 24
          if (field[o + 5] > 0.83) continue
          const score = 48 - 0.12 * Math.abs(d - (u < 0 ? 380 : 480)) - 0.19 * Math.abs(Math.abs(u) - 0.45 * d)
            - Math.max(0, field[o + 5] - 0.39) * 34 - (field[o + 2] > 153 ? 5 : 0)
          if (u < 0) left = Math.max(left, score)
          else right = Math.max(right, score)
        }
        if (left + right - penalty <= best) continue
        best = left + right - penalty
        focusX = spawn.x - a
        focusY = spawn.y - b
      }
    }
    layout = -1
    rain.reset()
    arrange()
  }
  function clear() {
    cuts.fill(0)
    count = 0
    revision++
  }
  function step(dt, enabled) {
    if (world.revision !== last || (!enabled && count)) {
      last = world.revision
      clear()
    }
    arrange()
    rain.soak(dt)
    if (!count) return
    age += dt
    if (age < 0.09) return
    const loss = Math.ceil(age * 60)
    age = 0
    for (let i = count - 1; i >= 0; i--) {
      const id = touched[i]
      cuts[id] = Math.max(0, cuts[id] - loss)
      if (!cuts[id]) touched[i] = touched[--count]
    }
    revision++
  }
  function sample(x, y, z, charged) {
    x -= air.x
    y -= air.y
    for (const bank of active) {
      if (z < bank.low || z > bank.top) continue
      if (charged && bank.storm < 0.25) continue
      const dx = wrap(x - bank.cx), dy = wrap(y - bank.cy)
      if (dx * dx + dy * dy > bank.span * bank.span) continue
      const d = mass(bank, dx, dy, z) * bank.size
      if (!d) continue
      return charged ? d * bank.storm : d
    }
    return 0
  }
  function channel(x, y) {
    return ((Math.round((y - air.y) / 8) & 255) << 8) | (Math.round((x - air.x) / 8) & 255)
  }
  function wake(x, y) {
    const u = (x - air.x) / 8, v = (y - air.y) / 8
    const i = Math.floor(u), j = Math.floor(v), l = i & 255, r = (i + 1) & 255
    const a = (j & 255) << 8, b = ((j + 1) & 255) << 8
    const top = cuts[a | l] + (cuts[a | r] - cuts[a | l]) * (u - i)
    const bottom = cuts[b | l] + (cuts[b | r] - cuts[b | l]) * (u - i)
    return (top + (bottom - top) * (v - j)) / 255
  }
  function density(x, y, z) {
    const amount = sample(x, y, z, false)
    return count && amount ? amount * (1 - wake(x, y)) : amount
  }
  function pierce(j, radius, enabled) {
    const amount = sample(j.x, j.y, j.z, false)
    if (!enabled || amount <= 0.04) return amount
    const span = Math.ceil(radius / 8)
    for (let y = -span; y <= span; y++) {
      for (let x = -span; x <= span; x++) {
        const v = Math.round(176 * (1 - (x * x + y * y) / (span * span)))
        const id = channel(j.x + x * 8, j.y + y * 8)
        if (v <= cuts[id]) continue
        if (!cuts[id]) touched[count++] = id
        cuts[id] = v
      }
    }
    revision++
    return amount
  }
  function trace(a, b, limit) {
    const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z
    const length = Math.hypot(dx, dy, dz)
    const bottom = Math.min(a.z, b.z), top = Math.max(a.z, b.z)
    const fog = air.fog * clamp((290 - bottom) / 180, 0, 1)
    let depth = length * fog * 0.0027
    if (depth >= 4 || depth > limit) return 0
    let transmittance = 1
    if (air.deck > 0.42 && (a.z - air.ceiling) * (b.z - air.ceiling) < 0) {
      const t = (air.ceiling - a.z) / dz
      const mass = deckNoise((a.x - air.x + t * dx) / 8, (a.y - air.y + t * dy) / 8)
      transmittance -= deckOpacity(mass, air.deck) * smooth(Math.min(t, 1 - t) * length / 50)
    }
    const horizontal = Math.max(0.001, dx * dx + dy * dy)
    for (const bank of active) {
      if (bottom > bank.top || (top < bank.low && !(air.showers && bank.storm))) continue
      const cx = wrap(bank.cx + air.x - a.x - dx * 0.5) + dx * 0.5
      const cy = wrap(bank.cy + air.y - a.y - dy * 0.5) + dy * 0.5
      const t = clamp((cx * dx + cy * dy) / horizontal, 0, 1)
      const range = bank.span
      if ((cx - t * dx) ** 2 + (cy - t * dy) ** 2 > range * range) continue
      if (air.showers && bank.storm && bottom < bank.base) {
        const dx0 = cx - t * dx, dy0 = cy - t * dy
        const half = Math.sqrt(Math.max(0, bank.shaft.r ** 2 - dx0 * dx0 - dy0 * dy0) / horizontal)
        let start = Math.max(0, t - half), end = Math.min(1, t + half)
        if (dz > 0) end = Math.min(end, (bank.base - a.z) / dz)
        if (dz < 0) start = Math.max(start, (bank.base - a.z) / dz)
        const edge = Math.max(0, 1 - (dx0 * dx0 + dy0 * dy0) / bank.shaft.r ** 2)
        depth += length * Math.max(0, end - start) * edge * bank.size * bank.storm * air.showers * 0.008
      }
      if (top < bank.low) continue
      if (length > 18 && bank.size >= 0.72 && (cx * cx + cy * cy < range * range || (cx - dx) ** 2 + (cy - dy) ** 2 < range * range)) {
        const atEnd = Math.max(mass(bank, -cx, -cy, a.z), mass(bank, dx - cx, dy - cy, b.z))
        if (atEnd * bank.size >= 0.72) return 0
      }
      const half = range / Math.sqrt(horizontal)
      const lo = Math.max(0, t - half), hi = Math.min(1, t + half)
      const n = Math.max(1, Math.ceil((hi - lo) * length / 11))
      const stride = (hi - lo) / n
      for (let j = 0; j < n; j++) {
        const step = lo + stride * (j + 0.5)
        const d = mass(bank, dx * step - cx, dy * step - cy, a.z + dz * step)
        if (d <= 0) continue
        const gap = count ? wake(a.x + dx * step, a.y + dy * step) : 0
        depth += length * stride * d * bank.size * (1 - gap) * 0.036
        if (depth > limit) return 0
      }
    }
    return transmittance * Math.exp(-depth)
  }
  function transmission(a, b) {
    return trace(a, b, 4)
  }
  function visible(a, b) {
    return trace(a, b, -Math.log(0.35)) >= 0.35
  }
  function loseTrack(missile, target, dt) {
    if (trace(missile, target, -Math.log(0.17)) < 0.17) missile.blind += dt
    else missile.blind = 0
    return missile.blind > 0.32
  }
  return {
    shower: rain.shower, rainAt: rain.rainAt, rain,
    loseTrack, align, arrange, clouds, sample, density, transmission, visible, pierce, step, clear, cuts, wake,
    get shapeRevision() { return shapeRevision },
    get revision() { return revision },
    get disturbed() { return count > 0 },
  }
}
