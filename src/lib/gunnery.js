import { BARREL_LENGTH } from './aircraft.js'

export const LOCK_TIME = 0.8
export const PARRY = 0.6
export const CANNON_SPEED = 620
export const ENEMY_SHOT_SPEED = 380
export const SHOT_LIFE = 0.95

const clamp = (value, low, high) => Math.min(high, Math.max(low, value))
const angle = (value) => Math.atan2(Math.sin(value), Math.cos(value))

export function interceptTime(dx, dy, dz, vx, vy, vz, speed) {
  const a = vx * vx + vy * vy + vz * vz - speed * speed
  const b = dx * vx + dy * vy + dz * vz
  const c = dx * dx + dy * dy + dz * dz
  const discriminant = b * b - a * c
  if (discriminant < 0) return Infinity
  const closing = Math.sqrt(discriminant) - b
  return closing > 0 ? c / closing : Infinity
}

export function playerCannonSight(origin, player, climb, foes, lock, range, assistDegrees) {
  const threshold = Math.cos(assistDegrees * Math.PI / 180)
  let target = -1
  let time = range / CANNON_SPEED
  let score = 0.72
  let impact = null
  let aim = null
  for (let i = 0; i < foes.length; i++) {
    const { j, vz, state } = foes[i]
    if (state !== 0 || foes[i].visual < 0.35) continue
    const dx = j.x - origin.x,
      dy = j.y - origin.y,
      dz = j.z - origin.z
    const vertical = vz - climb
    let vx = j.vx - player.vx,
      vy = j.vy - player.vy
    let t = interceptTime(dx, dy, dz, vx, vy, vertical, CANNON_SPEED)
    for (let k = 0; k < 5 && Math.abs(j.yawRate) > 0.001; k++) {
      const half = j.yawRate * Math.min(t, SHOT_LIFE) * 0.5
      const sine = Math.sin(half)
      const cosine = Math.cos(half)
      const factor = half ? sine / half : 1
      vx = (j.vx * cosine - j.vy * sine) * factor - player.vx
      vy = (j.vx * sine + j.vy * cosine) * factor - player.vy
      const next = interceptTime(dx, dy, dz, vx, vy, vertical, CANNON_SPEED)
      const difference = Math.abs(t - next)
      t = next
      if (difference < 1e-5) break
    }
    if (t < 0.015 || t > SHOT_LIFE) continue
    const travel = CANNON_SPEED * t
    const fx = (dx + vx * t) / travel
    const fy = (dy + vy * t) / travel
    const fz = (dz + vertical * t) / travel
    const alignment = fx * origin.fx + fy * origin.fy + fz * origin.fz
    const assisted = assistDegrees > 0 && alignment >= threshold
    // A distant missile lock must not hide a closer cannon solution.
    if (aim && !assisted) continue
    const priority = assisted ? alignment : alignment + (i === lock ? 0.035 : 0) - t * 0.02
    if (assisted === !!aim && priority <= score) continue
    aim = assisted ? { fx, fy, fz } : null
    target = i
    score = priority
    time = t
    impact = { x: j.x + (vx + player.vx) * t, y: j.y + (vy + player.vy) * t, z: j.z + vz * t }
  }
  const bore = {
    x: origin.x + (origin.fx * CANNON_SPEED + player.vx) * time,
    y: origin.y + (origin.fy * CANNON_SPEED + player.vy) * time,
    z: origin.z + (origin.fz * CANNON_SPEED + climb) * time,
  }
  return { target, time, bore, impact, aim }
}

export function pointNoseGun(turret, ax, direction) {
  if (!direction) {
    turret.yaw = 0
    turret.pitch = 0
    return
  }
  const { fx, fy, fz } = direction
  const across = fx * ax.rx + fy * ax.ry + fz * ax.rz
  const forward = fx * ax.fx + fy * ax.fy + fz * ax.fz
  const up = fx * ax.ux + fy * ax.uy + fz * ax.uz
  turret.yaw = Math.atan2(across, forward)
  turret.pitch = Math.atan2(up, Math.hypot(across, forward))
}

function solutionFor(mount, ax, origin, { j: lead, vz: climb }) {
  const dx = lead.x - origin.x,
    dy = lead.y - origin.y,
    dz = lead.z - origin.z
  const t = interceptTime(dx, dy, dz, lead.vx, lead.vy, climb, ENEMY_SHOT_SPEED)
  const travel = Math.min(t, SHOT_LIFE)
  const x = dx + lead.vx * travel,
    y = dy + lead.vy * travel,
    z = dz + climb * travel
  const across = x * ax.rx + y * ax.ry + z * ax.rz
  const forward = x * ax.fx + y * ax.fy + z * ax.fz
  const up = x * ax.ux + y * ax.uy + z * ax.uz
  const bearing = Math.atan2(across, forward)
  const relative = angle(bearing - mount.bearing)
  const pitch = Math.atan2(up, Math.hypot(across, forward))
  const reachable = t <= SHOT_LIFE && t > 0.09 && Math.abs(relative) <= mount.arc &&
    pitch >= mount.low && pitch <= mount.high
  return { bearing, relative, pitch, reachable, time: t }
}

