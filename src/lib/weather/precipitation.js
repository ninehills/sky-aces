import { pack } from '../palette.js'
import { blend } from '../eject/pixels.js'
import { mulberry32 } from '../eject/noise.js'

const white = pack(245, 250, 255)
const rain = pack(181, 219, 248)
const shade = pack(31, 54, 92)
const random = mulberry32(8773)
const drops = Array.from({ length: 1250 }, () => ({
  x: random() - 0.5, y: random() - 0.5, start: random(), size: random(), spin: random() - 0.5,
}))

function streak(fb, w, h, x, y, dx, dy, k) {
  const n = Math.ceil(Math.max(Math.abs(dx), Math.abs(dy), 1))
  for (let i = 0; i <= n; i++) {
    const t = i / n
    const u = Math.round(x + dx * t), v = Math.round(y + dy * t)
    if (u < 0 || v < 0 || u >= w || v >= h) continue
    const index = v * w + u
    fb[index] = blend(fb[index], rain, Math.round(k * (0.4 + t * 0.6)))
  }
}

function bead(fb, w, height, x, y, size, strength) {
  if (x < 2 || x >= w - 2 || y < 2 || y >= height - 2) return
  const at = x + y * w
  fb[at] = blend(fb[at], white, strength)
  fb[at + w] = blend(fb[at + w], shade, strength * 0.7)
  if (size < 0.65) return
  const side = x < (w >> 1) ? -1 : 1
  fb[at + side] = blend(fb[at + side], rain, strength * 0.55)
  fb[at + side + w] = blend(fb[at + side + w], shade, strength * 0.43)
  fb[at - side + w] = blend(fb[at - side + w], white, strength * 0.4)
}

export function drawRain(fb, w, h, air, speed, yaw, roll, forward, cockpit) {
  const amount = air.rainHere
  if (amount < 0.015) return
  const count = Math.min(drops.length, Math.round(w * h * amount / 455))
  const sn = Math.sin(roll), cs = Math.cos(roll)
  const wind = (air.vx * Math.cos(yaw) - air.vy * Math.sin(yaw)) / 96
  const climb = 0.3 + 0.35 * forward
  const dx = wind * cs + sn * climb
  const dy = climb * cs - sn * wind
  const flow = (0.33 + Math.min(1.5, speed / 215)) * forward
  const strength = (1 - air.whiteout * 0.64) * (0.46 + amount * 0.54)
  for (let i = 0; i < count; i++) {
    const p = drops[i]
    const t = (p.start + air.tick * (1.8 + 1.85 * p.size)) % 1
    const z = t - 0.5
    const u = p.x * 1.27, v = p.y * 1.42
    const vx = u * flow + dx, vy = v * flow + dy
    const x = w * (0.5 + u + z * vx), y = h * (0.46 + v + z * vy)
    if (x < -26 || x > w + 26 || y < -26 || y > h + 26) continue
    const length = (0.009 + 0.025 * p.size) * (1 + 0.36 * air.gustHere)
    const k = strength * (48 + p.size * 105) * Math.min(1, 7 * t, (1 - t) * 5)
    streak(fb, w, h, x, y, w * vx * length, h * vy * length, k)
  }
  if (cockpit < 0.05) return
  const beads = Math.min(195, Math.ceil(w * h * amount / 1490))
  for (let i = 0; i < beads; i++) {
    const p = drops[drops.length - 1 - i]
    const t = (p.start + air.tick * (0.84 + p.size * 0.57)) % 1
    const slide = t * t * (0.16 + 0.21 * flow)
    const x = Math.round(w * (0.5 + p.x * (1 + slide) + p.spin * 0.008 * t))
    const y = Math.round(h * (0.36 + p.y * 0.75 - slide * (0.32 + p.size * 0.48)))
    if (Math.abs(x / w - 0.5) + Math.abs(y / h - 0.45) < 0.12) continue
    bead(fb, w, h, x, y, p.size, (84 + 89 * p.size) * cockpit * Math.min(t * 9, 1, (1 - t) * 3.2))
  }
}
