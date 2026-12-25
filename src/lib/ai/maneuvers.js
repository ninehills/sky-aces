import { byType } from '../aircraft.js'
import { clamp, wrapAngle } from '../eject/math.js'
import { ENEMY_SHOT_SPEED, interceptTime, SHOT_LIFE } from '../gunnery.js'

const geometry = {
  fighter:     { turn: 1.1, bank: 0.94, climb: 76, reaction: 2.2, max: 1.62, min: 0.65 },
  interceptor: { turn: 0.9, bank: 0.88, climb: 85, reaction: 2.2, max: 1.35, min: 0.82 },
  bomber:      { turn: 0.31, bank: 0.32, climb: 16, reaction: 1.5, max: 1.23, min: 0.8 },
}

function breakAway(f, time, away, altitude, duration, mode) {
  const b = f.brain
  b.maneuver = mode
  b.until = time + duration
  b.breakYaw = away
  b.breakAltitude = altitude
  b.recover = b.until + 2.15
  if (mode === 'evade') b.evades++
  else b.passes++
}

export function decide(f, contact, context, skill, warning) {
  const { player, time } = context
  const b = f.brain, j = f.j
  const home = Math.hypot(player.j.x - j.x, player.j.y - j.y)
  const bomber = f.type === 'bomber'
  const radius = bomber ? 620 : 890
  f.regroup = f.friendly && home > radius * (f.regroup ? 0.45 : 1)
  if (time >= b.until) b.maneuver = ''
  if (f.regroup || !contact) {
    b.mode = f.regroup ? 'regroup' : b.searchUntil > time ? 'search' : 'patrol'
    b.maneuver = ''
    return
  }
  const interceptor = f.type === 'interceptor'
  const danger = b.threat
  const evadeMissile = warning.time < [0.36, 0.92, 1.6][skill.defensive]
  const takingFire = time - f.hitAt < (skill.defensive ? 1.55 : 0.58)
  const chased = danger && (danger.range < 285 || takingFire)
  const preventive = skill.defensive === 2 && (chased || (warning.locked && contact.range < 480))
  const turnOut = takingFire && (skill.defensive > 0 || chased)
  if (b.maneuver !== 'evade' && (evadeMissile || (time > b.recover && (turnOut || preventive)))) {
    const threat = evadeMissile ? warning.bearing : (danger ?? contact).bearing
    const side = Math.sin(threat - j.yaw) > 0 ? -1 : 1
    const angle = bomber ? 0.75 : (skill.defensive === 2 ? 1.94 : 1.48)
    const height = j.z + (j.z > 95 && b.side > 0 ? -1 : 1) * (bomber ? 25 : 54)
    breakAway(f, time, j.yaw + side * angle, height, bomber ? 2.4 : 1.4, 'evade')
  }
  if (b.maneuver) {
    b.mode = b.maneuver
    return
  }
  if (bomber) {
    b.mode = 'broadside'
    return
  }
  if (b.guard) {
    b.mode = 'cover'
    return
  }
  const dx = contact.x - j.x, dy = contact.y - j.y
  const closing = ((j.vx - contact.j.vx) * dx + (j.vy - contact.j.vy) * dy) / Math.max(1, contact.range)
  const overshoot = skill.teamwork && closing > 55 && contact.range < 55 + closing * (interceptor ? 0.42 : 0.24)
  const nearPass = contact.range < (interceptor ? 92 : 63) && closing > 0
  if (nearPass || overshoot) {
    const turn = interceptor ? 0.36 : 1.32
    const climb = (interceptor ? 65 : 27) * (skill.teamwork === 2 ? 1 : b.side)
    breakAway(f, time, j.yaw + b.side * turn, j.z + climb, interceptor ? 1.48 : 1.16, 'extend')
    b.mode = 'extend'
    return
  }
  if (interceptor) b.mode = contact.range > 345 ? 'intercept' : 'strafe'
  else if (skill.teamwork === 2 && contact.range > 410 && Math.cos(contact.bearing - contact.j.yaw) < 0.5) b.mode = 'flank'
  else b.mode = contact.range > 330 ? 'pursue' : 'engage'
}

