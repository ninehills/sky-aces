import { baseline, trainPilot } from './perks.js'
import { byType, newTurrets } from './aircraft.js'
import { createCondition, condition } from './eject/condition.js'
import { recoverStamina, resetStamina } from './eject/roll.js'
import { makeJet, ROLL_T } from './eject/kinematics.js'
import { newPilot, resetOrders, scan, track } from './ai/awareness.js'
import { skills } from './ai/profiles.js'
import { decide, steer } from './ai/maneuvers.js'
import { engage } from './ai/fire-control.js'
import { patrol } from './ai/patrol.js'

export function equipPilot(f, serial) {
  f.j.condition = createCondition()
  resetStamina(f.j)
  f.serial = serial
  f.victories = 0
  f.rank = 0
  f.leader = false
  f.mods = baseline
  f.tiers = {}
  f.promoted = -Infinity
  f.brain = newPilot(f.slot, !!f.friendly)
  f.hitAt = -Infinity
  f.regroup = false
  f.atk = false
  f.burst = 0
  f.cool = 1
  f.due = 0
  f.pass = 0
  f.turrets = f.type === 'bomber' ? newTurrets() : []
  f.visual = 1
  f.state = 0
  f.hpMax = byType[f.type].hp
  f.hp = f.hpMax
  f.missiles = byType[f.type].missiles
  f.airborne = 0
  f.incomingAt = -Infinity
  f.nextLaunch = 0
  f.j.stunt = -1
  f.fired = 0
  f.launched = 0
  f.t = 0
  f.vz = 0
}

export function reinforce(allies, type, me, groundAt, rank) {
  const slot = { fighter: 0, interceptor: 1, bomber: 2 }[type]
  const side = [-62, 62, 0][slot]
  const ahead = [55, 80, 118][slot]
  const x = me.x + Math.cos(me.yaw) * side + Math.sin(me.yaw) * ahead
  const y = me.y + Math.sin(me.yaw) * side - Math.cos(me.yaw) * ahead
  const j = makeJet(x, y, Math.max(groundAt(x, y) + 40, me.z + 8 + slot * 6), me.yaw, me.rollProfile)
  const ally = { type, j, slot, wob: 2.1 + slot * 2.4, friendly: true }
  equipPilot(ally, 0)
  trainPilot(ally, rank)
  const index = allies.findIndex((unit) => unit.type === type)
  if (index >= 0) allies[index] = ally
  else allies.push(ally)
}

function missileWarning(f, index, context) {
  const { incoming, locked } = context
  const j = f.j
  let time = Infinity, bearing = 0
  for (const m of incoming) {
    if (!m.on || m.lost || (f.friendly ? m.ally !== f : m.target !== index)) continue
    const dx = m.x - j.x, dy = m.y - j.y
    const distance = Math.hypot(dx, dy, m.z - j.z)
    const closing = m.s + (dx * j.vx + dy * j.vy) / Math.max(distance, 1)
    const eta = distance / Math.max(50, closing)
    if (eta >= time) continue
    time = eta
    bearing = Math.atan2(dx, -dy)
  }
  return { time, bearing, locked: index === locked }
}

export function flyCombatJet(f, index, wing, targets, context) {
  const { time, dt, level, player, drill, canEngage } = context
  recoverStamina(f.j, dt)
  if (f.j.stunt >= 0) {
    f.j.stunt += dt / ROLL_T
    if (f.j.stunt >= 1) f.j.stunt = -1
  }
  condition(f.j.condition, f.hp, f.hpMax, f.slot % 2 ? 1 : -1)
  const b = f.brain
  if (level !== b.level) {
    resetOrders(b)
    b.level = level
  }
  if (!canEngage || drill) {
    if (b.mode !== 'patrol' || b.focus) resetOrders(b)
    const hunted = index === context.locked || context.incoming.some(m => m.on && m.target === index)
    const launch = patrol(f, player, context, hunted)
    return canEngage && player.state === 0 && launch ? player : null
  }
  f.airborne += dt
  const skill = context.skill ?? skills[level]
  if (b.focus && b.next > time && time - b.seen > 0.085 && time >= (b.sightDue ?? 0)) {
    b.sightDue = time + 0.08
    if (!context.clouds.visible(f.j, b.focus.j)) b.next = time
  }
  if (time >= b.next || (b.focus && (b.focus.state !== 0 || !targets.includes(b.focus)))) {
    const selected = scan(f, wing, targets, context, skill)
    decide(f, selected, context, skill, missileWarning(f, index, context))
  }
  const target = track(b, skill, time)
  const aim = steer(f, target, context, skill)
  return engage(f, target, aim, wing, context, skill)
}

export function flyAllies(allies, foes, context, launch) {
  for (const [index, ally] of allies.entries()) {
    const target = flyCombatJet(ally, index, allies, foes, context)
    if (target) launch(ally, foes.indexOf(target))
  }
}

export function pilotStatus({ brain: b }) {
  return {
    level: b.level, mode: b.mode, target: b.focus?.slot ?? null,
    decisions: b.decisions, evades: b.evades, passes: b.passes, changes: b.changes,
  }
}
