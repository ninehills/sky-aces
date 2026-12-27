import { pack } from '../palette.js'
import { blend } from './pixels.js'
import { SURFACE } from './terrain-materials.js'
import { createRadarPlot, radarUnits, visualContact } from './contacts.js'

const radius = 29
export const DIAMETER = radius * 2 + 1
const scopeRadius = radius - 4
const plot = createRadarPlot(scopeRadius)
const rim = pack(89, 180, 188)
const ink = pack(4, 16, 36)
const grid = pack(46, 116, 137)
const sealedColor = pack(220, 163, 79)
const sea = pack(10, 33, 58)
const coast = pack(19, 68, 91)
const land = pack(23, 76, 84)
const high = pack(34, 97, 98)
const built = pack(61, 104, 121)
const cover = pack(162, 205, 227)
const squall = pack(214, 155, 243)
const sweep = pack(89, 247, 213)
const friend = pack(99, 210, 255)
const foe = pack(255, 107, 95)
const alert = pack(255, 211, 80)
const light = pack(252, 255, 234)

function material(m) {
  if (m <= SURFACE.water) return sea
  if (m <= SURFACE.shingle || m === SURFACE.sandbar) return coast
  if (m >= SURFACE.glacier || m >= SURFACE.clay && m <= SURFACE.rim) return high
  if (m >= SURFACE.road && m <= SURFACE.cable) return built
  if (m >= SURFACE.stone && m <= SURFACE.ice) return high
  return land
}

const field = []
for (let y = -radius; y <= radius; y++) {
  for (let x = -radius; x <= radius; x++) {
    const length = Math.hypot(x, y)
    const d = Math.round(length)
    const unit = radarUnits(length, scopeRadius)
    if (d > radius) continue
    const edge = d === radius
    const tick = d >= radius - 2 && (!x || !y || Math.abs(x) === Math.abs(y))
    const ring = d === 14 || (x === 0 || y === 0) && d % 2 === 0
    const bearing = (Math.atan2(x, -y) + Math.PI * 2) % (Math.PI * 2)
    field.push({ i: (y + radius) * DIAMETER + x + radius, x: x * unit, y: y * unit, edge, tick, ring, bearing })
  }
}

export function drawRadar(pixels, { carrier, time, lead, world, air, clouds, foes, allies, inbound, lock, locked, selected }) {
  const sn = Math.sin(lead.yaw)
  const cs = Math.cos(lead.yaw)
  const angle = (time * 1.75) % (Math.PI * 2)
  pixels.fill(0)
  for (let n = 0; n < field.length; n++) {
    const cell = field[n]
    const { x, y } = cell
    const wx = lead.x + cs * x - sn * y
    const wy = lead.y + sn * x + cs * y
    let c = cell.ring ? grid : material(world.matMap[world.at(wx, wy)])
    const d = clouds.sample(wx, wy, lead.z, false)
    if (d > 0.25) {
      const dangerous = air.electric > 0.05 && clouds.sample(wx, wy, lead.z, true) > 0.48
      c = blend(c, dangerous ? squall : cover, d * (cell.ring ? 72 : 144))
    }
    let age = angle - cell.bearing
    if (age < 0) age += Math.PI * 2
    if (age < 0.82) c = blend(c, sweep, age < 0.055 ? 136 : (0.82 - age) * 76)
    pixels[cell.i] = cell.tick ? light : cell.edge ? rim : c
  }
  const center = radius * (DIAMETER + 1)
  plot.reset()
  function project(jet, size) {
    const dx = jet.x - lead.x
    const dy = jet.y - lead.y
    const p = plot.project(dx * cs + dy * sn, dy * cs - dx * sn, size)
    return center + p.x + p.y * DIAMETER
  }
  function blip(o, color, large) {
    for (let y = -2; y <= 2; y++) {
      const line = o + y * DIAMETER
      const half = large ? 2 - Math.abs(y) : 1
      for (let x = -half - 1; x <= half + 1; x++) {
        pixels[line + x] = Math.abs(x) <= half && (large || Math.abs(y) < 2) ? color : ink
      }
    }
  }
  for (const ally of allies) {
    if (ally.state !== 0) continue
    const o = project(ally.j, 1)
    blip(o, friend, false)
    pixels[o - DIAMETER * 2] = friend
    pixels[o + DIAMETER] = ink
  }
  let count = 0, nearest = Infinity
  for (let i = 0; i < foes.length; i++) {
    const enemy = foes[i]
    const sealed = enemy.type === 'node' && enemy.state === 3
    if (enemy.state !== 0 && !sealed) continue
    count++
    const j = enemy.j
    nearest = Math.min(nearest, Math.hypot(j.x - lead.x, j.y - lead.y, j.z - lead.z))
    const large = enemy.structure || enemy.type === 'bomber'
    const o = project(j, large ? 2 : 1)
    blip(o, sealed ? sealedColor : enemy.structure ? i === selected ? sweep : alert : foe, large)
    if (enemy.structure) pixels[o] = ink
    if (enemy.leader || enemy.rank) {
      const top = o - DIAMETER * 3
      pixels[top - 1] = pixels[top + 1] = pixels[top - DIAMETER] = alert
    }
    if (!visualContact(enemy)) pixels[o] = ink
    else if (enemy.atk && time % 0.6 < 0.3) pixels[o] = light
    if (i !== lock) continue
    for (const du of [-1, 1]) {
      for (const dv of [-DIAMETER, DIAMETER]) {
        const corner = o + (du + dv) * 3
        pixels[corner] = pixels[corner - du] = pixels[corner - dv] = locked ? light : alert
      }
    }
  }
  for (const missile of inbound) {
    if (!missile.on || missile.lost || air.obscured) continue
    const o = project(missile, 0)
    pixels[o] = light
    for (let i = 1; i < 5; i++) {
      const x = Math.round(i * (missile.fx * cs + missile.fy * sn))
      const y = Math.round(i * (missile.fy * cs - missile.fx * sn))
      pixels[o - x - y * DIAMETER] = alert
    }
  }
  for (let y = -2; y <= 2; y++) pixels[center + y * DIAMETER] = light
  for (const s of [-1, 1]) {
    pixels[center + s] = light
    pixels[center + DIAMETER + 2 * s] = light
    pixels[center + 2 * DIAMETER + s] = alert
  }
  pixels[center] = alert
  const radar = { yaw: lead.yaw, count, nearest: count ? Math.round(nearest) : null }
  if (carrier?.kind === 'zhulong') radar.beasts = carrier.live
  else if (carrier) {
    radar.sector = carrier.exposed
    radar.drones = carrier.active
  }
  return radar
}
