import { BAYS, chord, DRONE_LIMIT, DRONE_STOCK, mount } from './layout.js'
import { clamp, wrapAngle } from '../eject/math.js'
import { interceptTime, ENEMY_SHOT_SPEED, SHOT_LIFE } from '../gunnery.js'

function deploy(carrier, drone, ctx) {
  const n = carrier.deployed++
  const x = BAYS[n % BAYS.length]
  const j = mount(carrier.body, drone.j, x, chord(x) - 14, -15)
  j.yaw += Math.sign(x) * (0.68 + (n % 3) * 0.15)
  j.pitch = -0.5
  j.roll = Math.sign(x) * Math.PI
  drone.serial = -(n + 10)
  drone.state = 0
  drone.missiles = ctx.skill.droneMissiles === false ? 0 : 1
  drone.launched = 0
  drone.hp = drone.hpMax
  drone.ttl = 0
  drone.side = Math.sign(x)
  drone.lane = (n % 2 ? -1 : 1) * (0.65 + n % 3 * 0.17)
  drone.height = n % 3 === 0 ? -0.35 : 0.46
  drone.cool = 1.9
  drone.burst = drone.fired = 0
  drone.evade = 0
  drone.hitAt = drone.incomingAt = -Infinity
  drone.lookAt = -1
  drone.brain.focus = null
  drone.brain.mode = 'launch'
  drone.brain.level = ctx.difficulty
  drone.atk = false
  drone.vz = -34
  drone.release = carrier.clock
  ctx.soundAt('drone', j.x, j.y, j.z)
}

function turnAboveBomber(drone, target, dx, dy, dz, distance, flank) {
  if (target?.type !== 'bomber' || !flank || distance > 850) return null
  const cs = Math.cos(target.j.yaw), sn = Math.sin(target.j.yaw)
  const ahead = dy * cs - dx * sn
  const side = -dx * cs - dy * sn
  if (ahead > 75 && dz < -48 || distance < 116 || ahead < 0 && dz < -Math.hypot(dx,dy) * 1.67) return null
  const cross = (Math.abs(side) < 8 ? drone.side : Math.sign(side)) * 178 * flank
  const up = Math.max(0, 154 * flank + dz)
  const bearing = Math.atan2(dx + 218 * sn + cross * cs, -dy + 218 * cs - cross * sn)
  return { bearing, pitch: Math.min(0.71, Math.atan2(up, Math.max(100, distance - 260))) }
}

