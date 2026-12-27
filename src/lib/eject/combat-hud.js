import { pack } from '../palette.js'
import { byType } from '../aircraft.js'
import { PARRY } from '../gunnery.js'
import { clamp } from './math.js'
import { markStructure } from '../carrier/markers.js'
import { visualContact } from './contacts.js'

export const HUD_FOE = pack(255, 96, 84)
const HUD_SEEK = pack(255, 236, 110)
const HUD_LOCK = pack(255, 40, 48)
const HUD_ALLY = pack(99, 203, 255)
const HUD_INK = pack(6, 22, 38)
const HUD_WHITE = pack(255, 255, 233)
const HUD_NEAR = -1e9

function edgeMarker(frame, x, y, bearing, color, strength) {
  const dx = Math.cos(bearing)
  const dy = Math.sin(bearing)
  for (let t = 0; t <= 5; t++) {
    const s = 2 - t
    const w = Math.round(t * 0.7)
    const ax = x + dx * s
    const ay = y + dy * s
    frame.thread(ax - dy * (w + 1), ay + dx * (w + 1), ax + dy * (w + 1), ay - dx * (w + 1), HUD_INK, HUD_NEAR, strength)
  }
  for (let t = 0; t < 4; t++) {
    const ax = x + dx * (1 - t)
    const ay = y + dy * (1 - t)
    const w = Math.round(t * 0.68)
    frame.thread(ax - dy * w, ay + dx * w, ax + dy * w, ay - dx * w, color, HUD_NEAR, strength)
  }
}

function burst(frame, x, y, size, age, destroyed) {
  const length = destroyed ? 5 : 3
  const gap = Math.max(3, Math.min(12, size * 0.62)) + age * 23
  const color = destroyed ? HUD_SEEK : HUD_WHITE
  const strength = Math.round(clamp((0.21 - age) * 8, 0, 1) * 256)
  for (const a of [-1, 1]) {
    for (const b of [-1, 1]) {
      const px = x + a * gap, py = y + b * gap
      frame.thread(px, py + 1, px + length * a, py + length * b + 1, HUD_INK, HUD_NEAR, strength)
      frame.thread(px, py, px + length * a, py + length * b, color, HUD_NEAR, strength)
    }
  }
}

export function drawDamage({ W, H, thread, vYaw, vK }, impact, time) {
  const age = time - impact.time
  if (age > 0.62) return
  const theta = impact.bearing + vYaw - Math.PI / 2
  const radius = Math.min(W * 0.36, H * 0.32) * (0.86 + Math.min(1, age * 7) * 0.14)
  const cx = W >> 1
  const cy = H * (0.5 - vK * 0.14)
  const alpha = Math.round(256 * clamp(1 - age / 0.62, 0, 1))
  const color = impact.guard === 'immune' ? HUD_SEEK : impact.guard === 'shield' ? HUD_ALLY : HUD_FOE
  const width = impact.heavy ? 0.59 : 0.41
  const count = Math.ceil(width * radius * 1.35)
  for (let outline = 1; outline >= 0; outline--) {
    for (let k = -count; k <= count; k++) {
      const t = k / count
      if (Math.abs(Math.abs(t) - 0.65) < 0.06) continue
      const a = theta + width * t
      const len = 0.5 + (1 - Math.abs(t)) * (impact.heavy ? 3.5 : 2)
      const dx = Math.cos(a), dy = Math.sin(a)
      const x = cx + radius * dx, y = cy + radius * dy
      thread(x - dx * outline, y - dy * outline, x + dx * (len + outline), y + dy * (len + outline),
        outline ? HUD_INK : color, HUD_NEAR, alpha)
    }
  }
  const marker = radius + (impact.heavy ? 9 : 8)
  edgeMarker({ thread }, Math.round(cx + marker * Math.cos(theta)), Math.round(cy + marker * Math.sin(theta)), theta, color, alpha)
}
export const FOE_TRACER = [pack(255, 226, 214), pack(255, 104, 84)]
export const ALLY_TRACER = [pack(213, 251, 255), HUD_ALLY]

