import { pack } from '../palette.js'
import { aircraftPlan } from '../airframes.js'
import { axes } from './kinematics.js'
import { wingtips } from './flight-effects.js'
import { clamp } from './math.js'
import { blend } from './pixels.js'

const TAU = Math.PI * 2
const white = pack(255, 255, 222)
const gold = pack(255, 215, 45)
const amber = pack(255, 137, 24)
const orange = pack(255, 98, 51)
const mint = pack(76, 255, 142)
const dark = pack(3, 78, 52)
const cyan = pack(74, 246, 255)
const blue = pack(60, 146, 255)
const violet = pack(185, 133, 255)
const pulseColors = { super: gold, clear: orange, shock: amber, jam: violet, supply: mint, afterburn: orange, salvo: amber, shield: cyan, immune: gold }

export const HEAVY_TRACER = [white, orange]
export const RAPID_TRACER = [white, gold]

function dot({ fb, W, H }, x, y, color, alpha) {
  x = Math.round(x)
  y = Math.round(y)
  if (x < 0 || y < 0 || x >= W || y >= H || alpha <= 0) return
  const i = y * W + x
  fb[i] = alpha >= 1 ? color : blend(fb[i], color, Math.round(256 * alpha))
}

function star(frame, x, y, size, color, fade) {
  for (let i = -size; i <= size; i++) {
    const alpha = fade * (1 - Math.abs(i) / (size + 1))
    dot(frame, x + i, y, color, alpha)
    dot(frame, x, y + i, color, alpha)
  }
  dot(frame, x, y, white, fade)
}

function crosses(frame, x, y, radius, age, amount, fade) {
  const n = Math.min(7, 2 + amount)
  for (let i = 0; i < n; i++) {
    const t = age - i * 0.095
    if (t < 0 || t >= 1.2) continue
    const a = fade * Math.min(1, 0.5 + t * 6, (1.2 - t) * 3)
    const size = i % 3 === 0 ? 3 : 2
    const cx = Math.round(x + radius * ((i % 2 ? -1 : 1) * (0.4 + (i % 3) * 0.21) + Math.sin(5 * t + i) * 0.09))
    const cy = Math.round(y - 2 - (15 + Math.min(20, radius * 0.4)) * t - i % 3 * 3)
    for (let u = -size - 1; u <= size + 1; u++) {
      for (let v = -size - 1; v <= size + 1; v++) {
        const long = Math.max(Math.abs(u), Math.abs(v))
        const short = Math.min(Math.abs(u), Math.abs(v))
        if (short > size - 1) continue
        const edge = long > size || short === size - 1
        dot(frame, cx + u, cy + v, edge ? dark : v === -size || (v === -size + 2 && u < 0) ? white : mint, a)
      }
    }
  }
}

function arc(frame, x, y, rx, ry, start, length, color, alpha) {
  const steps = Math.max(1, Math.ceil(Math.max(rx, ry) * length * 1.1))
  for (let i = 0; i <= steps; i++) {
    const theta = start + length * i / steps
    dot(frame, x + rx * Math.cos(theta), y + ry * Math.sin(theta), color, alpha)
  }
}

function shield(frame, x, y, rx, ry, time, fade, hit) {
  const pulse = 0.5 + Math.sin(time * 4.4) * 0.5
  const span = Math.ceil(rx + 3)
  for (let i = -span; i <= span; i++) {
    const h = ry * Math.sqrt(Math.max(0, 1 - (i / (rx + 3)) ** 2))
    for (let j = -Math.ceil(h); j <= h; j++) {
      const r2 = (i / rx) ** 2 + (j / ry) ** 2
      const rim = Math.abs(r2 - 1) * Math.min(rx, ry)
      if (rim > 5 && r2 > 1) continue
      const glow = Math.max(0, 1 - rim / 5)
      const a = (0.045 + 0.1 * pulse + hit * 0.3) * r2 * r2 + glow * 0.45
      if (a > 0.025) dot(frame, x + i, y + j, rim < 1 ? gold : amber, a * fade)
    }
  }
  arc(frame, x, y, rx, ry, 0, TAU, gold, fade * (0.88 + pulse * 0.12))
  for (let i = 0; i < 4; i++) {
    const angle = i * TAU / 4 + time * 0.8
    arc(frame, x, y, rx - 1, ry - 1, angle, 0.38, white, fade)
    arc(frame, x, y, rx + 3, ry + 3, angle + 0.35, 0.17, gold, fade * 0.85)
    star(frame, x + Math.cos(angle) * rx, y + Math.sin(angle) * ry, 2 + (i & 1), gold, fade)
  }
}