function aimPoint(f, contact, skill) {
  const { j } = f
  const lead = contact.j
  const dx = lead.x - j.x, dy = lead.y - j.y, dz = lead.z - j.z
  const flight = interceptTime(dx, dy, dz, lead.vx, lead.vy, contact.vz, ENEMY_SHOT_SPEED)
  const t = Math.min(SHOT_LIFE, flight)
  const offset = 0.5 * t * t * contact.turn
  const ax = dx + lead.vx * t - lead.vy * offset
  const ay = dy + lead.vy * t + lead.vx * offset
  const az = dz + contact.vz * t
  const distance = Math.hypot(dx, dy, dz)
  const pitch = Math.atan2(az, Math.hypot(ax, ay))
  const yaw = Math.atan2(ax, -ay)
  const bearingRate = (ax * (lead.vy - j.vy) - ay * (lead.vx - j.vx)) / Math.max(1, ax * ax + ay * ay)
  const follow = skill.teamwork === 2 ? clamp(bearingRate, -0.78, 0.78) * 0.46 : 0
  const trim = skill.teamwork ? Math.atan2(Math.sin(j.roll) * Math.sin(pitch), Math.cos(pitch)) : 0
  return { dx, dy, dz, ax, ay, az, flight, distance, yaw, pitch, heading: yaw - trim + follow }
}

function attackRoute(f, target, cruise, skill, aim, time) {
  const { j, brain: b } = f
  const lead = target.j
  const distance = aim.distance
  const bearing = Math.atan2(aim.dx, -aim.dy)
  const ahead = Math.max(0, distance - 245)
  const fast = Math.hypot(lead.vx, lead.vy)
  const look = Math.min(skill.horizon * 1.6, ahead / cruise)
  const approach = (side, forward) => {
    const dx = aim.dx + lead.vx * look + Math.sin(lead.yaw) * forward + Math.cos(lead.yaw) * side
    const dy = aim.dy + lead.vy * look - Math.cos(lead.yaw) * forward + Math.sin(lead.yaw) * side
    return Math.atan2(dx, -dy)
  }
  let heading = aim.heading
  let speed = Math.max(cruise, fast * 1.06)
  let height = lead.z + clamp(aim.dz * 0.15, -12, 12)
  let pitch
  switch (b.mode) {
    case 'evade':
    case 'extend':
      heading = b.breakYaw
      height = b.breakAltitude
      speed = cruise * 1.7
      break
    case 'broadside': {
      const orbit = 0.95 + skill.teamwork * 0.25
      const span = 245 - skill.teamwork * 22
      heading = bearing + b.side * clamp(orbit + (span - distance) / 165, 0.1, 2.2)
      height = lead.z + 20 + Math.sin(time * 0.33 + f.wob) * 18
      speed = cruise * (distance > 350 ? 1.22 : 1)
      break
    }
    case 'cover': {
      const lane = 230 + 54 * (f.slot % 3)
      heading = approach(b.side * lane, 130 + 55 * (f.slot % 4))
      height = lead.z + 33 + 14 * (f.slot % 4)
      speed = distance > 500 ? cruise * 1.35 : cruise * 0.87
      break
    }
    case 'flank':
      heading = approach(b.side * Math.min(165, ahead * 0.45), -55)
      height = lead.z + 41
      speed = cruise * 1.5
      break
    case 'intercept':
    case 'pursue':
      heading = approach(0, 0)
      speed = Math.max(cruise * 1.4, fast * 1.3)
      if (skill.teamwork && Math.abs(wrapAngle(heading - j.yaw)) > 0.95) speed = cruise * 0.82
      height = lead.z + Math.min(28, ahead * 0.08)
      break
    case 'strafe':
      speed = cruise * (skill.teamwork && Math.abs(wrapAngle(aim.yaw - j.yaw)) > 0.58 ? 0.82 : 1.2)
      pitch = aim.pitch
      break
    case 'engage':
      if (skill.teamwork) {
        const crossing = Math.cos(lead.yaw - j.yaw)
        speed = crossing > 0.45 ? fast + (distance - 160) * 0.53 : cruise * 0.86
      }
      pitch = aim.pitch
      break
  }
  return { heading, speed, height, pitch }
}

