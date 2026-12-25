import { byType } from '../aircraft.js'
import { ENEMY_SHOT_SPEED } from '../gunnery.js'
import { clamp, wrapAngle } from '../eject/math.js'

function flyBomber(foe, player, speed, time, dt, groundAt) {
  const j = foe.j
  const along = 250 + 100 * Math.cos(foe.wob)
  const dx = player.x + Math.sin(player.yaw) * along - j.x
  const dy = player.y - Math.cos(player.yaw) * along - j.y
  const heading = Math.atan2(dx, -dy) - j.yaw
  const turn = Math.atan2(Math.sin(heading), Math.cos(heading))
  const cruise = speed * byType.bomber.speed / byType.fighter.speed
  const desired = foe.regroup ? Math.max(speed * 1.65, Math.hypot(player.vx, player.vy) * 1.45) : cruise
  const current = Math.hypot(j.vx, j.vy) || cruise
  const velocity = current + (desired * j.condition.thrust - current) * (1 - Math.exp(-dt * 1.4))
  const goal = Math.hypot(dx, dy) > 460 ? clamp(turn * 0.52, -0.31, 0.31) : 0.1 * Math.sin(time * 0.28 + foe.wob)
  j.yawRate += (goal * j.condition.turn - j.yawRate) * (1 - Math.exp(-dt * 1.5))
  j.yaw += j.yawRate * dt
  j.roll += (j.yawRate - j.roll) * (1 - Math.exp(-dt * 2.5))
  j.vx = Math.sin(j.yaw) * velocity
  j.vy = -Math.cos(j.yaw) * velocity
  j.x += j.vx * dt
  j.y += j.vy * dt
  const clearance = groundAt(j.x + j.vx, j.y + j.vy) + 40
  const targetZ = Math.max(clearance, player.z + 19 + Math.sin(foe.wob * 2) * 18)
  foe.vz = clamp((targetZ - j.z) * 0.32, -14, 16 * j.condition.climb)
  j.z += foe.vz * dt
  j.pitch += (Math.atan2(foe.vz, velocity) - j.pitch) * (1 - Math.exp(-dt * 2))
}

function interceptorPass(foe, distance, speed, playerSpeed, desiredTurn, dt) {
  const cruise = speed * byType.interceptor.speed / byType.fighter.speed
  foe.pass = Math.max(0, foe.pass - dt)
  if (foe.pass === 0 && distance < 135) foe.pass = 1.9
  if (foe.pass > 0) return { speed: cruise * 1.35, turn: 0.12 * Math.sin(foe.wob) }
  const intercept = foe.atk || distance > 700
  return {
    speed: intercept ? Math.max(cruise * 1.23, playerSpeed * 1.32) : cruise,
    turn: clamp(desiredTurn, -0.9, 0.9),
  }
}

