import { MISSILE_RANGE } from '../gunnery.js'
import { clamp, hash8, wrapAngle } from '../eject/math.js'

export function newPilot(slot, friendly) {
  return {
    level: '', mode: 'patrol', side: ((slot + Number(friendly)) & 1) ? -1 : 1,
    next: 0, decisions: 0, evades: 0, passes: 0, changes: 0,
    focus: null, acquired: 0, seen: 0, contacts: [], pool: [], guard: false, lock: 0, rollReady: 0,
    maneuver: '', until: 0, recover: 0, breakYaw: 0, breakAltitude: 0,
    threat: null, avoid: 0, climb: 0,
    searchUntil: 0, memory: { time: -Infinity, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0 },
  }
}

export function resetOrders(pilot) {
  pilot.mode = 'patrol'
  pilot.focus = null
  pilot.lock = 0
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

export function threatTo(contact, other) {
  const from = contact.j
  const dx = other.x - from.x, dy = other.y - from.y
  const d = Math.hypot(dx, dy)
  if (d > 520 || Math.abs(other.z - from.z) > 65) return 0
  const bearing = (Math.sin(from.yaw) * dx - Math.cos(from.yaw) * dy) / Math.max(1, d)
  return Math.max(0, (bearing - 0.82) / 0.18) * (1 - d / 550)
}

export function assignWing(wing, targets) {
  for (const target of targets) target.pursuers = 0
  for (const f of wing) {
    const target = f.brain.focus
    if (!f.state && f.type !== 'bomber' && target && target.pursuers >= 0) target.pursuers++
  }
}

function evaluate(f, contact, player, skill, time) {
  const b = f.brain
  const target = contact.source
  const tracked = b.focus === target
  const others = Math.max(0, target.pursuers - Number(tracked && f.type !== 'bomber'))
  contact.covered = others >= skill.formation && f.type !== 'bomber'
  const front = Math.cos(contact.bearing - f.j.yaw)
  const tail = Math.cos(contact.bearing - contact.j.yaw)
  const wounded = 1 - target.hp / target.hpMax
  let value = contact.range - front * (f.type === 'interceptor' ? 245 : 148)
  value -= tail * 48 + wounded * (66 + skill.defensive * 55)
  if (tracked) value -= time - b.acquired < 1.5 ? 235 : 104
  if (f.friendly) {
    const protect = threatTo(contact, player.j)
    value += others * 250 + (contact.committed ? 480 : 0)
    value -= protect * (335 + skill.priority)
    if (target.brain.focus === player) value -= 75 + skill.defensive * 55
  } else {
    if (target === player) value -= skill.priority
    value += Math.min(others, 6) * (108 - 28 * skill.defensive)
    if (contact.covered) value += 190
  }
  if (contact.range < 305 && front > 0.89) value -= 160
  return value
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
    if (range > MISSILE_RANGE + 1150 || !clearView(j, lead, range, groundAt)) continue
    if (!clouds.visible(j, lead)) continue
    const k = b.contacts.length
    const contact = b.pool[k] ??= { j: {}, state: 0 }
    contact.source = target
    contact.serial = target.serial
    contact.range = range
    contact.bearing = Math.atan2(dx, -dy)
    contact.committed = f.friendly && guided.some(m => m.on && targets[m.target] === target)
    contact.j.x = contact.x = lead.x
    contact.j.y = contact.y = lead.y
    contact.j.z = contact.z = lead.z
    contact.j.yaw = lead.yaw
    contact.vx = lead.vx
    contact.vy = lead.vy
    contact.vz = target.vz
    contact.turn = clamp(lead.yawRate, -2, 2) * skill.turnLead
    const score = evaluate(f, contact, player, skill, time)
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
    const { x, y, z, vx, vy, vz } = selected
    Object.assign(b.memory, { time, x, y, z, vx, vy, vz })
    b.searchUntil = 0
  } else if (b.focus?.state === 0 && targets.includes(b.focus)) {
    b.searchUntil = time + 1.5 + skill.defensive * 1.6
  }
  if (b.focus !== chosen) {
    if (f.type !== 'bomber') {
      if (b.focus) b.focus.pursuers = Math.max(0, b.focus.pursuers - 1)
      if (chosen) chosen.pursuers++
    }
    b.focus = chosen
    b.lock = 0
    b.changes++
    b.acquired = time
    f.burst = 0
  }
  for (let i = b.contacts.length; i < b.pool.length; i++) b.pool[i].source = null
  b.guard = !!selected?.covered && f.slot % 3 !== 0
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
    const angle = c.turn * follow
    const arc = angle * follow * 0.5
    j.x = c.x + c.vx * follow - c.vy * arc
    j.y = c.y + c.vy * follow + c.vx * arc
    const cos = Math.cos(angle), sin = Math.sin(angle)
    j.vx = c.vx * cos - c.vy * sin
    j.vy = c.vy * cos + c.vx * sin
    j.z = c.z + c.vz * follow
    if (b.focus === c.source) selected = c
  }
  return selected
}
