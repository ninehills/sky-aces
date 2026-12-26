import { spendStamina } from '../eject/roll.js'
import { byType } from '../aircraft.js'
import { clamp, wrapAngle } from '../eject/math.js'
import { ENEMY_SHOT_SPEED, cannonIntercept, interceptTime, SHOT_LIFE } from '../gunnery.js'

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
  const defense = skill.defensive
  if (!bomber && defense && warning.time < (defense === 2 ? 0.31 : 0.43) && time >= b.rollReady && spendStamina(j, f.type)) {
    j.stunt = 0
    j.stuntDir = Math.sin(warning.bearing - j.yaw) > 0 ? -1 : 1
    b.rollReady = time + (defense === 2 ? 2.35 : 6.8)
  }
  if (f.regroup || !contact) {
    b.mode = f.regroup ? 'regroup' : b.searchUntil > time ? 'search' : 'patrol'
    b.maneuver = ''
    return
  }
  const interceptor = f.type === 'interceptor'
  const danger = b.threat
  const evadeMissile = warning.time < [0.62, 1.05, 1.36][defense]
  const takingFire = time - f.hitAt < 0.85
  const chased = danger && (danger.range < 285 || takingFire)
  const nose = Math.cos(contact.bearing - j.yaw)
  const firingPass = nose > 0.88 && contact.range < 420
  const defensiveTurn = chased || (defense === 2 && warning.locked && nose < 0.3 && contact.range < 520)
  const pressAttack = defense === 2 && firingPass && contact.range > 120 && contact.range < 340
  const breakOff = defensiveTurn || (takingFire && (!firingPass || !defense))
  if (b.maneuver !== 'evade' && ((evadeMissile && !pressAttack) || (time > b.recover && breakOff))) {
    const threat = evadeMissile ? warning.bearing : (danger ?? contact).bearing
    const side = Math.sin(threat - j.yaw) > 0 ? -1 : 1
    const angle = bomber ? 0.75 : (defense === 2 ? 2.24 : 1.65)
    const dive = j.z > 110 && (b.side > 0 || contact.z > j.z)
    const height = j.z + (dive ? -1 : 1) * (bomber ? 25 : 58)
    const duration = bomber ? 1.8 : evadeMissile ? 1.35 - defense * 0.21 : 1.4 - 0.16 * defense
    breakAway(f, time, j.yaw + side * angle, height, duration, 'evade')
  }
  if (b.maneuver) {
    b.mode = b.maneuver
    return
  }
  if (bomber) {
    b.mode = 'gunRun'
    return
  }
  const dx = contact.x - j.x, dy = contact.y - j.y
  const closing = ((j.vx - contact.vx) * dx + (j.vy - contact.vy) * dy) / Math.max(1, contact.range)
  const margin = (interceptor ? 53 : 36) + Math.max(0, closing) * (0.27 - 0.035 * defense)
  if (closing > 0 && contact.range < margin) {
    const turn = interceptor ? 0.63 : 1.45
    const climb = (interceptor ? 52 : 29) * (j.z < 85 ? 1 : b.side)
    const duration = (interceptor ? 1.28 : 0.94) - 0.19 * defense
    breakAway(f, time, j.yaw + b.side * turn, j.z + climb, duration, 'extend')
    b.mode = 'extend'
    return
  }
  if (b.guard && contact.range > 360) b.mode = 'cover'
  else if (interceptor) b.mode = contact.range > 395 ? 'intercept' : 'strafe'
  else if (defense && contact.range > 460 && Math.cos(contact.bearing - contact.j.yaw) < 0.25) b.mode = 'flank'
  else b.mode = contact.range > 385 ? 'pursue' : 'engage'
}

function aimPoint(f, contact, skill, context) {
  const { j } = f
  const lead = contact.j
  const dx = lead.x - j.x, dy = lead.y - j.y, dz = lead.z - j.z
  const distance = Math.hypot(dx, dy, dz)
  const muzzle = byType[f.type].gun.y * context.sc
  const { x: ax, y: ay, z: az, flight, vx, vy } = cannonIntercept(
    dx - j.vx * context.dt, dy - j.vy * context.dt, dz - f.vz * context.dt, contact, muzzle,
  )
  const horizontal = Math.hypot(ax, ay) || 1
  const length = Math.hypot(horizontal, az)
  const pitch = Math.asin(clamp(az / (length * Math.cos(j.roll)), -0.65, 0.65))
  const yaw = Math.atan2(ax, -ay)
  const trim = Math.atan2(Math.sin(j.roll) * Math.sin(pitch), Math.cos(pitch))
  const radial = (ax * vx + ay * vy + az * contact.vz) / length
  const closing = (ax * j.vx + ay * j.vy + az * f.vz) / length - radial
  const scale = 1 - closing / Math.max(20, ENEMY_SHOT_SPEED - radial)
  const ux = vx * scale - j.vx, uy = vy * scale - j.vy
  const yawRate = (ax * uy - ay * ux) / (horizontal * horizontal)
  const pitchRate = (horizontal * (contact.vz * scale - f.vz) - az * (ax * ux + ay * uy) / horizontal) / (length * length)
  return {
    dx, dy, dz, ax, ay, az, flight, distance, length, yaw,
    pitch: pitch + clamp(pitchRate, -0.51, 0.51) * skill.feedForward / 3,
    heading: yaw - trim, rate: clamp(yawRate, -1.1, 1.1) * skill.feedForward,
  }
}