export function drawCannonSight(frame, { solution, me, foes, gunLoad, scale }) {
  const { W, H, frameW, frameH, vC, vK, thread, screenPoint } = frame
  if (!solution) return
  const { bore, impact, target } = solution
  const center = screenPoint(bore)
  if (!center) return
  let bx = center.x, by = center.y
  const radius = clamp(Math.round(Math.min(frameW, frameH) * 0.028), 4, 12)
  const edge = radius + 4
  const far = -1e9
  const onScreen = (x, y) => x > edge && x < W - edge && y > edge && y < H - edge
  if (!onScreen(bx, by) && vC + vK < 0.65) {
    const point = screenPoint(me)
    if (!point) return
    const k = Math.min(
      1,
      (frameW * 0.35) / Math.max(1, Math.abs(bx - point.x)),
      (frameH * 0.35) / Math.max(1, Math.abs(by - point.y)),
    )
    bx = point.x + (bx - point.x) * k
    by = point.y + (by - point.y) * k
  }
  bx = Math.round(bx)
  by = Math.round(by)
  const shade = pack(6, 27, 38)
  const cyan = pack(65, 255, 240)
  const green = pack(122, 255, 108)
  const line = (x, y, a, b, color) => {
    thread(x + 1, y + 1, a + 1, b + 1, shade, far, 228)
    thread(x, y, a, b, color, far, 256)
  }
  let aligned = false
  const ahead = impact && screenPoint(impact)
  if (ahead && onScreen(ahead.x, ahead.y)) {
    const x = Math.round(ahead.x), y = Math.round(ahead.y)
    const point = screenPoint(foes[target].j)
    const gap = Math.hypot(impact.x - bore.x, impact.y - bore.y, impact.z - bore.z)
    aligned = !!solution.aim || gap <= 7 * scale + 2
    const color = aligned ? green : cyan
    if (point && onScreen(point.x, point.y)) {
      const d = Math.hypot(x - point.x, y - point.y)
      const r = Math.max(3, radius - 1)
      for (let t = r + 3; t < d - 4; t += 4) {
        const px = Math.round(x + ((point.x - x) * t) / d),
          py = Math.round(y + ((point.y - y) * t) / d)
        line(px, py, px, py, color)
      }
      for (let i = 0; i < 16; i++) {
        const a = (i * Math.PI) / 8,
          b = ((i + 1) * Math.PI) / 8
        line(x + r * Math.cos(a), y + r * Math.sin(a), x + r * Math.cos(b), y + r * Math.sin(b), color)
      }
    }
  }
  if (!onScreen(bx, by)) return
  const cross = gunLoad > 0 ? HUD_SEEK : aligned ? green : pack(252, 255, 242)
  const inner = Math.max(2, Math.round(radius * 0.55))
  for (const side of [-1, 1]) {
    line(bx + inner * side, by, bx + (radius + 2) * side, by, cross)
    line(bx, by + inner * side, bx, by + (radius + 2) * side, cross)
  }
  line(bx, by, bx, by, cross)
}

