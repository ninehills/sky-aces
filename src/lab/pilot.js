import { wrapAngle } from '../lib/eject/math.js'
import { mulberry32 } from '../lib/eject/noise.js'

export const standardPilot = { pilotDelay: 100, pilotError: 100, rollLead: 100, rollGap: 100 }

function chooseTarget({ me, foes }) {
  let best = Infinity
  let turn = 0, climb = 0, distance = Infinity
  for (const f of foes) {
    if (f.state || f.transmission < 0.35) continue
    const dx = f.x - me.x, dy = f.y - me.y, dz = f.z - me.z
    const d = Math.hypot(dx, dy, dz)
    const offset = wrapAngle(Math.atan2(dx, -dy) - me.yaw)
    const score = d + Math.abs(offset) * 240 - (f.type === 'interceptor' ? 70 : 0)
    if (score >= best) continue
    best = score
    turn = offset
    climb = -Math.atan2(dz, Math.hypot(dx, dy))
    distance = d
  }
  return { turn, climb, distance }
}

export function createPilot(seed, { pilotDelay, pilotError, rollLead, rollGap } = standardPilot) {
  const random = mulberry32(seed ^ 0x764e2d31)
  const delay = Math.max(1, Math.round((8 + Math.floor(random() * 8)) * (pilotDelay / 100)))
  const phase = random() * Math.PI * 2
  const reaction = (0.25 + random() * 0.36) * (rollLead / 100)
  const error = (0.045 + random() * 0.12) * (pilotError / 100)
  let nextRoll = 0, nextLaunch = 0

  return function fly(scene, frame, hz) {
    if (frame % delay) return
    const t = frame / hz
    const radar = scene.radar
    const { turn, climb, distance } = chooseTarget(radar)
    if (scene.threat < reaction && t >= nextRoll) {
      scene.roll()
      nextRoll = t + 1.24 * (rollGap / 100)
    }
    if (scene.counterOpen || (radar.locked && t >= nextLaunch)) {
      scene.missile()
      nextLaunch = t + 1.7
    }
    scene.setFire((distance < 475 && Math.abs(turn) < 0.15) || !!scene.sight?.aim)
    const boost = distance > 570 || (Math.abs(turn) > 1.39 && (t + phase) % 8 < 3)
    scene.setKeys(turn * 2.4 + Math.sin(t * 1.2 + phase) * error, climb * 1.35 + Math.sin(t * 0.78 + phase) * error, boost)
  }
}
