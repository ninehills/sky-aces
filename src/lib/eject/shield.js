import { pack } from '../palette.js'
import { BAYER, blend } from './pixels.js'
import { clamp } from './math.js'

const pearl = pack(255, 255, 231)
const sunlight = pack(255, 249, 159)
const gold = pack(255, 219, 49)
const honey = pack(255, 176, 25)
const amber = pack(231, 109, 16)

export function drawBarrier(frame, center, radius, light, fade, impact, bearing) {
  const { W, H, fb, vCos, vSin } = frame
  const cx = Math.round(center.x), cy = Math.round(center.y)
  const r = Math.round(radius)
  const inv = 1 / r
  const sun = (light.sunY * vSin - light.sunX * vCos) * light.visibility
  const lx = clamp(-0.42 + sun * 0.46, -0.81, 0.58)
  const ly = -Math.sqrt(1 - lx * lx)
  const sheen = 0.78 + 0.22 * light.visibility
  const flash = Math.max(0, 1 - impact / 0.46)
  const wave = flash ? Math.cos(impact * 6.8) : 0
  const dx = Math.sin(bearing) * vCos + Math.cos(bearing) * vSin
  const dy = Math.sin(bearing) * vSin - Math.cos(bearing) * vCos
  if (frame.barrier) return frame.barrier([cx, cy, r, fade, lx, ly, sheen, 0, dx, dy, wave, flash])
  const lo = Math.max(-r, -cy), hi = Math.min(r, H - 1 - cy)
  for (let j = lo; j <= hi; j++) {
    const ny = j * inv
    const span = Math.floor(Math.sqrt(r * r - j * j))
    const stop = Math.min(span, W - 1 - cx)
    const start = Math.max(-span, -cx)
    const row = (cy + j) * W + cx
    for (let i = start; i <= stop; i++) {
      const nx = i * inv
      const nz = Math.sqrt(Math.max(0, 1 - nx * nx - ny * ny))
      const rim = 1 - nz
      const dither = (BAYER[(i & 3) + (j & 3) * 4] - 7.5) * 0.003
      const key = nx * lx + ny * ly
      const side = nx * ly - ny * lx
      const reflection = key * 0.73 + nz * 0.683 - side * side * 0.36 + dither * 0.25
      const shade = key + dither
      let tint = shade > 0.3 ? gold : shade > -0.45 ? honey : amber
      let alpha = 0.045 + 0.09 * Math.max(0, shade) + rim * (0.18 + rim * 0.63)
      if (shade > 0.7 && nz < 0.5 + dither) {
        tint = sunlight
        alpha += 0.15
      }
      if (reflection > 0.945) {
        tint = reflection > 0.982 ? pearl : sunlight
        alpha += (reflection > 0.982 ? 0.64 : 0.23) * sheen
      } else if ((side + 0.39) ** 2 + (key - 0.69) ** 2 < 0.0037) {
        tint = pearl
        alpha = 0.86
      } else if (shade < -0.44 && Math.abs(nz - 0.38 - side * 0.1) < 0.055 + dither) {
        tint = gold
        alpha += 0.29
      }
      if (nz < 0.21 + dither) {
        tint = shade > 0.27 ? pearl : shade > -0.65 ? gold : honey
        alpha = 0.88 + 0.1 * key
      }
      if (flash) {
        const dot = (nx * dx + ny * dy) * 0.88 + nz * 0.475
        const crest = Math.max(0, 1 - Math.abs(dot - wave) * 8)
        const energy = flash * (crest * 0.84 + Math.max(0, dot - 0.68) * 2.4)
        if (energy > 0.08) {
          tint = energy > 0.45 ? pearl : sunlight
          alpha += energy
        }
      }
      const k = Math.min(256, Math.round((alpha + dither) * 16) * 16) * fade
      if (k > 0) fb[row + i] = blend(fb[row + i], tint, k | 0)
    }
  }
}

export function cockpitBarrier({ W, H, fb, visor }, fade, impact) {
  const bright = Math.max(0, 1 - impact * 2.2)
  if (visor) return visor(fade, bright)
  const bottom = Math.round(H * 0.73)
  for (let y = 0; y < bottom; y++) {
    const curve = Math.max(0, 1 - y / (H * 0.46))
    const span = Math.round(W * (0.055 + 0.15 * curve * curve + 0.015 * bright))
    const glow = fade * Math.min(1, (bottom - y) / (H * 0.24)) * (0.32 + 0.3 * bright)
    for (let x = 0; x < span; x++) {
      const t = x / span
      const shine = t > 0.43 && t < 0.57 && curve > 0.37
      const k = Math.round(glow * (shine ? 1 : 1 - t) * 12) * 20
      const at = y * W
      fb[at + x] = blend(fb[at + x], shine ? pearl : gold, k)
      fb[at + W - 1 - x] = blend(fb[at + W - 1 - x], shine ? sunlight : honey, k)
    }
  }
}