export function drawSights(frame, { framed, foes, allies, lockOn, lockT, lockTime, armed, time, sc, outlineCol, selected }) {
  const { W, H, cam, vCos, vSin, thread, box, screenPoint } = frame
  const far = -1e9 // (the marks are on the glass, not in the world: nothing hides them)
  for (let i = 0; i < foes.length + allies.length; i++) {
    const f = i < foes.length ? foes[i] : allies[i - foes.length]
    if (!visualContact(f)) continue
    if (f.type === 'node' && f.state === 3) {
      const point = screenPoint(f.j)
      if (point && point.scale > 0.16) {
        const x = Math.round(point.x)
        const y = Math.round(point.y - 18 * point.scale) - 4
        box(x - 3, y - 4, x + 4, y + 4, HUD_INK, far)
        box(x - 1, y - 3, x + 2, y, HUD_ALLY, far)
        box(x, y - 2, x + 1, y, HUD_INK, far)
        box(x - 2, y, x + 3, y + 3, HUD_ALLY, far)
      }
      continue
    }
    const age = time - f.hitAt
    if (f.state !== 0 && !(age < 0.21)) continue
    const seen = screenPoint(f.j)
    const x = seen && Math.round(seen.x)
    const y = seen && Math.round(seen.y)
    const on = seen && x > 6 && y > 6 && x < W - 6 && y < H - 6
    if (!on) {
      // out of the frame: a mark at its edge, the way to turn to find it
      if (!framed || f.state !== 0) continue
      const dx = f.j.x - cam.x
      const dy = f.j.y - cam.y
      let vx = seen ? seen.x - (W >> 1) : dx * vCos - dy * vSin
      let vy = seen ? seen.y - (H >> 1) : dx * vSin + dy * vCos
      const bearing = Math.atan2(vy, vx)
      const k = Math.min((W / 2 - 7) / Math.max(1, Math.abs(vx)), (H / 2 - 7) / Math.max(1, Math.abs(vy)))
      vx = Math.round((W >> 1) + vx * k)
      vy = Math.round((H >> 1) + vy * k)
      const hostile = i === lockOn ? HUD_SEEK : f.atk && ((time * 6) | 0) % 2 === 0 ? HUD_LOCK : HUD_FOE
      edgeMarker(frame, vx, vy, bearing, f.friendly ? HUD_ALLY : f.structure ? (i === selected ? HUD_ALLY : HUD_SEEK) : hostile, 256)
      continue
    }
    if (f.ground && i !== selected && i !== lockOn && age > 0.35) {
      if (f.type === 'zhulong' || seen.scale < 0.45 || f.type === 'emitter') {
        const level = Math.round(y - (f.type === 'zhulong' ? 62 : 19) * seen.scale) - 3
        const color = f.type === 'zhulong' ? HUD_LOCK : HUD_SEEK
        if (f.type !== 'zhulong' || selected < 0) for (const side of [-1,1]) {
          thread(x,level,x+side*3,level-3,HUD_INK,far,256)
          thread(x,level-1,x+side*3,level-4,color,far,256)
        }
        continue
      }
    }
    const extent = f.structure ? (f.type === 'node' || f.type === 'beast' ? 18 : f.type === 'emitter' ? 13 : 42) : f.type === 'drone' ? 8 : byType[f.type].reach * sc
    const size = Math.max(7, Math.min(f.structure ? 38 : Infinity, Math.round(extent * seen.scale)))
    if (f.structure && !f.state) markStructure(frame, f, x, y, size, selected === i || lockOn === i, time)
    if (f.friendly) {
      const top = y - size - 5
      box(x - 5, top - 1, x + 6, top + 3, outlineCol, far)
      box(x - 4, top, x - 4 + Math.ceil(9 * f.hp / f.hpMax), top + 2, HUD_ALLY, far)
      thread(x - 3, top - 3, x, top - 6, HUD_ALLY, far, 256)
      thread(x + 3, top - 3, x, top - 6, HUD_ALLY, far, 256)
      continue
    }
    if (age < 0.21) burst(frame, x, y, size, age, f.state !== 0)
    if (f.state !== 0) continue
    if (f.leader || f.rank) {
      const row = y - size - (i === lockOn ? 6 : 12)
      const color = time - f.promoted < 1 && Math.floor(time * 7) % 2 ? HUD_WHITE : HUD_SEEK
      const bars = f.rank >= 8 ? 3 : f.rank >= 4 ? 2 : 1
      for (let k = 0; k < bars; k++) {
        const top = row - k * 3
        for (let dx = -4; dx <= 4; dx++) {
          const v = top + (Math.abs(dx) >> 1)
          box(x + dx - 1, v - 1, x + dx + 2, v + 2, HUD_INK, far)
        }
        for (let dx = -4; dx <= 4; dx++) {
          const v = top + (Math.abs(dx) >> 1)
          box(x + dx, v, x + dx + 1, v + 1, color, far)
        }
      }
    }
    if (!f.structure && (age < 1.15 || i === lockOn) && f.hp < f.hpMax) {
      const bottom = y + size + 4
      const w = f.type === 'bomber' ? 23 : 13
      const left = x - (w >> 1)
      box(left - 1, bottom - 1, left + w + 1, bottom + 2, HUD_INK, far)
      box(left, bottom, left + Math.ceil(w * f.hp / f.hpMax), bottom + 1, age < 0.1 ? HUD_WHITE : HUD_FOE, far)
    }
    if (i === lockOn && armed) {
      const locked = lockT >= lockTime
      const u = clamp(lockT / lockTime, 0, 1)
      // closing in while it is being locked on to; shut tight, and red, once it is
      const h = Math.round(size * (locked ? 1 : 2 - u))
      const c = Math.max(3, Math.round(h * 0.45))
      const col = locked ? HUD_LOCK : HUD_SEEK
      if (locked || ((time * 14) | 0) % 2 === 0) {
        for (let sx = -1; sx <= 1; sx += 2) {
          for (let sy = -1; sy <= 1; sy += 2) {
            thread(x + sx * h + 1, y + sy * h + 1, x + sx * (h - c) + 1, y + sy * h + 1, HUD_INK, far, 204)
            thread(x + sx * h + 1, y + sy * h + 1, x + sx * h + 1, y + sy * (h - c) + 1, HUD_INK, far, 204)
            thread(x + sx * h, y + sy * h, x + sx * (h - c), y + sy * h, col, far, 256)
            thread(x + sx * h, y + sy * h, x + sx * h, y + sy * (h - c), col, far, 256)
          }
        }
      }
      if (locked) {
        // and a diamond inside it, that pulses
        const d = Math.round(h * (0.55 + 0.1 * Math.sin(time * 14)))
        thread(x - d, y, x, y - d, col, far, 256)
        thread(x, y - d, x + d, y, col, far, 256)
        thread(x + d, y, x, y + d, col, far, 256)
        thread(x, y + d, x - d, y, col, far, 256)
      }
    } else if (!f.structure) {
      // any other: a small mark over it
      const top = y - size - 2
      thread(x - 3, top - 2, x, top + 1, HUD_INK, far, 240)
      thread(x + 3, top - 2, x, top + 1, HUD_INK, far, 240)
      thread(x - 3, top - 3, x, top, HUD_FOE, far, 256)
      thread(x + 3, top - 3, x, top, HUD_FOE, far, 256)
      if (f.atk && ((time * 6) | 0) % 2 === 0) {
        // … two, flashing, over one that is after the player
        thread(x - 3, top - 7, x, top - 4, HUD_LOCK, far, 256)
        thread(x + 3, top - 7, x, top - 4, HUD_LOCK, far, 256)
      }
    }
  }
}