function aimTurret(turret, ax, origin, targets, dt) {
  const { mount } = turret
  let best
  for (const target of targets) {
    if (target.state !== 0 || target.visual < 0.35) continue
    const next = solutionFor(mount, ax, origin, target)
    if (!best || (next.reachable && !best.reachable) ||
        (next.reachable === best.reachable && next.time < best.time)) best = next
  }
  if (!best) return false
  const { bearing, relative, pitch, reachable } = best
  const yawGoal = mount.bearing + clamp(relative, -mount.arc, mount.arc)
  const turn = mount.arc === Math.PI ? angle(yawGoal - turret.yaw) : yawGoal - turret.yaw
  turret.yaw += clamp(turn, -2.45 * dt, 2.45 * dt)
  turret.pitch += clamp(clamp(pitch, mount.low, mount.high) - turret.pitch, -1.9 * dt, 1.9 * dt)
  return reachable && Math.abs(angle(bearing - turret.yaw)) < 0.05 && Math.abs(pitch - turret.pitch) < 0.05
}

export function stepTurrets({ j, turrets, wob, serial }, ax, targets, scale, dt, fire) {
  let active = false
  for (const turret of turrets) {
    const { x, y, z } = turret.mount
    turret.flash = Math.max(0, turret.flash - dt)
    if (turret.manual) continue
    turret.cooldown = Math.max(0, turret.cooldown - dt)
    const origin = {
      x: j.x + (x * ax.rx + y * ax.fx + z * ax.ux) * scale,
      y: j.y + (x * ax.ry + y * ax.fy + z * ax.uy) * scale,
      z: j.z + (x * ax.rz + y * ax.fz + z * ax.uz) * scale,
    }
    if (!aimTurret(turret, ax, origin, targets, dt)) {
      turret.burst = 0
      continue
    }
    active = true
    if (turret.cooldown > 0) continue
    const r = Math.sin(turret.yaw) * Math.cos(turret.pitch)
    const f = Math.cos(turret.yaw) * Math.cos(turret.pitch)
    const u = Math.sin(turret.pitch)
    const vx = ax.rx * r + ax.fx * f + ax.ux * u
    const vy = ax.ry * r + ax.fy * f + ax.uy * u
    const vz = ax.rz * r + ax.fz * f + ax.uz * u
    const length = BARREL_LENGTH * scale
    fire(origin.x + vx * length, origin.y + vy * length, origin.z + vz * length, vx, vy, vz, serial)
    turret.fired++
    turret.flash = 0.075
    turret.burst = (turret.burst + 1) % 3
    turret.cooldown = turret.burst ? 0.18 : 2.4 + (1 + Math.sin(wob + turret.fired + x)) * 0.7
  }
  return active
}

function intersects(x, y, z, dx, dy, dz, width, length, height) {
  const wx = x / width,
    wy = y / length,
    wz = z / height
  const vx = dx / width,
    vy = dy / length,
    vz = dz / height
  const t = clamp(-(wx * vx + wy * vy + wz * vz) / (vx * vx + vy * vy + vz * vz || 1), 0, 1)
  return (wx + vx * t) ** 2 + (wy + vy * t) ** 2 + (wz + vz * t) ** 2 <= 1
}

export function roundHits(shots, o, jet, climb, dt, scale, type, axes) {
  const x = shots[o] - jet.x,
    y = shots[o + 1] - jet.y,
    z = shots[o + 2] - jet.z
  const dx = (jet.vx - shots[o + 3]) * dt,
    dy = (jet.vy - shots[o + 4]) * dt,
    dz = (climb - shots[o + 5]) * dt
  const bound = (type === 'bomber' ? 50 : type === 'interceptor' ? 32 : 10) * scale + 2
  if (Math.abs(x) > bound + Math.abs(dx) || Math.abs(y) > bound + Math.abs(dy) || Math.abs(z) > bound + Math.abs(dz))
    return false
  if (type === 'fighter' || type === 'player') {
    const r = (type === 'player' ? 7 : 9) * scale + 2
    return intersects(x, y, z, dx, dy, dz, r, r, r * 0.8)
  }
  const ax = axes(jet)
  const a = x * ax.rx + y * ax.ry + z * ax.rz,
    da = dx * ax.rx + dy * ax.ry + dz * ax.rz
  const b = x * ax.fx + y * ax.fy + z * ax.fz,
    db = dx * ax.fx + dy * ax.fy + dz * ax.fz
  const h = x * ax.ux + y * ax.uy + z * ax.uz,
    dh = dx * ax.ux + dy * ax.uy + dz * ax.uz
  if (type === 'bomber') {
    return (
      intersects(a, b, h, da, db, dh, 7 * scale + 2, 33 * scale + 2, 7 * scale + 2) ||
      intersects(a, b - scale, h, da, db, dh, 49 * scale + 2, 11 * scale + 2, 3 * scale + 2)
    )
  }
  return (
    intersects(a, b, h, da, db, dh, 9 * scale + 2, 30 * scale + 2, 6 * scale + 2) ||
    intersects(a, b + 6 * scale, h, da, db, dh, 21 * scale + 2, 11 * scale + 2, 3 * scale + 2)
  )
}