function attackRoute(f, target, cruise, skill, aim) {
  const { j, brain: b } = f
  const lead = target.j
  const distance = aim.distance
  const ahead = Math.max(0, distance - 225)
  const fast = Math.hypot(lead.vx, lead.vy)
  const look = Math.min(skill.horizon, ahead / cruise)
  const approach = (side, forward) => {
    const turn = target.turn * look * 0.5
    const reach = Math.abs(turn) > 0.001 ? look * Math.sin(turn) / turn : look
    const x = (lead.vx * Math.cos(turn) - lead.vy * Math.sin(turn)) * reach
    const y = (lead.vy * Math.cos(turn) + lead.vx * Math.sin(turn)) * reach
    return Math.atan2(
      aim.dx + x + Math.sin(lead.yaw) * forward + Math.cos(lead.yaw) * side,
      -aim.dy - y + Math.cos(lead.yaw) * forward - Math.sin(lead.yaw) * side,
    )
  }
  let heading = aim.heading
  let speed = cruise
  const height = lead.z + clamp(target.vz * skill.feedForward * 0.86, -49, 49)
  switch (b.mode) {
    case 'evade':
    case 'extend':
      return { heading: b.breakYaw, height: b.breakAltitude, speed: cruise * 1.7 }
    case 'gunRun': {
      const off = Math.abs(wrapAngle(aim.yaw - j.yaw))
      if (off < 0.82 && aim.flight <= 1.14) {
        speed = cruise * (off < 0.26 ? 1.23 : 0.8)
        return { heading, speed, height: height + 14, pitch: aim.pitch, rate: aim.rate }
      }
      let approachYaw = approach(0, 0)
      if (distance > 480 && Math.abs(target.turn) < 0.1) {
        const t = interceptTime(aim.dx, aim.dy, 0, lead.vx, lead.vy, 0, cruise * 1.23)
        if (t < 16) {
          const ahead = t * skill.track
          approachYaw = Math.atan2(aim.dx + lead.vx * ahead, -aim.dy - lead.vy * ahead)
        }
      }
      const turn = wrapAngle(approachYaw - j.yaw)
      heading = Math.abs(turn) > 2.74 ? j.yaw + 2.8 * (Math.sign(j.yawRate) || Math.sign(turn)) : approachYaw
      speed = cruise * (Math.abs(turn) > 1.1 ? 0.8 : 1.23)
      return { heading, speed, height: height + 22 }
    }
    case 'cover':
    case 'flank': {
      const lane = (b.mode === 'cover' ? 132 + 23 * (f.slot % 3) : 87) * clamp((distance - 350) / 230, 0, 1)
      heading = approach(b.side * lane, -27)
      return { heading, speed: cruise * 1.51, height: height + 14 + 12 * (f.slot % 4) }
    }
    case 'intercept':
    case 'pursue': {
      const closing = Math.cos(lead.yaw - j.yaw)
      const linedUp = Math.abs(wrapAngle(aim.yaw - j.yaw)) < 0.45
      if (aim.flight < SHOT_LIFE && linedUp) break
      heading = approach(0, 0)
      speed = Math.max(cruise * (1.3 + skill.defensive * 0.15), fast * 1.31)
      if (Math.abs(wrapAngle(heading - j.yaw)) > 0.88) speed = cruise * 0.78
      else if (closing < -0.5 && distance < 600) speed = cruise
      return { heading, speed, height: height + Math.min(29, ahead * 0.07) }
    }
  }
  const tail = Math.cos(lead.yaw - j.yaw)
  const off = Math.abs(wrapAngle(aim.yaw - j.yaw))
  if (off > 0.58) speed = cruise * 0.68
  else if (tail > 0.36) speed = fast + (distance - 148) * 0.65
  else speed = cruise * (b.mode === 'strafe' ? 1.04 : 0.83)
  return { heading, speed, height, pitch: aim.pitch, rate: aim.rate }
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
  const cruise = speed * byType[f.type].speed / byType.fighter.speed * f.mods.speed
  const home = f.regroup || !contact
  const aim = home ? null : aimPoint(f, contact, skill, context)
  let route
  if (!home) route = attackRoute(f, contact, cruise, skill, aim)
  else if (b.mode === 'search' || !f.friendly) route = sweep(f, time, cruise, skill)
  else route = station(f, player, cruise)
  const maximum = f.regroup ? Math.max(cruise * profile.max, route.speed) : cruise * profile.max
  const goal = clamp(route.speed, cruise * profile.min, maximum) * j.condition.thrust
  const current = Math.hypot(j.vx, j.vy) || cruise
  const velocity = current + (goal - current) * (1 - Math.exp(-dt * 1.2 * f.mods.boost))
  const yaw = wrapAngle(route.heading - j.yaw)
  const damp = skill.damping
  const control = (2.5 + damp * 2.9) * yaw + (1 + damp) * (route.rate ?? 0) - damp * j.yawRate
  const maxTurn = profile.turn * f.mods.turn
  const turn = clamp(control + b.avoid * 2, -maxTurn, maxTurn) * j.condition.turn
  j.yawRate += (turn - j.yawRate) * (1 - Math.exp(-dt * profile.reaction))
  j.yaw += j.yawRate * dt
  const bank = profile.bank * j.yawRate / maxTurn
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
