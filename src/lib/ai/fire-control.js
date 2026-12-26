import { byType } from '../aircraft.js'
import { axes } from '../eject/kinematics.js'
import { hash8 } from '../eject/math.js'
import { SHOT_LIFE, stepTurrets, fireFixed, fireForward } from '../gunnery.js'

function inLine(peer, j, axis, length, scale) {
  const dx = peer.j.x - j.x, dy = peer.j.y - j.y, dz = peer.j.z - j.z
  const along = dx * axis.fx + dy * axis.fy + dz * axis.fz
  if (along < 0 || along > length) return false
  const radius = byType[peer.type].reach * scale * 0.55
  return dx * dx + dy * dy + dz * dz - along * along < radius * radius
}

function clearShot(f, wing, context, axis, aim) {
  const { sc, player } = context
  if (f.friendly && player.state === 0 && inLine(player, f.j, axis, aim.distance, sc)) return false
  for (const peer of wing) {
    if (peer !== f && peer.state === 0 && inLine(peer, f.j, axis, aim.distance, sc)) return false
  }
  return true
}

function shoot(f, axis, context, pattern) {
  const { dt, sc, fire, time } = context
  if (f.burst <= 0) {
    if (f.cool > 0) return
    f.burst = pattern.burst
    f.due = 0
    f.cool = f.burst + pattern.rest * f.mods.rest * (0.85 + hash8(f.slot * 17 + ((time * 10) | 0)) / 850)
  }
  f.burst -= dt
  f.due -= dt
  const { j } = f
  const round = (x, y, z, fx, fy, fz) => fire(x, y, z, fx, fy, fz, f.serial, f.mods.spread)
  while (f.due <= 0) {
    f.due += 1 / (byType[f.type].gunRate * pattern.fraction * f.mods.rate)
    if (f.type === 'bomber') {
      fireForward(j, f.turrets, axis, sc, axis, 230, round)
    } else {
      fireFixed(j, byType[f.type].gun, axis, sc, axis, 230, time, round)
      f.fired++
    }
  }
}

function seekMissile(f, contact, axis, aim, context, profile) {
  const { brain: b } = f
  const { time, dt, guided, targets } = context
  const target = contact.source
  const angle = (axis.fx * aim.dx + axis.fy * aim.dy + axis.fz * aim.dz) / Math.max(aim.distance, 1)
  if (aim.distance < profile.near || aim.distance > profile.far || angle < Math.cos(profile.cone)) {
    b.lock = 0
    return false
  }
  b.lock += dt
  if (b.lock < context.lockTimes[f.type] * f.mods.lock + profile.settle || f.airborne < profile.ready || time < f.nextLaunch) return false
  if (time - target.incomingAt < profile.gap) return false
  let assigned = 0
  for (const m of guided) {
    if (!m.on || m.lost) continue
    if (f.friendly) {
      if (targets[m.target] === target) return false
    } else if ((m.ally ?? context.player) === target && ++assigned >= profile.concurrent) return false
  }
  return true
}

export function engage(f, contact, aim, wing, context, skill) {
  const { dt, sc, fire, time } = context
  const { brain: b, j } = f
  if (f.airborne < skill.opening) return null
  const axis = axes(j)
  const defending = f.type === 'bomber' && stepTurrets(f, axis, b.contacts, sc, dt, fire, skill.turret)
  f.cool = Math.max(0, f.cool - dt)
  const attacking = !!aim && b.mode !== 'evade' && b.mode !== 'extend' && j.stunt < 0
  f.atk = attacking || defending
  if (!attacking || time - b.acquired < skill.interval * 0.78) {
    b.lock = f.burst = 0
    return null
  }
  const launch = f.missiles > 0 && seekMissile(f, contact, axis, aim, context, skill.missile)
  const alignment = (axis.fx * aim.ax + axis.fy * aim.ay + axis.fz * aim.az) / Math.max(1, aim.length)
  const cone = skill.gun.cone + (f.burst > 0 ? 0.025 : 0)
  const viable = aim.flight <= SHOT_LIFE && aim.distance > 36 && alignment > Math.cos(cone)
  if ((!viable && !launch) || !clearShot(f, wing, context, axis, aim)) {
    f.burst = 0
    return null
  }
  if (viable) shoot(f, axis, context, skill.gun)
  else f.burst = 0
  if (!launch) return null
  b.lock = 0
  f.missiles--
  f.launched++
  f.nextLaunch = time + skill.missile.cooldown * f.mods.rest
  contact.source.incomingAt = time
  return contact.source
}
