import { wrapAngle, clamp } from '../lib/eject/math.js'
import { mulberry32 } from '../lib/eject/noise.js'
import { CANNON_SPEED } from '../lib/gunnery.js'
import { standardPilot } from './pilot.js'

function designate(scene, slot) {
  for (let count = 0; count < 8 && scene.boss.selected !== slot; count++) scene.selectNode()
}

export function groundPilot(seed, { pilotDelay, pilotError, rollLead, rollGap } = standardPilot) {
  const random = mulberry32(seed ^ 0x1d4a3291)
  const aptitude = random()
  const error = (0.018 + (1 - aptitude) * 0.066) * pilotError / 100
  const delay = (0.135 + (1 - aptitude) * 0.09) * pilotDelay / 100
  const reaction = (0.19 + aptitude * 0.27) * rollLead / 100
  const approach = 0.15 + random() * 0.61
  const drift = random() * 6
  let next = 0, launch = 0, roll = 0, extend = 0, heading = 0, dodge = 0
  let last, current = -1, jink = 0

  return function fly(scene, frame, hz) {
    const t = frame / hz
    if (t < next) return
    next = t + delay * (0.7 + random() * 0.6)
    const boss = scene.boss
    if (boss.stage !== 'siege') return
    const { me, foes, lock, locked } = scene.radar
    const core = foes.find(f => f.type === 'zhulong')
    const bomber = me.type === 'bomber'
    const speed = Math.hypot(me.vx, me.vy)
    const dist = f => Math.hypot(f.x - me.x, f.y - me.y)
    const aim = f => Math.atan2(f.x - me.x, me.y - f.y)
    const bearing = f => wrapAngle(aim(f) - me.yaw)
    const gap = dist(core)

    if (boss.action === 'lock' && last !== 'lock' && boss.cover < 0 && random() < 0.68 + aptitude * 0.31) {
      dodge = t + boss.left + 0.35
      jink = Math.sign(bearing(core)) || 1
    }
    last = boss.action
    if (scene.threat < reaction && t >= roll) {
      scene.roll()
      roll = t + (0.95 + random() * 0.57) * rollGap / 100
    }
    const exposed = boss.action === 'vent' || (boss.phase === 3 && ['track', 'lock'].includes(boss.action))
    let target = core, best = Infinity
    for (const f of foes) {
      if (f.state) continue
      let weight = dist(f) + Math.abs(bearing(f)) * 235 - (current === f.slot ? 160 : 0)
      if (f === core) weight -= exposed ? 650 : 140
      if (f.type === 'emitter') weight += boss.phase === 1 || bomber ? 450 : -100
      if (f.type === 'beast') weight += boss.active < 3 ? 285 : -90
      if (weight < best) {
        target = f
        best = weight
      }
    }
    current = target.slot
    if (boss.selected !== current) designate(scene, current)
    if (bomber) {
      const marker = scene.bombSight
      if (!scene.ammo.bombTime && marker && marker.slot >= 0 && random() < 0.62 + 0.3 * aptitude) scene.missile()
    } else if (scene.counterOpen || (locked && lock === current && t >= launch)) {
      scene.missile()
      launch = t + 0.53 + random() * 0.49
    }

    const d = dist(target)
    const pullUp = gap < 90 + speed * 0.73 && Math.abs(bearing(core)) < 1.31
    if (t >= extend && (pullUp || (d < 65 + speed * 0.6 && Math.abs(bearing(target)) < 1.4))) {
      extend = t + (bomber ? 5.4 : 3.4) + approach
      heading = me.yaw
    }
    const leaving = t < extend
    const evading = t < dodge && Math.abs(Math.sin(bearing(core))) < 0.68
    const lead = clamp(d / CANNON_SPEED, 0, 0.92)
    const x = target.x + target.vx * lead - me.x, y = target.y + target.vy * lead - me.y
    const yaw = wrapAngle((leaving ? heading : Math.atan2(x, -y)) - me.yaw)
    const noise = Math.sin(t * 0.82 + drift) * error
    const pulse = (boss.action === 'beam' && boss.cover < 0 || boss.wave >= 0 && !boss.wavePassed) &&
      aptitude > 0.25 && me.z < boss.safeHeight + core.z - 28
    const opening = leaving || evading || pulse
    const shooting = !opening && d < 622 && Math.abs(yaw) < 0.13
    const scale = shooting ? 2.3 : 1
    let pitch = Math.atan2(me.z - target.z, Math.max(75, d))
    if (pulse) pitch = me.z < boss.safeHeight + core.z - 25 ? -0.59 : 0
    else if (opening) pitch = me.z < core.z + 110 ? -0.33 : 0
    else if (d > 650 || Math.abs(yaw) > 1.1) pitch = clamp((me.z - core.z - 75) / 150, -0.23, 0.23)
    const turn = evading ? -jink : (yaw * 2.6 + noise) * scale
    const climb = clamp((pitch * (pitch < 0 ? 0.72 : 1.52) + noise * 0.65) * scale, -0.84, 0.78)
    scene.setFire(shooting)
    scene.setKeys(turn, climb, evading || (d > 840 && !leaving))
  }
}
