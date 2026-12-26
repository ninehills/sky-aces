import { byType } from '../aircraft.js'
import { MISSILE_RANGE } from '../gunnery.js'
import { hash8 } from './math.js'

export const RETURN_DISTANCE = MISSILE_RANGE + 1320

function approach(f, first, me, foes, n) {
  const lane = (f.slot & 1 ? -1 : 1) * Math.ceil(f.slot / 2)
  const bomber = f.type === 'bomber'
  const offset = first ? lane * 0.49 + (hash8(n + 5) / 255 - 0.5) * 0.23 : (hash8(n + 5) / 255 - 0.5) * 3.7
  for (let attempt = 0; ; attempt++) {
    const bearing = offset + attempt * 2.399963
    const angle = me.yaw + (bomber ? Math.sin(bearing) * 0.33 : bearing)
    const distance = MISSILE_RANGE + 156 + (hash8(n + 11 + attempt) / 255) * 278
    const x = me.x + Math.sin(angle) * distance
    const y = me.y - Math.cos(angle) * distance
    if (attempt < 24 && foes.some(o => o !== f && !o.state && (o.j.x - x) ** 2 + (o.j.y - y) ** 2 < 170 ** 2)) continue
    const time = distance / (byType[f.type].speed + Math.hypot(me.vx, me.vy))
    const aim = Math.min(time * 0.66, 7)
    return { x, y, yaw: Math.atan2(me.x + me.vx * aim - x, y - me.y - me.vy * aim) }
  }
}

function drillRoute(me, drill, n) {
  const back = drill === 'attack'
  const angle = me.yaw + (back ? Math.PI + (hash8(n + 5) / 255 - 0.5) * 0.4 : (hash8(n + 5) > 127 ? 0.58 : -0.58))
  const distance = back ? 600 : 640
  return { x: me.x + Math.sin(angle) * distance, y: me.y - Math.cos(angle) * distance, yaw: me.yaw }
}

export function deploy(f, first, me, foes, p, time, drill, groundAt) {
  const n = f.slot * 37 + Math.floor(time * 10) * 3 + (drill ? 0 : Math.imul(p.ingressSeed ?? p.seed, 157))
  const { x, y, yaw } = drill ? drillRoute(me, drill, n) : approach(f, first, me, foes, n)
  const height = f.type === 'bomber' ? 16 + 12 * Math.sin(f.wob) : (hash8(n + 17) / 255 - 0.5) * 50
  const v = p.speed * byType[f.type].speed / byType.fighter.speed
  const j = f.j
  j.x = x
  j.y = y
  j.z = Math.max(groundAt(x, y) + 44, me.z + (drill ? 0 : height))
  j.yaw = yaw
  j.vx = Math.sin(yaw) * v
  j.vy = -Math.cos(yaw) * v
  f.vz = 0
}
