import { rgb, CRT, LAMP, WHITE } from './cockpit-art.js'
import { blend as mix } from './eject/pixels.js'
import { RADAR_RANGE, createRadarPlot, radarUnits } from './eject/contacts.js'
import { clamp, hash8 as hash } from './eject/math.js'

const SKY = rgb(70, 140, 224)
const SKY2 = rgb(110, 176, 240)
const EARTH = rgb(150, 92, 40)
const EARTH2 = rgb(120, 70, 30)

const BLACK = rgb(0, 0, 0)

function glass(v, { x: x0, y: y0, w, h }) {
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (y < 2 || x < 2) v.tint(x0 + x, y0 + y, BLACK, y < 1 || x < 1 ? 120 : 60)
      else {
        const d = x + y * 0.9 - w * 0.34
        if (d > 0 && d < w * 0.16) v.tint(x0 + x, y0 + y, WHITE, 22)
        else if (d > w * 0.24 && d < w * 0.28) v.tint(x0 + x, y0 + y, WHITE, 16)
      }
    }
  }
}

function radarGrid(r, radius) {
  const mask = new Uint8Array(r.w * r.h)
  const angles = new Float32Array(mask.length)
  const units = new Float32Array(mask.length)
  const rad = Math.min(r.w, r.h) * 0.47
  for (let y = 0, i = 0; y < r.h; y++) {
    const dy = y - (r.h >> 1)
    for (let x = 0; x < r.w; x++, i++) {
      const dx = x - (r.w >> 1)
      const d = Math.sqrt(dx * dx + dy * dy)
      if (dx === 0 || dy === 0) mask[i] = 1
      if (Math.abs(d - rad) < 0.5 || Math.abs(d - rad * 0.66) < 0.5 || Math.abs(d - rad * 0.33) < 0.5) mask[i] = 2
      if (d > rad + 0.5) mask[i] = 3
      units[i] = radarUnits(d, radius)
      angles[i] = d > rad ? -10 : (Math.atan2(dx, -dy) + Math.PI * 2) % (Math.PI * 2)
    }
  }
  return { mask, angles, units }
}

function drawRadar(v, art, live) {
  const r = art.radar
  const mx = r.x + (r.w >> 1), my = r.y + (r.h >> 1)
  const radius = Math.max(2, Math.min(r.w, r.h) * 0.47 - 3)
  const sweep = (live.time * 1.6) % (Math.PI * 2)
  if (live.scope) live.scope(r.x + v.ox, r.y + v.oy, r.w, r.h, RADAR_RANGE)
  else {
    const { mask, angles, units } = r.grid ??= radarGrid(r, radius)
    for (let y = 0, i = 0; y < r.h; y++) {
      const ahead = (r.h >> 1) - y
      for (let x = 0; x < r.w; x++, i++) {
        if (mask[i] === 3) {
          v.put(r.x + x, r.y + y, CRT[y & 1])
          continue
        }
        const m = live.land((x - (r.w >> 1)) * units[i], ahead * units[i])
        let tone = m >= 3 ? 3 : m === 2 ? 2 : m === 1 ? 1 : y & 1
        if (mask[i] === 1 && m < 2) tone = 2
        if (mask[i] === 2) tone = 3
        let da = sweep - angles[i]
        if (da < 0) da += Math.PI * 2
        if (da < 0.12) tone = 5
        else if (da < 0.7) tone++
        v.put(r.x + x, r.y + y, CRT[tone])
      }
    }
  }
  for (const [ox, oy] of [[0, -2], [0, -1], [-1, 0], [0, 0], [1, 0], [-2, 1], [2, 1]]) v.put(mx + ox, my + oy, CRT[5])
  for (let i = 0; i < 3; i++) v.box(r.x + 3, r.y + 3 + i * 3, r.x + 3 + (i === 1 ? 9 : 13), r.y + 5 + i * 3, CRT[3])
  for (let i = 0; i < 3; i++) v.box(r.x + r.w - 15, r.y + r.h - 11 + i * 3, r.x + r.w - 3, r.y + r.h - 9 + i * 3, CRT[i === 2 ? 4 : 3])
  v.box(r.x + r.w - 14, r.y + 3, r.x + r.w - 3, r.y + 5, CRT[2])
  const plot = r.plot ??= createRadarPlot(radius)
  plot.reset()
  for (let i = 0; i < live.blips.length; i += 3) {
    const mark = plot.project(live.blips[i], -live.blips[i + 1], 1)
    const bx = mx + mark.x, by = my + mark.y
    const ally = i < live.friendlyBlips
    v.box(bx - 2, by - 2, bx + 3, by + 3, BLACK)
    v.box(bx - 1, by - 1, bx + 2, by + 2, ally ? rgb(95, 205, 255) : rgb(255, 110, 94))
    if (!live.blips[i + 2]) v.put(bx, by, CRT[0])
  }
  glass(v, r)
}

