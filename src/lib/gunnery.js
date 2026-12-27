import { SPAN, SHIELD_RADIUS, withinHull } from './carrier/layout.js'
import { BARREL_LENGTH } from './aircraft.js'

export const MISSILE_RANGE = 1800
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

export function playerCannonSight(origin, player, climb, foes, lock, range, assistDegrees, selected) {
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
    const designation = i === selected ? 0.038 : foes[i].structure ? 0.002 : 0
    const priority = (assisted ? alignment : alignment + (i === lock ? 0.035 : 0) - t * 0.02) + designation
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

export function fireFixed(j, gun, axis, scale, direction, convergence, time, fire) {
  const side = gun.x * j.gunSide * scale
  const along = gun.y * scale
  const up = gun.z * scale
  if (side < 0) j.flashL = time
  else j.flashR = time
  j.gunSide *= -1
  const vx = direction.fx * convergence - axis.rx * side
  const vy = direction.fy * convergence - axis.ry * side
  const vz = direction.fz * convergence - axis.rz * side
  const norm = 1 / Math.hypot(vx, vy, vz)
  fire(
    j.x + axis.rx * side + axis.fx * along + axis.ux * up,
    j.y + axis.ry * side + axis.fy * along + axis.uy * up,
    j.z + axis.rz * side + axis.fz * along + axis.uz * up,
    vx * norm, vy * norm, vz * norm,
  )
}

export function fireForward(j, turrets, axis, scale, direction, convergence, fire) {
  const length = BARREL_LENGTH * scale
  for (const turret of turrets) {
    const { x, y, z, forward } = turret.mount
    if (!forward) continue
    const side = x * scale, height = z * scale
    const vx = direction.fx * convergence - axis.rx * side - axis.ux * height
    const vy = direction.fy * convergence - axis.ry * side - axis.uy * height
    const vz = direction.fz * convergence - axis.rz * side - axis.uz * height
    const norm = 1 / Math.hypot(vx, vy, vz)
    const fx = vx * norm, fy = vy * norm, fz = vz * norm
    const along = fx * axis.fx + fy * axis.fy + fz * axis.fz
    const right = fx * axis.rx + fy * axis.ry + fz * axis.rz
    const up = fx * axis.ux + fy * axis.uy + fz * axis.uz
    turret.yaw = Math.atan2(right, along)
    turret.pitch = Math.asin(clamp(up, -1, 1))
    turret.flash = 0.075
    turret.fired++
    fire(
      j.x + axis.rx * side + axis.fx * y * scale + axis.ux * height + fx * length,
      j.y + axis.ry * side + axis.fy * y * scale + axis.uy * height + fy * length,
      j.z + axis.rz * side + axis.fz * y * scale + axis.uz * height + fz * length,
      fx, fy, fz,
    )
  }
}

export function cannonIntercept(dx, dy, dz, contact, muzzle) {
  const { j, vz, turn } = contact
  const speed = ENEMY_SHOT_SPEED
  let t = Math.min(SHOT_LIFE, interceptTime(dx, dy, dz, j.vx, j.vy, vz, speed))
  let x, y, z, vx, vy, flight
  for (let i = 0; i < 4; i++) {
    const angle = (turn || 0) * t
    const sin = Math.sin(angle), cos = Math.cos(angle)
    const along = Math.abs(angle) < 0.0001 ? t : sin / turn
    const across = Math.abs(angle) < 0.0001 ? angle * t * 0.5 : (1 - cos) / turn
    x = dx + j.vx * along - j.vy * across
    y = dy + j.vy * along + j.vx * across
    z = dz + vz * t
    vx = j.vx * cos - j.vy * sin
    vy = j.vy * cos + j.vx * sin
    const length = Math.hypot(x, y, z) || 1
    const radial = (x * vx + y * vy + z * vz) / length
    flight = t + (length - muzzle - speed * t) / Math.max(20, speed - radial)
    if (Math.abs(flight - t) < 0.0001 || (t === SHOT_LIFE && flight > t)) break
    t = clamp(flight, 0, SHOT_LIFE)
  }
  return { x, y, z, vx, vy, flight }
}

function solutionFor(mount, ax, origin, target, length) {
  const lead = target.j
  const dx = lead.x - origin.x, dy = lead.y - origin.y, dz = lead.z - origin.z
  const { x, y, z, flight: t } = cannonIntercept(dx, dy, dz, target, length)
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

function aimTurret(turret, ax, origin, targets, dt, length, focus) {
  const { mount } = turret
  let best
  for (const target of targets) {
    if (target.state !== 0 || target.visual < 0.35) continue
    if (target.range > 760) continue
    const next = solutionFor(mount, ax, origin, target, length)
    if (focus && focus === target.source) next.time -= 0.31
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

export const defensiveFire = { burst: 4, rest: 1.85 }

export function stepTurrets({ j, turrets, wob, serial, brain, mods }, ax, targets, scale, dt, fire, pattern) {
  const length = BARREL_LENGTH * scale
  let active = false
  for (const turret of turrets) {
    const { x, y, z } = turret.mount
    turret.flash = Math.max(0, turret.flash - dt)
    if (turret.mount.forward) {
      if (!turret.flash) turret.yaw = turret.pitch = 0
      continue
    }
    turret.cooldown = Math.max(0, turret.cooldown - dt)
    const origin = {
      x: j.x + (x * ax.rx + y * ax.fx + z * ax.ux) * scale,
      y: j.y + (x * ax.ry + y * ax.fy + z * ax.uy) * scale,
      z: j.z + (x * ax.rz + y * ax.fz + z * ax.uz) * scale,
    }
    if (!aimTurret(turret, ax, origin, targets, dt * mods.tracking, length, brain?.focus)) {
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
    fire(origin.x + vx * length, origin.y + vy * length, origin.z + vz * length, vx, vy, vz, serial, mods.spread)
    turret.fired++
    turret.flash = 0.075
    turret.burst = (turret.burst + 1) % (pattern.burst + mods.payload)
    turret.cooldown = turret.burst ? 0.18 : pattern.rest * mods.rest * (1 + Math.sin(wob + turret.fired + x) * 0.22)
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

export function shotBounds(type, scale) {
  if (type === 'carrier') return SPAN / 2 + 10
  if (type === 'zhulong') return 70
  if (type === 'beast') return 23
  if (type === 'emitter') return 16
  if (type === 'node') return SHIELD_RADIUS
  if (type === 'drone') return 8
  return (type === 'bomber' ? 50 : type === 'interceptor' ? 32 : 10) * scale + 2
}

export function roundHits(shots, o, jet, climb, dt, scale, type, axes) {
  const x = shots[o] - jet.x,
    y = shots[o + 1] - jet.y,
    z = shots[o + 2] - jet.z
  const dx = (jet.vx - shots[o + 3]) * dt,
    dy = (jet.vy - shots[o + 4]) * dt,
    dz = (climb - shots[o + 5]) * dt
  const bound = shotBounds(type, scale)
  if (Math.abs(x) > bound + Math.abs(dx) || Math.abs(y) > bound + Math.abs(dy) || Math.abs(z) > bound + Math.abs(dz))
    return false
  if (type === 'zhulong') {
    if (intersects(x, y, z, dx, dy, dz, 42, 42, 62)) return true
    return intersects(x - Math.sin(jet.yaw)*40, y + Math.cos(jet.yaw)*40, z - 45, dx, dy, dz, 27, 27, 24)
  }
  if (type === 'beast') return intersects(x, y, z, dx, dy, dz, 23, 23, 17)
  if (type === 'emitter') return intersects(x, y, z, dx, dy, dz, 16, 16, 15)
  if (type === 'node') return intersects(x, y, z, dx, dy, dz, SHIELD_RADIUS, SHIELD_RADIUS, 19)
  if (type === 'drone') return intersects(x, y, z, dx, dy, dz, 8, 8, 5)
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
  if (type === 'carrier') {
    return withinHull(a, b, h, 1.5) || withinHull(a + da * 0.5, b + db * 0.5, h + dh * 0.5, 1.5)
  }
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