export function drawThreat({ W, H, vK, time, lead, threatT, threatFrom, screenPoint, thread }) {
  let cx = W >> 1
  let cy = Math.round(H * 0.34)
  if (vK < 0.5) {
    const point = screenPoint(lead)
    if (!point) return
    cx = Math.round(point.x)
    cy = Math.round(point.y)
  }
  const far = -1e9
  const now = threatT <= PARRY * 0.85
  const inner = Math.max(9, Math.round(Math.min(W, H) * 0.045))
  const outer = inner + Math.round(clamp(threatT - PARRY * 0.4, 0, 2.6) * inner * 1.9)
  const flashOn = ((time * 16) | 0) % 2 === 0
  const col = now ? (flashOn ? HUD_LOCK : FOE_TRACER[0]) : HUD_SEEK
  const ring = (r, c, gaps) => {
    const n = Math.max(16, Math.round(r * 1.1))
    for (let i = 0; i < n; i++) {
      if (gaps && (i & 3) === 3) continue
      const a0 = (i / n) * Math.PI * 2
      const a1 = ((i + 1) / n) * Math.PI * 2
      thread(cx + Math.cos(a0) * r, cy + Math.sin(a0) * r, cx + Math.cos(a1) * r, cy + Math.sin(a1) * r, c, far, 256)
    }
  }
  ring(inner, now ? col : HUD_FOE, false)
  if (now) ring(inner + 1, col, false)
  ring(outer, col, true)
  // where it is coming from: a wedge on the outer ring (dead ahead is the top of it)
  const a = threatFrom - Math.PI / 2
  const wx = cx + Math.cos(a) * (outer + 4)
  const wy = cy + Math.sin(a) * (outer + 4)
  for (let k = -2; k <= 2; k++) thread(wx + Math.cos(a + Math.PI / 2) * k * 1.6, wy + Math.sin(a + Math.PI / 2) * k * 1.6, cx + Math.cos(a) * (outer + 1), cy + Math.sin(a) * (outer + 1), col, far, 256)
}