const damageLight = [0, rgb(240, 199, 83), rgb(255, 142, 66), rgb(255, 76, 58)]

function profile(j, r, A, damage) {
  const fit = Math.min((r.h - 8) / j.h, (r.w * 0.5) / j.w)
  const jw = Math.round(j.w * fit)
  const jh = Math.round(j.h * fit)
  const jx = r.x + Math.round(r.w * 0.31) - (jw >> 1)
  const jy = r.y + ((r.h - jh) >> 1)
  const pixels = new Uint32Array(jw * jh)
  const at = (xx, yy) => (xx < 0 || yy < 0 || xx >= jw || yy >= jh ? 0 : j.cells[Math.min(j.h - 1, Math.floor(yy / fit)) * j.w + Math.min(j.w - 1, Math.floor(xx / fit))])
  for (let y = 0; y < jh; y++) {
    for (let x = 0; x < jw; x++) {
      const c = at(x, y)
      if (c === 0) continue
      const rim = at(x - 1, y) === 0 || at(x + 1, y) === 0 || at(x, y - 1) === 0 || at(x, y + 1) === 0
      const affected = damage * (x - jw * 0.5) > 0 && y > jh * 0.34 && (Math.abs(x - jw * 0.5) > jw * 0.1 || y > jh * 0.65)
      pixels[y * jw + x] = affected ? damageLight[Math.abs(damage)] : c === 2 ? (rim ? A[2] : A[3]) : c === 3 ? CRT[5] : rim ? CRT[2] : CRT[3]
    }
  }
  return { pixels, jw, jh, jx, jy, jet: j, damage }
}

function drawStatus(v, art, live) {
  const r = art.status, t = live.time, A = art.pal.hot
  const R = x => Math.round(x * art.s)
  if (r.symbol?.jet !== live.jet || r.symbol.damage !== live.damage) r.symbol = profile(live.jet, r, A, live.damage)
  const { pixels, jw, jh, jx, jy } = r.symbol
  for (let y = 0; y < r.h; y++) v.box(r.x, r.y + y, r.x + r.w, r.y + y + 1, CRT[y & 1])
  for (let y = 0, i = 0; y < jh; y++) {
    for (let x = 0; x < jw; x++, i++) if (pixels[i]) v.put(jx + x, jy + y, pixels[i])
  }
  if (!live.propellers && hash((t * 12) | 0) > 60) {
    v.box(jx + (jw >> 1) - 3, jy + jh, jx + (jw >> 1) - 1, jy + jh + 1 + Math.round(live.boost * 3), A[5])
    v.box(jx + (jw >> 1) + 1, jy + jh, jx + (jw >> 1) + 3, jy + jh + 1 + Math.round(live.boost * 3), A[5])
  }
  const bh = r.h - 16
  for (let e = 0; e < 2; e++) {
    const bx = r.x + Math.round(r.w * 0.66) + e * Math.max(8, R(12))
    const by = r.y + 7
    const bw = Math.max(5, R(8))
    v.box(bx - 1, by - 1, bx + bw + 1, by + bh + 1, CRT[3])
    v.box(bx, by, bx + bw, by + bh, CRT[0])
    const level = clamp(0.5 + 0.45 * live.boost + (hash(((t * 9) | 0) + e * 31) - 128) / 2600, 0, 1)
    const hit = live.damage * (e ? 1 : -1) > 0
    const loss = hit ? 1 - live.thrust : 0
    const color = hit ? damageLight[Math.abs(live.damage)] : CRT[4]
    const filled = Math.round(bh * level * (1 - loss * 2))
    for (let y = 0; y < filled; y++) if (y % 3 !== 2) v.box(bx + 1, by + bh - 1 - y, bx + bw - 1, by + bh - y, !hit && y > bh * 0.8 ? A[4] : color)
    v.box(bx, r.y + 2, bx + bw, r.y + 4, CRT[3])
  }
  v.text(r.x + 3, r.y + r.h - 7, String(Math.round(live.speed * 4.2)).padStart(3, '0'), CRT[4])
  v.text(r.x + 3, r.y + 3, String(Math.round(live.alt * 120)).padStart(5, '0'), CRT[4])
  glass(v, r)
}