function sweep(f, time, cruise, skill) {
  const { j, brain: b } = f
  const mark = b.memory
  if (b.mode !== 'search') {
    return { speed: cruise, heading: j.yaw + b.side * 0.24, height: j.z }
  }
  const age = time - mark.time
  const look = Math.min(age + 0.28, 0.8 + skill.horizon * 1.3)
  const dx = mark.x + mark.vx * look - j.x
  const dy = mark.y + mark.vy * look - j.y
  const turn = Math.hypot(dx, dy) < 80 ? b.side * 0.95 : 0
  const heading = Math.atan2(dx, -dy) + turn + Math.sin(age * 1.3) * 0.21 * b.side
  return { heading, height: mark.z + mark.vz * look + 14 * age, speed: cruise * 1.08 }
}

function station(f, player, cruise) {
  const anchor = player.j
  const side = f.brain.side * (65 + 31 * (f.slot % 3))
  const ahead = f.friendly ? 72 + f.slot * 24 : 400
  const dx = anchor.x + Math.sin(anchor.yaw) * ahead + Math.cos(anchor.yaw) * side - f.j.x
  const dy = anchor.y - Math.cos(anchor.yaw) * ahead + Math.sin(anchor.yaw) * side - f.j.y
  const far = Math.hypot(dx, dy)
  const heading = far > 75 ? Math.atan2(dx, -dy) : anchor.yaw
  const leadSpeed = Math.hypot(anchor.vx, anchor.vy)
  const closing = clamp((far - 46) * 0.19, -0.25 * cruise, 0.68 * cruise)
  const speed = Math.max(leadSpeed, far > 260 ? cruise : 0) + closing
  return { heading, speed, height: anchor.z + 13 + f.slot * 6 }
}

export function steer(f, contact, context, skill) {
  const { speed, dt, time, groundAt, player } = context
  const { j, brain: b } = f
  const profile = geometry[f.type]
  const cruise = speed * byType[f.type].speed / byType.fighter.speed
  const home = f.regroup || !contact
  const aim = home ? null : aimPoint(f, contact, skill)
  let route
  if (!home) route = attackRoute(f, contact, cruise, skill, aim, time)
  else if (b.mode === 'search' || !f.friendly) route = sweep(f, time, cruise, skill)
  else route = station(f, player, cruise)
  const maximum = f.regroup ? Math.max(cruise * profile.max, route.speed) : cruise * profile.max
  const goal = clamp(route.speed, cruise * profile.min, maximum) * j.condition.thrust
  const current = Math.hypot(j.vx, j.vy) || cruise
  const velocity = current + (goal - current) * (1 - Math.exp(-dt * 1.2))
  const yaw = wrapAngle(route.heading - j.yaw)
  const damp = skill.teamwork === 2 ? 0.78 : skill.teamwork ? 0.34 : 0
  const control = (1.95 + damp * 1.6) * yaw - damp * j.yawRate
  const turn = clamp(control + b.avoid * 2, -profile.turn, profile.turn) * j.condition.turn
  j.yawRate += (turn - j.yawRate) * (1 - Math.exp(-dt * profile.reaction))
  j.yaw += j.yawRate * dt
  const bank = profile.bank * j.yawRate / profile.turn
  j.roll += (bank - j.roll) * (1 - Math.exp(-dt * 4))
  j.vx = Math.sin(j.yaw) * velocity
  j.vy = -Math.cos(j.yaw) * velocity
  j.x += j.vx * dt
  j.y += j.vy * dt
  const ground = groundAt(j.x, j.y) + 19
  const next = groundAt(j.x + 0.85 * j.vx, j.y + 0.85 * j.vy) + 28
  const look = skill.horizon
  const ridge = groundAt(j.x + j.vx * look, j.y + j.vy * look) + 28
  const altitude = Math.max(ground, next, ridge, route.height + 48 * b.climb)
  const rate = (altitude - j.z) * (f.type === 'bomber' ? 0.43 : 1.08)
  f.vz = clamp(rate, -profile.climb, profile.climb * j.condition.climb)
  j.z = Math.max(ground, j.z + f.vz * dt)
  const pitch = route.pitch ?? Math.atan2(f.vz, velocity)
  j.pitch += (clamp(pitch, -0.5, 0.5) - j.pitch) * (1 - Math.exp(-dt * 3))
  return aim
}
