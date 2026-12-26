import { pack } from '../palette.js'
import { BARREL_LENGTH, byType } from '../aircraft.js'
import { drawBarrier, cockpitBarrier } from './shield.js'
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
const pulseColors = { super: gold, shock: amber, jam: violet, supply: mint, afterburn: orange, salvo: amber }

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

function plates(frame, x, y, rx, ry, extra, armor, flash, fade) {
  const size = clamp(Math.round(ry * 0.16), 3, 7)
  for (let i = 0; i < 4; i++) {
    const side = i % 2 ? 1 : -1
    const above = i < 2 ? -1 : 1
    const thickness = armor ? 4 : 3
    if (!armor && extra <= i) continue
    for (let v = 1; v <= size * 2; v++) {
      const rim = rx - Math.floor(v * v / (size * 2.7))
      for (let u = 0; u < thickness; u++) {
        const lit = v === 1 || u === 0 || flash > 0.7
        const reinforced = armor && u === thickness - 1
        const color = lit ? white : extra > i && !reinforced ? cyan : blue
        dot(frame, x + (rim - u) * side, y + above * v, color, fade * (lit ? 0.9 : 0.65))
      }
    }
  }
}

function streak(frame, from, to, color, alpha) {
  if (!from || !to) return
  const dx = to.x - from.x, dy = to.y - from.y
  const length = Math.max(1, Math.ceil(Math.max(Math.abs(dx), Math.abs(dy))))
  for (let n = 0; n < length; n++) {
    const t = n / length
    dot(frame, from.x + dx * t, from.y + dy * t, n === 0 ? white : color, alpha * (1 - t))
  }
}

export function createRewardEffects(bonuses) {
  const { has } = bonuses
  let bearing = 0
  let healAge = Infinity
  let amount = 0
  let age = Infinity
  let promotionAge = Infinity, grade = 0, strength = 0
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
    healAge = age = impact = promotionAge = Infinity
    burst = null
  }

  function step(dt) {
    healAge += dt
    age += dt
    impact += dt
    promotionAge += dt
  }

  function promotion(frame, x, y, rx, ry, fade) {
    const t = promotionAge / 1.38
    const spread = 1 - (1 - t) ** 3
    const reach = Math.min(frame.W, frame.H) * 0.26
    const alpha = (1 - t) * fade * strength
    const tint = grade >= 8 ? amber : cyan
    const width = rx + reach * spread
    const height = ry + reach * 0.55 * spread
    for (const side of [-1, 1]) {
      const start = side === 1 ? -0.84 : Math.PI - 0.84
      arc(frame, x, y, width, height, start, 1.68, gold, alpha)
      arc(frame, x, y, width * 1.12, height * 1.09, start + 0.33, 1.02, tint, alpha * 0.8)
      for (let i = 0; i < 9 + grade; i++) {
        const a = i * 1.73
        const u = x + side * (rx * 0.68 + reach * (0.23 + (i * 19 % 11) * 0.1) * spread)
        const v = y + Math.cos(a) * height * 0.76 - spread * (i % 4 + 1) * 3
        const color = i % 2 ? gold : tint
        star(frame, u, v, 1 + i % 3, color, alpha * (0.8 + 0.2 * Math.sin(a + t * 28)))
        streak(frame, { x: u, y: v }, { x: u - side * (1 - t) * 13, y: v + 3 }, color, alpha)
      }
    }
  }

  function draw(frame, jet, sc, time, fade, light) {
    const boost = has('speed') || has('agility') || has('afterburn')
    const attack = has('power') || has('rapid') || has('spread') || has('precision')
    const protection = has('immune') || has('armor') || has('shield')
    if (!boost && !attack && !protection && age > 1.6 && promotionAge >= 1.38 && healAge > 1.9 && !has('jam')) return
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
    if (has('immune')) {
      const span = Math.max(wing * center.scale * sc, ...extent.map(p => Math.hypot(x - p.x, y - p.y)))
      const radius = clamp(span * 1.12 + 4, 12, Math.max(frame.frameW, frame.frameH) * 0.52)
      drawBarrier(frame, center, radius, light, fade, impact, bearing)
    } else if (protection) {
      plates(frame, x, y, rx, ry, bonuses.hud.extra, has('armor'), 1 - impact * 2.6, fade)
    }
    if (boost) {
      for (const side of [-1, 1]) {
        const hot = has('afterburn')
        const color = hot ? orange : has('speed') ? cyan : violet
        for (let n = 0; n < 3; n++) {
          const t = (time * 1.85 + n / 3) % 1
          const trail = k => pos((wing + 2 + (has('agility') ? k * 10 : 0)) * side, offset - 36 * k, height)
          streak(frame, trail(t), trail(t + 0.33), color, fade * (1 - t))
        }
      }
    }
    if (attack) {
      const gun = byType[jet.type].gun
      const tint = has('power') ? orange : has('rapid') ? gold : cyan
      const signal = (x, y, z) => {
        const start = pos(x, y, z)
        if (!start) return
        if (has('power')) star(frame, start.x, start.y, 2, orange, fade * 0.9)
        if (has('spread')) {
          for (const side of [-1, 1]) streak(frame, start, pos(x + side * 4, y + 8, z), tint, fade)
        }
        if (has('rapid') || has('precision')) {
          const lead = has('rapid') ? (time * 7 % 1) * 8 : 2
          streak(frame, pos(x, y + lead, z), pos(x, y + lead + 7, z), tint, fade * 0.9)
        }
      }
      if (jet.turrets.length) {
        for (const { mount } of jet.turrets) {
          if (mount.forward) signal(mount.x, mount.y + BARREL_LENGTH, mount.z)
        }
      } else {
        signal(gun.x, gun.y, gun.z)
        if (gun.x) signal(-gun.x, gun.y, gun.z)
      }
    }
    if (has('jam')) {
      for (let i = 0; i < 2; i++) {
        const t = (time * 0.8 + i * 0.5) % 1
        for (const a of [-0.48, Math.PI - 0.48]) arc(frame, x, y, rx + 23 * t, ry + 15 * t, a, 0.96, violet, fade * (1 - t))
      }
    }
    if (promotionAge < 1.38) promotion(frame, x, y, rx, ry, fade)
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

  function cockpit(frame, fade) {
    const { W, H } = frame
    if (has('immune')) cockpitBarrier(frame, fade, impact)
    else if (has('shield') || has('armor')) {
      plates(frame, W * 0.5, H * 0.37, W * 0.32, H * 0.26, bonuses.hud.extra, has('armor'), 1 - impact * 2.6, fade)
    }
    if (promotionAge < 1.38) promotion(frame, W / 2, H * 0.45, W * 0.24, H * 0.21, fade)
    if (healAge < 1.9) crosses(frame, W * 0.5, H * 0.47, W * 0.29, healAge, amount, fade)
  }

  return {
    step, activate, heal, reset, draw, cockpit,
    promote(rank, intensity) {
      grade = rank
      strength = clamp(intensity * 1.5, 0, 1)
      promotionAge = strength ? 0 : Infinity
    },
    hit(direction) { bearing = direction; impact = 0 },
    get onGlass() { return promotionAge < 1.38 || healAge < 1.9 || (!has('immune') && (has('shield') || has('armor'))) },
  }
}
