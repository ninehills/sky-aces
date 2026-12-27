import { pack } from '../palette.js'
import { clamp } from '../eject/math.js'

const amber = pack(255, 192, 65)
const highlight = pack(255, 248, 176)
const down = pack(255, 83, 49)
const cyan = pack(101, 251, 246)
const navy = pack(5, 17, 36)
const front = -1e9
const digits = [
  [2,6,2,2,7], [7,1,7,4,7], [7,1,7,1,7], [5,5,7,1,1], [7,4,7,1,7], [7,4,7,5,7],
]

export function markStructure(frame, target, x, y, size, selected, time) {
  const { box, thread } = frame
  const core = target.type === 'carrier' || target.type === 'zhulong'
  const color = time - target.hitAt < 0.13 ? highlight : core ? down : selected ? cyan : amber
  const r = clamp(size + 2, 7, 32)
  const w = core ? 27 : 15
  const top = y - r - 5
  const left = x - (w >> 1)
  box(left - 1, top - 1, left + w + 1, top + 3, navy, front)
  box(left, top, left + Math.ceil(w * target.hp / target.hpMax), top + 2, color, front)
  if (!core) {
    const sprite = digits[target.slot]
    const xx = left - 6
    box(xx - 1, top - 2, xx + 4, top + 5, navy, front)
    for (let v = 0; v < 5; v++) for (let u = 0; u < 3; u++) {
      if (sprite[v] & (4 >> u)) box(xx + u, top + v - 1, xx + u + 1, top + v, color, front)
    }
  }
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
    const len = Math.max(3, Math.floor(r * 0.4))
    const a = x + sx * r
    const b = y + sy * r
    thread(a, y + sy, a - sx * len, y + sy * (len + 1), navy, front, 230)
    thread(a, y, a - sx * len, y + sy * len, color, front, 256)
    thread(x, b + sy, x + sx * len, b - sy * (len - 1), navy, front, 230)
    thread(x, b, x + sx * len, b - sy * len, color, front, 256)
  }
}
