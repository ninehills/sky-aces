import { byType } from '../aircraft.js'
import { clamp, hash8, wrapAngle } from '../eject/math.js'

export const skills = {
  easy:   { interval: 0.63, pursuit: 0.32, track: 0.1, horizon: 0.3, spacing: 0, teamwork: 0, defensive: 0 },
  medium: { interval: 0.25, pursuit: 0.91, track: 0.87, horizon: 0.9, spacing: 0.7, teamwork: 1, defensive: 1 },
  hard:   { interval: 0.105, pursuit: 1, track: 1, horizon: 1.65, spacing: 1.35, teamwork: 2, defensive: 2 },
}

export function newPilot(slot, friendly) {
  return {
    level: '', mode: 'patrol', side: ((slot + Number(friendly)) & 1) ? -1 : 1,
    next: 0, decisions: 0, evades: 0, passes: 0, changes: 0,
    focus: null, acquired: 0, seen: 0, contacts: [], pool: [], guard: false,
    maneuver: '', until: 0, recover: 0, breakYaw: 0, breakAltitude: 0,
    threat: null, avoid: 0, climb: 0,
    searchUntil: 0, memory: { time: -Infinity, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0 },
  }
}

export function resetOrders(pilot) {
  pilot.mode = 'patrol'
  pilot.focus = null
  pilot.memory.time = -Infinity
  pilot.searchUntil = 0
  for (const c of pilot.contacts) c.source = null
  pilot.contacts.length = 0
  pilot.maneuver = ''
  pilot.threat = null
  pilot.avoid = pilot.climb = pilot.next = 0
}

function clearView(a, b, range, groundAt) {
  if (Math.min(a.z, b.z) > 256) return true
  const samples = Math.min(28, Math.ceil(range / 19))
  for (let i = 1; i < samples; i++) {
    const t = i / samples
    if (groundAt(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t) > a.z + (b.z - a.z) * t - 1) return false
  }
  return true
}

function threatTo(contact, other) {
  const from = contact.j
  const dx = other.x - from.x, dy = other.y - from.y
  const d = Math.hypot(dx, dy)
  if (d > 520 || Math.abs(other.z - from.z) > 65) return 0
  const bearing = (Math.sin(from.yaw) * dx - Math.cos(from.yaw) * dy) / Math.max(1, d)
  return Math.max(0, (bearing - 0.82) / 0.18) * (1 - d / 550)
}

function evaluate(f, contact, wing, anchor, skill, time) {
  const b = f.brain
  const tracked = b.focus === contact.source
  const relative = wrapAngle(contact.bearing - f.j.yaw)
  let other = 0
  for (const peer of wing) {
    if (peer === f || peer.state !== 0 || peer.type === 'bomber' || !peer.atk) continue
    if (peer.brain.focus === contact.source) other++
  }
  contact.covered = other >= 2 && f.type !== 'bomber'
  if (!skill.teamwork) return contact.range + (contact.covered ? 1300 : 0)
  const front = Math.cos(relative)
  const protect = anchor ? threatTo(contact, anchor) : 0
  const wounded = 1 - contact.source.hp / byType[contact.source.type].hp
  let value = contact.range - front * 145 + other * 155 - protect * 230 - wounded * 65
  if (f.type === 'interceptor') value -= front * 195
  if (tracked) value -= time - b.acquired < 2 ? 220 : 80
  if (skill.teamwork === 2) {
    let danger = 0
    for (const peer of wing) {
      if (peer !== f && peer.state === 0) danger = Math.max(danger, threatTo(contact, peer.j))
    }
    const tail = Math.cos(contact.bearing - contact.j.yaw)
    value -= danger * 280 + protect * 260 + wounded * 95 + tail * 100
    if (contact.committed) value += 410
    if (f.type === 'interceptor' && contact.source.type === 'bomber') value -= 115
  }
  return value + (contact.covered ? 1300 : 0)
}

