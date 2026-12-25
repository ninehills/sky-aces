import { clamp, hash8 } from './math.js'

const mounts = {
  fighter:     { engine: 2, aft: -16, wing: 10, chord: -5, z: 0, width: 1 },
  interceptor: { engine: 4, aft: -24, wing: 13, chord: -8, z: 0, width: 1.25 },
  bomber:      { engine: 13, aft: -2, wing: 28, chord: 3, z: 1, width: 1.6 },
}

export function createCondition() {
  return { loss: 0, grade: 0, thrust: 1, turn: 1, climb: 1, smokeAt: 0, sparkAt: 0 }
}

export function condition(state, hp, max, side) {
  const loss = clamp(1 - hp / max, 0, 1)
  if (loss === state.loss) return
  state.loss = loss
  const load = clamp((loss - 0.12) / 0.73, 0, 1)
  state.thrust = 1 - load * 0.10
  state.turn = 1 - load * 0.13
  state.climb = 1 - load * 0.12
  const direction = Math.sign(state.grade) || side
  state.grade = direction * (loss < 0.02 ? 0 : loss < 0.45 ? 1 : loss < 0.72 ? 2 : 3)
}

export function scarMap(type, x, y) {
  const { engine, aft, wing, chord, width } = mounts[type]
  const mask = new Uint8Array(x.length)
  for (let i = 0; i < x.length; i++) {
    const a = Math.abs(x[i]), b = y[i]
    const seed = hash8(i * 173 + Math.floor(a * 13 - b * 7))
    const distance = Math.min(
      Math.hypot(a - wing, (b - chord) * 0.8),
      Math.hypot((a - engine) * 1.3, (b - aft) * 0.56) + 0.4 * width,
    ) / width + seed * 0.0064
    if (distance > 4.7) continue
    const stage = distance < 2.2 ? 1 : distance < 3.4 ? 2 : 3
    const tone = seed < 32 ? 3 : distance < 1.9 ? 0 : seed > 165 ? 2 : 1
    mask[i] = stage * 4 + tone
  }
  return mask
}

export function scarInk(ink, mask, x, grade) {
  if (!mask || grade * x <= 0 || (mask >> 2) > Math.abs(grade)) return ink
  return 56 + (mask & 3)
}

export function damageTrail(j, type, ax, time, scale, addSmoke, addDebris) {
  const d = j.condition
  const { engine, aft, z } = mounts[type]
  const side = Math.sign(d.grade)
  const a = side * engine * scale, b = aft * scale, h = z * scale
  const px = j.x + a * ax.rx + b * ax.fx + h * ax.ux
  const py = j.y + a * ax.ry + b * ax.fy + h * ax.uy
  const pz = j.z + a * ax.rz + b * ax.fz + h * ax.uz
  const severe = Math.abs(d.grade) === 3
  const seed = hash8(Math.floor(time * 71) + 17 * side)
  if (time >= d.smokeAt) {
    d.smokeAt = time + (severe ? 0.04 : 0.077) * (0.86 + seed / 700)
    addSmoke(px, py, pz, (1 + d.loss * 1.55) * scale, 0, 0, 0.27 + 0.46 * d.loss, 0.63 + 0.66 * d.loss, 2)
  }
  if (severe && time >= d.sparkAt) {
    d.sparkAt = time + 0.11 + seed * 0.0016
    addDebris(px, py, pz, j.vx * 0.48 + ax.rx * side * 8, j.vy * 0.48 + ax.ry * side * 8, seed * 0.1 - 2, 4)
  }
}
