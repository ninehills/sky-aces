import { hash8 } from '../src/lib/eject/math.js'
import { deploy } from '../src/lib/eject/ingress.js'
import { createScene } from '../src/lib/eject/scene.js'

function closeFormation(f, first, me, foes, settings, time, drill, groundAt) {
  if (drill) return deploy(f, first, me, foes, settings, time, drill, groundAt)
  const n = f.slot * 37 + Math.floor(time * 10) * 3
  let angle = me.yaw + (hash8(n + 5) / 255 - 0.5) * (first ? 2 : 5.4)
  let distance = (first ? 360 : 640) + hash8(n + 11) / 255 * 260
  if (!first) {
    for (let i = 0; i < 8; i++) {
      const x = me.x + Math.sin(angle) * distance, y = me.y - Math.cos(angle) * distance
      if (!foes.some(o => o !== f && !o.state && (o.j.x - x) ** 2 + (o.j.y - y) ** 2 < 62 ** 2)) break
      angle += 2.399963
      distance = 650 + (distance + 127) % 350
    }
  }
  const j = f.j
  j.x = me.x + Math.sin(angle) * distance
  j.y = me.y - Math.cos(angle) * distance
  j.z = Math.max(groundAt(j.x, j.y) + 40, me.z + (hash8(n + 17) / 255 - 0.5) * 50)
  j.yaw = me.yaw + (hash8(n + 23) / 255 - 0.5) * 2.4
  if (f.type === 'bomber') {
    j.z = Math.max(groundAt(j.x, j.y) + 44, me.z + 16 + 12 * Math.sin(f.wob))
    j.yaw = me.yaw + (f.wob % 2 < 1 ? -0.45 : 0.45)
  }
  if (f.type === 'interceptor') j.yaw += Math.PI * 0.8
}

export function dogfight(params, reward, aircraft, map) {
  return createScene(params, reward, aircraft, map, closeFormation)
}
