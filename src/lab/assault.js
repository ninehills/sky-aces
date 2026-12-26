import { wrapAngle, clamp } from '../lib/eject/math.js'
import { mulberry32 } from '../lib/eject/noise.js'
import { CANNON_SPEED } from '../lib/gunnery.js'

import { standardPilot } from './pilot.js'

export function strikePilot(seed, { pilotDelay, pilotError, rollLead, rollGap } = standardPilot) {
  const random = mulberry32(seed ^ 0x482a635d)
  let next = 0, launch = 0, roll = 0, extend = 0
  let current = -1, course = 0
  const phase = 7 * random()
  const reaction = (0.3 + random() * 0.22) * (rollLead / 100)
  const turnError = (0.014 + random() * 0.047) * (pilotError / 100)
  return function attack(scene, frame, hz) {
    const t = frame / hz
    if (t < next || scene.rescuing) return
    next = t + (0.09 + random() * 0.1) * (pilotDelay / 100)
    const { me, foes, locked, lock } = scene.radar
    const { stage, remaining, selected } = scene.boss
    if (stage === 'withdraw') {
      scene.setKeys(0, 0.001, false)
      return
    }
    if (stage === 'fall' || stage === 'victory') return
    if (scene.threat < reaction && t >= roll) {
      scene.roll()
      roll = t + 1.22 * (rollGap / 100)
    }
    const dx = f => f.x - me.x
    const dy = f => f.y - me.y
    const distance = f => Math.hypot(dx(f), dy(f), f.z - me.z)
    const offset = f => wrapAngle(Math.atan2(dx(f), -dy(f)) - me.yaw)
    const cost = f => distance(f) + Math.abs(offset(f)) * 230 + f.hp * 6 - (current === f.slot ? 320 : 0)
    const live = foes.filter(f => !f.state && f.type !== 'drone')
    const target = live.sort((a,b) => cost(a) - cost(b))[0]
    if (!target) return
    current = target.slot
    if (remaining && selected !== current) {
      for (let step = 0; step <= 5 && scene.boss.selected !== current; step++) scene.selectNode()
    }
    if (scene.counterOpen || (locked && lock === current && t >= launch)) {
      scene.missile()
      launch = t + 0.58 + random() * 0.42
    }
    const dist = distance(target)
    const near = distance(foes[5])
    if ((dist < 158 || near < 175) && t > extend && (dist < 90 || Math.abs(offset(target)) < 1.6)) {
      extend = t + (me.type === 'bomber' ? 4.4 : 3.1)
      course = me.yaw
    }
    const leaving = t < extend
    const eta = clamp(dist / CANNON_SPEED, 0, 0.92)
    const x = dx(target) + target.vx * eta
    const y = dy(target) + target.vy * eta
    const yaw = wrapAngle((leaving ? course : Math.atan2(x, -y)) - me.yaw)
    const pitch = leaving ? (me.z > 260 ? 0 : 0.37) : Math.atan2(me.z - target.z, Math.hypot(x, y))
    const shooting = !leaving && ((dist < 575 && Math.abs(yaw) < 0.14) || scene.sight?.aim && dist < 590)
    const correction = shooting ? 2.3 : 1
    const error = Math.sin(t * 0.86 + phase) * turnError
    scene.setFire(!!shooting)
    scene.setKeys((yaw * 2.65 + error) * correction, (pitch * (pitch < 0 ? 0.85 : 1.52) + error * 0.6) * correction, leaving || dist > 810)
  }
}