function flyDrone(drone, order, carrier, ctx) {
  const { dt, skill, targets, groundAt, fire, active, clouds } = ctx
  const { j, brain } = drone
  const home = carrier.body.j
  drone.ttl += dt
  drone.cool -= dt
  drone.evade -= dt
  const t = drone.ttl
  if (t < 1.25) {
    j.roll = drone.side * Math.PI * (1 - t / 1.25)
    const f = t / 1.25
    const speed = 42 + skill.speed * 0.65 * f
    j.vx = Math.sin(j.yaw) * speed
    j.vy = -Math.cos(j.yaw) * speed
    j.pitch = -0.5 * (1 - f)
    drone.vz = -36 * (1 - f)
    j.x += j.vx * dt
    j.y += j.vy * dt
    j.z = Math.max(groundAt(j.x, j.y) + 20, j.z + drone.vz * dt)
    return
  }

  const team = (order + Math.floor(carrier.clock / 7)) % carrier.active
  const attack = team < skill.intercept + Number(!carrier.remaining)
  const target = targets.length && attack
    ? targets[team % 3 ? 0 : team % targets.length] : null
  const patrol = drone.slot * 2.4 + carrier.clock * 0.34
  const tx = target?.j.x ?? home.x + Math.sin(patrol) * 340
  const ty = target?.j.y ?? home.y - Math.cos(patrol) * 340
  const tz = target?.j.z ?? home.z + Math.cos(patrol * 1.3) * 52
  const dx = tx - j.x, dy = ty - j.y, dz = tz - j.z
  const distance = Math.hypot(dx, dy, dz)
  if (distance < 76 && drone.evade <= -0.85) {
    drone.evade = 1.3 + 0.4 * (1 - skill.gunnery)
    drone.departure = j.yaw + drone.side * 0.92
    brain.passes++
  }
  const escape = drone.evade > 0
  const eta = target ? interceptTime(dx, dy, dz, target.j.vx, target.j.vy, target.vz, ENEMY_SHOT_SPEED) : 0
  const lead = Math.min(1.3, eta) * skill.gunnery
  const bearing = Math.atan2(dx + (target?.j.vx ?? 0) * lead, -dy - (target?.j.vy ?? 0) * lead)
  const pitch = Math.atan2(dz + (target?.vz ?? 0) * lead, Math.max(1, Math.hypot(dx + (target?.j.vx ?? 0) * lead, dy + (target?.j.vy ?? 0) * lead)))
  const cross = clamp((distance - 300) / 450, 0, 1)
  const weave = cross * Math.sin(t * 0.97 + drone.slot) * 0.29
  const flank = target ? skill.flank * clamp((distance - 292) / 126, 0, 1) : 0
  const side = drone.lane * flank
  const approach = turnAboveBomber(drone, target, dx, dy, dz, distance, skill.flank)
  const desired = escape ? drone.departure : approach?.bearing ?? bearing + weave + side
  j.yawRate = clamp(wrapAngle(desired - j.yaw) * (4 + Math.max(0, skill.gunnery - 0.8) * 42), -skill.turn, skill.turn)
  j.yaw += j.yawRate * dt
  j.roll += (clamp(j.yawRate * 0.7, -1.05, 1.05) - j.roll) * Math.min(1, 5 * dt)
  const pursuit = target && !escape && distance < 285 && Math.abs(wrapAngle(bearing - j.yaw)) < 0.5
  const speed = pursuit
    ? Math.min(skill.speed, Math.hypot(target.j.vx, target.j.vy) + 22 + 45 * skill.flank)
    : skill.speed * clamp(0.67 + distance / 610, 0.75, 1.3)
  j.vx = Math.sin(j.yaw) * speed
  j.vy = -Math.cos(j.yaw) * speed
  j.x += j.vx * dt
  j.y += j.vy * dt
  const ground = Math.max(groundAt(j.x, j.y), groundAt(j.x + j.vx * 0.5, j.y + j.vy * 0.5))
  const desiredPitch = escape ? drone.side * 0.37 : approach?.pitch ?? pitch + drone.height * flank
  const slope = Math.max((ground + 23 - j.z) * 0.022, clamp(desiredPitch, -0.75, 0.75))
  j.pitch += (slope - j.pitch) * Math.min(1, 9 * dt)
  drone.vz = clamp(j.pitch * speed, -90, 94)
  j.z = Math.max(groundAt(j.x, j.y) + 14, j.z + drone.vz * dt)
  drone.atk = !!target && !escape && active
  brain.focus = target
  brain.mode = escape ? 'egress' : approach ? 'flank' : target ? 'intercept' : 'escort'
  if (!drone.atk || drone.cool > 0 || eta > SHOT_LIFE || distance < 66) return
  if (Math.abs(wrapAngle(bearing - j.yaw)) > 0.065 || Math.abs(pitch - j.pitch) > 0.07 || !clouds.visible(j, target.j)) return
  const fx = Math.sin(j.yaw) * Math.cos(j.pitch), fy = -Math.cos(j.yaw) * Math.cos(j.pitch)
  fire(j.x + 6 * fx, j.y + 6 * fy, j.z, fx, fy, Math.sin(j.pitch), drone.serial, skill.spread)
  drone.fired++
  carrier.droneRounds++
  j.flashL = ctx.time
  drone.burst = (drone.burst + 1) % skill.attack
  drone.cool = drone.burst ? 0.16 : skill.recover * (1 + 0.18 * drone.lane)
}

function canLaunch(drone, target, clouds) {
  if (!target || target.state || !drone.atk || drone.state || !drone.missiles || drone.ttl < 1.45) return false
  const j = drone.j
  const dx = target.j.x - j.x, dy = target.j.y - j.y, dz = target.j.z - j.z
  const distance = Math.hypot(dx, dy, dz)
  if (distance < 220 || distance > 920 || Math.abs(wrapAngle(Math.atan2(dx, -dy) - j.yaw)) > 0.94) return false
  return clouds.visible(j, target.j)
}

function guideMissiles(carrier, ctx) {
  const { active, clouds, skill } = ctx
  const lock = carrier.droneLock
  if (lock) {
    const { drone, target } = lock
    if (!active || drone.brain.focus !== target || !canLaunch(drone, target, clouds)) {
      carrier.droneLock = null
      return
    }
    if (carrier.clock < lock.until) return
    ctx.launch(drone, drone.j, target)
    drone.missiles--
    drone.launched++
    carrier.droneShots++
    carrier.nextDrone = carrier.clock + skill.droneGap - skill.droneWarning
    carrier.droneLock = null
    return
  }
  if (!active || carrier.tracking >= 0 || carrier.clock < Math.max(carrier.nextLaunch, carrier.nextDrone)) return
  for (const drone of carrier.drones) {
    const target = drone.brain.focus
    if (!canLaunch(drone, target, clouds)) continue
    carrier.droneLock = { drone, target, until: carrier.clock + skill.droneWarning }
    if (target.slot === -1) ctx.sound('acquire')
    return
  }
}

export function stepDrones(carrier, ctx) {
  const { drones } = carrier
  if (ctx.targets.length) carrier.drop -= ctx.dt
  if (carrier.drop <= 0 && carrier.deployed < DRONE_STOCK && carrier.active < DRONE_LIMIT && ctx.targets.length) {
    deploy(carrier, drones.find(f => f.state), ctx)
    carrier.active++
    carrier.drop = carrier.deployed < 4 ? 0.53 : ctx.skill.drop * (carrier.remaining ? 1 : 0.72)
  }
  let order = 0
  for (const drone of drones) {
    if (drone.state) continue
    flyDrone(drone, order++, carrier, ctx)
  }
  guideMissiles(carrier, ctx)
}
