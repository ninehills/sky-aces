import { addOctave, mulberry32 } from '../eject/noise.js'
import { clamp } from '../eject/math.js'

function createVapor() {
  const random = mulberry32(35719)
  const field = new Float32Array(256 * 256)
  addOctave(field, 256, 32, 0.46, random)
  addOctave(field, 256, 16, 0.26, random)
  addOctave(field, 256, 8, 0.16, random)
  addOctave(field, 256, 4, 0.08, random)
  addOctave(field, 256, 2, 0.04, random)
  return Uint8Array.from(field, x => Math.round(255 * x))
}

export const vaporField = createVapor()

export function visibility(air, dt) {
  air.core += (air.mist - air.core) * (1 - Math.exp(-dt * (air.mist > air.core ? 22 : 8)))
  if (air.core < 0.001) air.core = 0
  const t = clamp((air.core - 0.23) / 0.49, 0, 1)
  air.whiteout = t * t * (3 - 2 * t)
  air.obscured = air.whiteout >= 0.62
}

export function vaporMotion(air, cam, yaw, speed) {
  const v = air.motion
  const phase = (v.shift += Math.max(speed, 25) * (air.tick - v.time) * 0.011) % 1
  v.time = air.tick
  v.x = 512 * yaw / Math.PI + (cam.alt - air.y) * 0.09
  v.y = cam.alt * 0.22 + air.tick * 7
  v.phase = phase
  v.weight = Math.sin(phase * Math.PI) ** 2
}

export function vaporTone(x, y, motion) {
  const first = 1.6 - motion.phase
  const second = motion.phase < 0.5 ? first - 0.5 : first + 0.5
  const a = vaporField[((Math.floor(motion.y + y * first) & 255) << 8) | (Math.floor(motion.x + x * first) & 255)]
  const b = vaporField[((Math.floor(motion.y + y * second) & 255) << 8) | (Math.floor(motion.x + x * second) & 255)]
  return Math.round((b + (a - b) * motion.weight - 126 - y * 0.5) * 0.046)
}
