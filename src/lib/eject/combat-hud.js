import { pack } from '../palette.js'
import { byType } from '../aircraft.js'
import { LOCK_TIME, PARRY } from '../gunnery.js'
import { clamp } from './math.js'

export const HUD_FOE = pack(255, 96, 84)
const HUD_SEEK = pack(255, 236, 110)
const HUD_LOCK = pack(255, 40, 48)
const HUD_ALLY = pack(99, 203, 255)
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

export function drawSights(frame, { framed, foes, allies, lockOn, lockT, armed, time, sc, outlineCol }) {
  const { W, H, cam, vCos, vSin, thread, box, screenPoint } = frame
  const far = -1e9 // (the marks are on the glass, not in the world: nothing hides them)
  for (let i = 0; i < foes.length + allies.length; i++) {
    const f = i < foes.length ? foes[i] : allies[i - foes.length]
    if (f.state !== 0) continue
    const seen = screenPoint(f.j)
    const x = seen && Math.round(seen.x)
    const y = seen && Math.round(seen.y)
    const on = seen && x > 6 && y > 6 && x < W - 6 && y < H - 6
    if (!on) {
      // out of the frame: a mark at its edge, the way to turn to find it
      if (!framed) continue
      const dx = f.j.x - cam.x
      const dy = f.j.y - cam.y
      let vx = seen ? seen.x - (W >> 1) : dx * vCos - dy * vSin
      let vy = seen ? seen.y - (H >> 1) : dx * vSin + dy * vCos
      const k = Math.min((W / 2 - 7) / Math.max(1, Math.abs(vx)), (H / 2 - 7) / Math.max(1, Math.abs(vy)))
      vx = Math.round((W >> 1) + vx * k)
      vy = Math.round((H >> 1) + vy * k)
      box(vx - 3, vy - 3, vx + 4, vy + 4, outlineCol, far)
      const hostile = i === lockOn ? HUD_SEEK : f.atk && ((time * 6) | 0) % 2 === 0 ? HUD_LOCK : HUD_FOE
      box(vx - 2, vy - 2, vx + 3, vy + 3, f.friendly ? HUD_ALLY : hostile, far)
      continue
    }
    const size = Math.max(7, Math.round(byType[f.type].reach * sc * seen.scale))
    if (f.friendly) {
      const top = y - size - 5
      box(x - 5, top - 1, x + 6, top + 3, outlineCol, far)
      box(x - 4, top, x - 4 + Math.ceil(9 * f.hp / byType[f.type].hp), top + 2, HUD_ALLY, far)
      thread(x - 3, top - 3, x, top - 6, HUD_ALLY, far, 256)
      thread(x + 3, top - 3, x, top - 6, HUD_ALLY, far, 256)
      continue
    }
    if (i === lockOn && armed) {
      const locked = lockT >= LOCK_TIME
      const u = clamp(lockT / LOCK_TIME, 0, 1)
      // closing in while it is being locked on to; shut tight, and red, once it is
      const h = Math.round(size * (locked ? 1 : 2 - u))
      const c = Math.max(3, Math.round(h * 0.45))
      const col = locked ? HUD_LOCK : HUD_SEEK
      if (locked || ((time * 14) | 0) % 2 === 0) {
        for (let sx = -1; sx <= 1; sx += 2) {
          for (let sy = -1; sy <= 1; sy += 2) {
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
    } else {
      // any other: a small mark over it
      const top = y - size - 2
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