function drawAttitude(v, art, live) {
  const b = art.ball
  const cr = Math.cos(live.roll)
  const sr = Math.sin(live.roll)
  const per = b.r / 34 // px per degree
  const po = clamp(live.pitch * (180 / Math.PI) * per * 0.9, -b.r * 0.85, b.r * 0.85)
  const rung = Math.max(3, Math.round(5 * per * 2) / 2)
  for (let dy = -b.r; dy <= b.r; dy++) {
    for (let dx = -b.r; dx <= b.r; dx++) {
      const d2 = dx * dx + dy * dy
      if (d2 > b.r * b.r) continue
      const bx = cr * dx - sr * dy
      const by = sr * dx + cr * dy - po
      let col = by > 0 ? (by > b.r * 0.55 ? EARTH2 : EARTH) : by < -b.r * 0.55 ? SKY : SKY2
      if (Math.abs(by) < 0.6) col = WHITE
      else {
        const k = Math.round(by / rung)
        if (k !== 0 && Math.abs(by - k * rung) < 0.55 && Math.abs(bx) < (k % 2 === 0 ? b.r * 0.34 : b.r * 0.18)) col = WHITE
        else if (Math.abs(bx) < 0.6 && Math.abs(by) < b.r * 0.7) col = WHITE
      }
      // it is round: it falls away into shade at the rim, darkest lower right,
      // and the ring above it shades its upper left edge
      const rim = d2 / (b.r * b.r)
      const fall = rim > 0.9 ? 130 : rim > 0.74 ? 80 : rim > 0.55 ? 34 : 0
      const lowerRight = (dx + dy) / (b.r * 1.4142)
      col = mix(col, BLACK, clamp(fall + Math.round(lowerRight * 46), 0, 200))
      v.put(b.x + dx, b.y + dy, col)
    }
  }
  // a highlight on the glass over it
  for (let dy = -b.r; dy < 0; dy++) {
    for (let dx = -b.r; dx < 0; dx++) {
      const d = Math.sqrt(dx * dx + dy * dy) / b.r
      if (d > 0.5 && d < 0.72 && dx < dy * 0.4 + b.r * 0.1 && dx > dy * 2.4) v.tint(b.x + dx, b.y + dy, WHITE, 54)
    }
  }
  // the fixed aircraft mark, standing clear of the ball
  v.box(b.x - Math.round(b.r * 0.62), b.y + 1, b.x - Math.round(b.r * 0.2), b.y + 2, BLACK)
  v.box(b.x + Math.round(b.r * 0.2) + 1, b.y + 1, b.x + Math.round(b.r * 0.62) + 1, b.y + 2, BLACK)
  v.box(b.x - Math.round(b.r * 0.62), b.y, b.x - Math.round(b.r * 0.2), b.y + 1, LAMP[1])
  v.box(b.x + Math.round(b.r * 0.2) + 1, b.y, b.x + Math.round(b.r * 0.62) + 1, b.y + 1, LAMP[1])
  v.box(b.x - 1, b.y - 1, b.x + 2, b.y + 2, LAMP[1])
  v.put(b.x, b.y, LAMP[2])
}

function drawNeedles(v, art, live) {
  const A = art.pal.hot, B = art.pal.body
  const needles = [
    -225 + clamp(live.speed / Math.max(1, live.speedMax), 0, 1) * 270,
    -225 + clamp(live.alt / Math.max(1, live.altMax), 0, 1) * 270,
    -90 + clamp(live.climb, -1, 1) * 120,
    -90 + clamp(live.turn, -1, 1) * 120,
  ]
  for (let i = 0; i < art.dials.length; i++) {
    const d = art.dials[i]
    const an = (needles[i] * Math.PI) / 180
    v.line(d.x + 1, d.y + 1, d.x + 1 + Math.cos(an) * (d.r - 4), d.y + 1 + Math.sin(an) * (d.r - 4), BLACK)
    v.line(d.x, d.y, d.x + Math.cos(an) * (d.r - 3), d.y + Math.sin(an) * (d.r - 3), A[4])
    v.line(d.x, d.y, d.x - Math.cos(an) * 2, d.y - Math.sin(an) * 2, A[2])
    v.put(d.x, d.y, B[7])
    for (let k = 0; k < 4; k++) {
      const ga = (-150 + k * 12) * (Math.PI / 180)
      v.tint(Math.round(d.x + Math.cos(ga) * (d.r - 5)), Math.round(d.y + Math.sin(ga) * (d.r - 5)), WHITE, 110)
    }
  }
}

export function instruments(v, art, live) {
  drawRadar(v, art, live)
  drawStatus(v, art, live)
  drawAttitude(v, art, live)
  drawNeedles(v, art, live)
}
