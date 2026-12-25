import { byType } from '../aircraft.js'
import { axes } from '../eject/kinematics.js'
import { hash8, wrapAngle } from '../eject/math.js'
import { SHOT_LIFE, stepTurrets } from '../gunnery.js'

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

function shoot(f, axis, context) {
  const { dt, sc, fire, time } = context
  if (f.burst <= 0) {
    if (f.cool > 0) return
    f.burst = 0.6
    f.due = 0
    f.cool = f.burst + 0.9 + hash8(f.slot * 17 + ((time * 10) | 0)) / 255 * 0.9
  }
  f.burst -= dt
  f.due -= dt
  const { j } = f
  const offset = (f.type === 'interceptor' ? 25 : 14) * sc
  while (f.due <= 0) {
    f.due += 2 / byType[f.type].gunRate
    fire(j.x + axis.fx * offset, j.y + axis.fy * offset, j.z + axis.fz * offset, axis.fx, axis.fy, axis.fz, f.serial)
    f.fired++
  }
}

export function engage(f, contact, aim, wing, context, skill) {
  const { dt, sc, fire, time } = context
  const { brain: b, j } = f
  if (f.type === 'bomber') {
    f.atk = stepTurrets(f, axes(j), b.contacts, sc, dt, fire)
    return null
  }
  f.cool = Math.max(0, f.cool - dt)
  f.atk = !!aim && !b.guard && b.mode !== 'evade' && b.mode !== 'extend'
  if (!f.atk || time - b.acquired < skill.interval * 0.8) {
    f.burst = 0
    return null
  }
  const axis = axes(j)
  const length = Math.hypot(aim.ax, aim.ay, aim.az)
  const alignment = (axis.fx * aim.ax + axis.fy * aim.ay + axis.fz * aim.az) / Math.max(1, length)
  const viable = aim.flight <= SHOT_LIFE && aim.distance > 45 && alignment > Math.cos(f.burst > 0 ? 0.15 : 0.105)
  const clear = !skill.teamwork || clearShot(f, wing, context, axis, aim)
  if (viable && clear) shoot(f, axis, context)
  else f.burst = 0
  if (f.missiles <= 0 || !clear || aim.distance <= 250 || aim.distance >= 640) return null
  if (Math.abs(wrapAngle(aim.yaw - j.yaw)) >= (skill.teamwork ? 0.3 : 0.145)) return null
  if (!skill.teamwork && Math.cos(contact.j.yaw - j.yaw) < 0.75) return null
  if (skill.teamwork && contact.committed) return null
  if (skill.teamwork === 2 && aim.flight < 0.74 && alignment > 0.998) return null
  return contact.source
}