function separation(f, peers, skill) {
  const b = f.brain
  b.avoid = b.climb = 0
  if (!skill.spacing) return
  const a = f.j
  let best = 0
  for (const peer of peers) {
    if (peer === f || peer.state !== 0) continue
    const j = peer.j
    const dx = j.x - a.x, dy = j.y - a.y
    if (dx * dx + dy * dy > 480 ** 2) continue
    const vx = j.vx - a.vx, vy = j.vy - a.vy
    const t = clamp(-(dx * vx + dy * vy) / Math.max(1, vx * vx + vy * vy), 0, skill.spacing)
    const x = dx + t * vx, y = dy + t * vy
    const z = j.z - a.z + t * (peer.vz - f.vz)
    const d = Math.hypot(x, y, z * 2)
    const radius = (f.type === 'bomber' || peer.type === 'bomber') ? 64 : 42
    const risk = 1 - d / radius
    if (risk <= best) continue
    best = risk
    b.avoid = (x * Math.cos(a.yaw) + y * Math.sin(a.yaw) > 0 ? -1 : 1) * risk
    b.climb = (Math.abs(z) < 2 ? (peer.slot > f.slot ? 1 : -1) : -Math.sign(z)) * risk
  }
}

export function scan(f, wing, targets, context, skill) {
  const { time, groundAt, player, guided, clouds } = context
  const b = f.brain
  const { j } = f
  b.decisions++
  b.next = time + skill.interval * (0.88 + 0.24 * hash8(b.decisions * 11 + f.slot * 257) / 255)
  b.seen = time
  b.contacts.length = 0
  b.threat = null
  let best = Infinity, topRisk = 0, selected = null
  for (const target of targets) {
    if (target.state !== 0 || target.j.away) continue
    const lead = target.j
    const dx = lead.x - j.x, dy = lead.y - j.y
    const range = Math.hypot(dx, dy, lead.z - j.z)
    if (range > 1620 || !clearView(j, lead, range, groundAt)) continue
    if (clouds.transmission(j, lead) < 0.35) continue
    const k = b.contacts.length
    const contact = b.pool[k] ??= { j: {}, state: 0 }
    contact.source = target
    contact.range = range
    contact.bearing = Math.atan2(dx, -dy)
    contact.committed = guided.some(m => m.on && !m.lost && (f.friendly ? targets[m.target] === target : (m.ally ?? player) === target))
    contact.j.x = contact.x = lead.x
    contact.j.y = contact.y = lead.y
    contact.j.z = contact.z = lead.z
    contact.j.yaw = lead.yaw
    contact.j.vx = lead.vx * skill.pursuit
    contact.j.vy = lead.vy * skill.pursuit
    contact.vz = target.vz * skill.pursuit
    contact.turn = skill.teamwork === 2 ? clamp(lead.yawRate, -1.2, 1.2) : 0
    const score = evaluate(f, contact, wing, f.friendly ? player.j : null, skill, time)
    if (score < best) {
      best = score
      selected = contact
    }
    const risk = threatTo(contact, j)
    if (risk > topRisk && Math.abs(wrapAngle(contact.bearing - j.yaw)) > 1.7) {
      topRisk = risk
      b.threat = contact
    }
    b.contacts.push(contact)
  }
  const chosen = selected?.source ?? null
  if (selected) {
    const { x, y, z, j, vz } = selected
    Object.assign(b.memory, { time, x, y, z, vx: j.vx, vy: j.vy, vz })
    b.searchUntil = 0
  } else if (b.focus?.state === 0 && targets.includes(b.focus)) {
    b.searchUntil = time + 1.5 + skill.defensive * 1.6
  }
  if (b.focus !== chosen) {
    b.focus = chosen
    b.changes++
    b.acquired = time
    f.burst = 0
  }
  for (let i = b.contacts.length; i < b.pool.length; i++) b.pool[i].source = null
  b.guard = !!selected?.covered
  separation(f, wing, skill)
  return selected
}

export function track(b, skill, time) {
  let selected
  const age = time - b.seen
  const follow = age * skill.track
  for (const c of b.contacts) {
    const j = c.j
    c.state = c.source.state
    if (c.state !== 0) continue
    const arc = c.turn * follow * follow * 0.5
    j.x = c.x + j.vx * follow - j.vy * arc
    j.y = c.y + j.vy * follow + j.vx * arc
    j.z = c.z + c.vz * follow
    if (b.focus === c.source) selected = c
  }
  return selected
}