export function createRewardEffects(has) {
  let healAge = Infinity
  let amount = 0
  let age = Infinity
  let burst = null
  let impact = Infinity

  function activate(id) {
    if (burst === 'super' && age < 1.5) return
    burst = id
    age = 0
  }

  function heal(gain) {
    amount = gain
    healAge = 0
  }

  function reset() {
    healAge = age = impact = Infinity
    burst = null
  }

  function step(dt) {
    healAge += dt
    age += dt
    impact += dt
  }

  function draw(frame, jet, sc, time, fade) {
    const boost = has('speed') || has('agility') || has('afterburn')
    const attack = has('power') || has('rapid') || has('spread')
    const protection = has('immune') || has('armor') || has('shield')
    if (!boost && !attack && !protection && age > 1.6 && healAge > 1.9 && !has('jam')) return
    const center = frame.screenPoint(jet)
    if (!center || jet.away || fade < 0.08) return
    const { x, y } = center
    const ax = axes(jet)
    const pos = (a, b, h) => frame.screenPoint({
      x: jet.x + sc * (ax.rx * a + ax.fx * b + ax.ux * h),
      y: jet.y + sc * (ax.ry * a + ax.fy * b + ax.uy * h),
      z: jet.z + sc * (ax.rz * a + ax.fz * b + ax.uz * h),
    })
    const [wing, offset, height] = wingtips[jet.type]
    const plan = aircraftPlan(jet.type)
    const wings = [pos(-wing, offset, height), pos(wing, offset, height)]
    const extent = [...wings, pos(0, plan.pivot, 0), pos(0, plan.pivot - plan.h, 5)].filter(Boolean)
    const rx = clamp(Math.max(...extent.map(p => Math.abs(x - p.x))) * 1.18 + 5, 12, frame.frameW * 0.55)
    const ry = clamp(Math.max(center.scale * sc * 12, ...extent.map(p => Math.abs(y - p.y))) * 1.16 + 5, 10, frame.frameH * 0.49)
    if (has('immune')) shield(frame, x, y, rx, ry, time, fade, Math.max(0, 1 - impact * 4))
    else if (protection) {
      for (let i = 0; i < 8; i++) {
        const angle = i * TAU / 8 + 0.15 + Math.sin(time * 1.6) * 0.07
        arc(frame, x, y, rx, ry, angle, 0.46, has('shield') ? cyan : blue, fade)
        arc(frame, x, y, rx - 1, ry - 1, angle + 0.1, 0.25, white, fade * (0.42 + Math.max(0, 0.55 - impact * 2)))
      }
    }
    if (boost || attack) {
      for (const [i, tip] of wings.entries()) {
        if (!tip) continue
        const sign = i ? 1 : -1
        if (boost) {
          const tint = has('afterburn') ? orange : has('speed') ? cyan : violet
          for (let n = 0; n < 5; n++) {
            const t = (time * 1.75 + n * 0.2) % 1
            const end = pos((wing + t * 3) * sign, offset - 36 * t, height)
            if (end) star(frame, end.x, end.y, n % 2 + 1, tint, fade * (1 - t))
          }
        }
        if (attack) {
          const tint = has('power') ? orange : gold
          star(frame, tip.x, tip.y, 2 + (Math.floor(time * 10 + i) % 3), tint, fade)
          const spot = pos((wing - 2) * sign, offset - 2, height + 1)
          if (spot) dot(frame, spot.x, spot.y, tint, fade)
        }
      }
    }
    if (has('jam') && !has('immune')) {
      const t = (time * 0.75) % 1
      for (const a of [-0.45, Math.PI - 0.45]) arc(frame, x, y, rx + 16 * t, ry, a, 0.9, violet, fade * (1 - t))
    }
    const full = burst === 'super'
    const t = age / (full ? 1.55 : 0.72)
    if (t < 1 && pulseColors[burst]) {
      const radius = Math.min(frame.frameW, frame.frameH) * t * (full ? 0.6 : 0.22)
      const color = pulseColors[burst]
      arc(frame, x, y, rx * 0.7 + radius, ry * 0.7 + radius, 0, TAU, color, (1 - t) * fade)
      if (full) {
        for (let i = 0; i < 32; i++) {
          const a = i * TAU / 32
          const length = radius * (0.53 + (i * 7 % 11) / 20)
          star(frame, x + Math.cos(a) * (rx + length), y + Math.sin(a) * (ry + length), i % 3 + 1, i % 2 ? gold : cyan, fade * (1 - t))
        }
      }
    }
    if (healAge < 1.9) crosses(frame, x, y - ry * 0.42, rx, healAge, amount, fade)
  }

  function cockpit(frame, time, fade) {
    const { W, H } = frame
    const glow = (0.68 + Math.sin(time * 4) * 0.13) * fade
    if (has('immune') || has('shield') || has('armor')) {
      for (const offset of [0, Math.PI]) {
        arc(frame, W * 0.5, H * 0.37, W * 0.33, H * 0.3, offset - 0.73, 1.46, has('immune') ? gold : cyan, glow)
      }
    }
    if (healAge < 1.9) crosses(frame, W * 0.5, H * 0.47, W * 0.29, healAge, amount, fade)
  }

  return {
    step, activate, heal, reset, draw, cockpit,
    hit() { impact = 0 },
    get onGlass() { return healAge < 1.9 || has('immune') || has('shield') || has('armor') },
  }
}
