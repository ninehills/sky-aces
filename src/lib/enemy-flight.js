const clamp = (x, min, max) => Math.max(min, Math.min(max, x))

export function flyBomber(foe, player, speed, time, dt, groundAt) {
  const j = foe.j
  const along = 250 + 100 * Math.cos(foe.wob)
  const dx = player.x + Math.sin(player.yaw) * along - j.x
  const dy = player.y - Math.cos(player.yaw) * along - j.y
  const heading = Math.atan2(dx, -dy) - j.yaw
  const turn = Math.atan2(Math.sin(heading), Math.cos(heading))
  const cruise = speed * 0.58
  const goal = Math.hypot(dx, dy) > 460 ? clamp(turn * 0.52, -0.31, 0.31) : 0.1 * Math.sin(time * 0.28 + foe.wob)
  j.yawRate += (goal - j.yawRate) * (1 - Math.exp(-dt * 1.5))
  j.yaw += j.yawRate * dt
  j.roll += (j.yawRate - j.roll) * (1 - Math.exp(-dt * 2.5))
  j.vx = Math.sin(j.yaw) * cruise
  j.vy = -Math.cos(j.yaw) * cruise
  j.x += j.vx * dt
  j.y += j.vy * dt
  const clearance = groundAt(j.x + j.vx, j.y + j.vy) + 40
  const targetZ = Math.max(clearance, player.z + 19 + Math.sin(foe.wob * 2) * 18)
  foe.vz = clamp((targetZ - j.z) * 0.32, -14, 16)
  j.z += foe.vz * dt
  j.pitch += (Math.atan2(foe.vz, cruise) - j.pitch) * (1 - Math.exp(-dt * 2))
}

export function interceptorPass(foe, distance, speed, playerSpeed, desiredTurn, dt) {
  foe.pass = Math.max(0, foe.pass - dt)
  if (foe.pass === 0 && distance < 135) foe.pass = 1.9
  if (foe.pass > 0) return { speed: speed * 2.15, turn: 0.12 * Math.sin(foe.wob) }
  const intercept = foe.atk || distance > 700
  return {
    speed: intercept ? Math.max(speed * 1.95, playerSpeed * 1.32) : speed * 1.58,
    turn: clamp(desiredTurn, -0.9, 0.9),
  }
}