export function patrol(f, target, { speed, dt, time, drill, groundAt }, hunted) {
  const { j } = f
  const lead = target.j
  f.atk = drill === 'attack'
  f.burst = 0
  if (f.type === 'bomber') {
    flyBomber(f, lead, speed, time, dt, groundAt)
    return false
  }
  const dx = lead.x - j.x
  const dy = lead.y - j.y
  const dist = Math.hypot(dx, dy)
  const toMe = wrapAngle(Math.atan2(dx, -dy) - j.yaw)
  let want = 0.5 * Math.sin(time * 0.23 + f.wob) + 0.3 * Math.sin(time * 0.61 + f.wob * 2.1)
  let sp = speed * 0.82
  let offAim = 9
  const tgo = dist / ENEMY_SHOT_SPEED
  const ax = lead.x + lead.vx * tgo - j.x
  const ay = lead.y + lead.vy * tgo - j.y
  const az = lead.z + target.vz * tgo - j.z
  if (drill === 'attack') {
    const toAim = wrapAngle(Math.atan2(ax, -ay) - j.yaw)
    offAim = Math.abs(toAim)
    if (dist < 80) want = toMe > 0 ? -1.1 : 1.1 // (too close: it breaks off, and comes round again)
    else want = clamp(toAim * 1.8, -1.1, 1.1)
    const mine = Math.hypot(lead.vx, lead.vy)
    sp = dist > 480 ? Math.max(speed * 1.5, mine * 1.9) : dist > 380 ? mine * 1.05 : mine * 0.8
  } else if (drill === 'target') {
    const fx = Math.sin(lead.yaw)
    const fy = -Math.cos(lead.yaw)
    const ahead = -(dx * fx + dy * fy)
    const off = dx * fy - dy * fx // how far to his right it is
    const side = Math.abs(off)
    const mine = Math.max(speed * 0.7, Math.hypot(lead.vx, lead.vy))
    if (ahead > 130 && ahead < 640 && side < ahead * 1.1) {
      want = clamp(wrapAngle(lead.yaw - clamp(off / 420, -0.35, 0.35) - j.yaw) * 0.7, -0.45, 0.45) + 0.12 * Math.sin(time * 0.5 + f.wob)
      sp = mine * clamp(1 + (300 - ahead) / 420, 0.75, 1.25)
    } else {
      const lookTo = Math.max(ahead, 300) + 240
      want = clamp(wrapAngle(Math.atan2(lead.x + fx * lookTo - j.x, -(lead.y + fy * lookTo - j.y)) - j.yaw) * 1.8, -1.3, 1.3)
      sp = mine * (ahead > 640 ? 0.6 : ahead < 200 ? 2.2 : 1.4)
    }
  } else if (dist > 700 || f.regroup) {
    want = clamp(toMe * 1.3, -0.9, 0.9)
    sp = Math.max(sp, Math.hypot(lead.vx, lead.vy) * 1.5)
  } else if (dist < 130 && Math.abs(toMe) < 2.4) want = toMe > 0 ? -0.9 : 0.9
  if (hunted && drill !== 'target') want += 0.75 * Math.sign(Math.sin(time * 1.9 + f.wob))
  if (f.type === 'interceptor') {
    const pass = interceptorPass(f, dist, speed, Math.hypot(lead.vx, lead.vy), want, dt)
    want = pass.turn
    sp = pass.speed
  }
  sp *= j.condition.thrust
  want *= j.condition.turn
  j.yawRate += (want - j.yawRate) * (1 - Math.exp(-dt * 2.2))
  j.yaw += j.yawRate * dt
  j.roll += (clamp(j.yawRate / 0.9, -1.2, 1.2) * 0.9 - j.roll) * (1 - Math.exp(-dt * 4))
  const now = Math.hypot(j.vx, j.vy) || sp
  const v = now + (sp - now) * (1 - Math.exp(-dt * 1.2))
  j.vx = Math.sin(j.yaw) * v
  j.vy = -Math.cos(j.yaw) * v
  j.x += j.vx * dt
  j.y += j.vy * dt
  const level = f.atk || drill ? lead.z : lead.z + 26 * Math.sin(time * 0.31 + f.wob)
  const goal = Math.max(groundAt(j.x + j.vx * 0.8, j.y + j.vy * 0.8) + 30, groundAt(j.x, j.y) + 22, level)
  const dz = clamp((goal - j.z) * (1 - Math.exp(-dt * 1.2)), -(f.atk ? 70 : 34) * dt, (f.atk ? 80 : 46) * dt * j.condition.climb)
  j.z += dz
  if (dt > 0) f.vz = dz / dt
  const pitch = f.atk && dist > 80 ? Math.atan2(az, Math.hypot(ax, ay)) : dz / Math.max(dt * v, 1e-4)
  j.pitch += (clamp(pitch, -0.5, 0.5) - j.pitch) * (1 - Math.exp(-dt * 3))
  return drill === 'attack' && f.missiles > 0 && dist > 250 && dist < 640 && offAim < 0.3
}
