// The cockpit, built for depth. It is painted once (per size and colour scheme) as four layers
// at different distances from the pilot's eyes:
//
//   canopy hoop  ·  instrument panel  ·  consoles and side walls  ·  the frame behind your head
//
// Each frame the layers are laid over the view, shifted by different amounts as the pilot's
// head sways with the flying (near things move most), with sunlight falling across them from
// wherever the sun is. The live parts — screens, dials, lamps, lever, stick, and the head-up
// display on its own pane of glass — are drawn on top.
//
// Colours are 0xAABBGGRR. Sizes are in "design pixels": one at a frame 300 px tall.

import { rgb, CRT, LAMP, WHITE, GLINT, GLYPHS, Sheet } from './cockpit-art.js'
import { BAYER, blend as mix } from './eject/pixels.js'
import { clamp, hash8 as hash } from './eject/math.js'

export { buildCockpit } from './cockpit-art.js'

const SKY = rgb(70, 140, 224)
const SKY2 = rgb(110, 176, 240)
const EARTH = rgb(150, 92, 40)
const EARTH2 = rgb(120, 70, 30)

const BLACK = rgb(0, 0, 0)

const HUD = rgb(120, 255, 164)
const GLASS = rgb(170, 226, 255)

// how much each layer shifts as the head moves: the nearer it is, the more
const NEAR = { canopy: 0.3, glass: 0.5, panel: 0.72, deck: 1, lever: 1.12, stick: 1.32, rear: 1.65 }

/**
 * Lays a layer over the frame, shifted by (dx, dy + fy): fy is the part of a pixel left over
 * while the layer is sliding, so it glides instead of stepping. Where the sun reaches it, it
 * is lit: the light falls in a slanted band with broken edges, crossed by the hoop's shadow.
 */
function lay(fb, art, layer, dx, dy, fy, top, bottom, light) {
  const { pixels: src, spans, rows } = layer
  const { W, H, aw, ah, pad } = art
  const w1 = fy > 0.004 ? Math.round(fy * 256) : 0 // how much of the row above shows in each row
  const y0 = Math.max(0, top + dy)
  const y1 = Math.min(H, bottom + dy + (w1 > 0 ? 1 : 0))
  for (let ty = y0; ty < y1; ty++) {
    const sy = ty - dy + pad
    if (sy < 0 || sy > ah || (sy === ah && w1 === 0)) continue
    let i = sy * aw + pad - dx
    let o = ty * W
    const here = sy < ah
    const above = w1 > 0 && sy > 0
    let xa = 0
    let xb = 0
    let sh0 = 0
    let sh1 = 0
    if (light) {
      const mid = light.x + (ty - light.y0) * light.slope
      xa = mid - light.half
      xb = mid + light.half
      sh0 = mid - light.half * 0.22
      sh1 = mid + light.half * 0.02
    }
    if (w1 === 0) {
      for (let run = rows[sy]; run < rows[sy + 1]; run += 2) {
        const left = Math.max(0, spans[run] + dx - pad)
        const right = Math.min(W, spans[run + 1] + dx - pad)
        if (right <= left) continue
        for (let x = left; x < right; x++) fb[o + x] = src[i + x]
        if (!light || right <= xa || left >= xb) continue
        const end = Math.min(right, Math.ceil(xb))
        for (let x = Math.max(left, Math.ceil(xa)); x < end; x++) {
          if (x >= sh0 && x < sh1) continue
          const edge = Math.min(x - xa, xb - x)
          if (edge < 4 && BAYER[((ty & 3) << 2) | (x & 3)] > edge * 4) continue
          fb[o + x] = mix(src[i + x], light.col, light.k)
        }
      }
      continue
    }
    for (let x = 0; x < W; x++, o++, i++) {
      let c = here ? src[i] : 0
      let cover = 256
      if (w1 > 0) {
        const up = above ? src[i - aw] : 0
        if (up !== c) {
          if (up === 0) cover = 256 - w1
          else if (c === 0) { c = up; cover = w1 }
          else c = mix(c, up, w1)
        }
      }
      if (c === 0) continue
      if (light && x >= xa && x < xb && !(x >= sh0 && x < sh1)) {
        // ragged edges, so the light does not end in a ruled line
        const e = Math.min(x - xa, xb - x)
        if (e >= 4 || BAYER[((ty & 3) << 2) | (x & 3)] <= e * 4) c = mix(c, light.col, light.k)
      }
      fb[o] = cover === 256 ? c : mix(fb[o], c, cover)
    }
  }
}

/** the head-up display: a tilted pane of glass on the panel, and the green figures that float in it */
function drawHud(fb, art, live, gx, gy) {
  const { W, H, s, cx } = art
  const B = art.pal.body
  const k = Math.round(clamp(live.hud, 0, 1) * 256)
  if (k <= 0) return
  const R = (v) => Math.round(v * s)
  const py = live.pivotY
  // the pane: wider at the top, where it leans towards you
  const top = py - R(57) + gy
  const bot = R(170) + gy
  const halfTop = R(86)
  const halfBot = R(76)
  const edge = (y) => halfBot + ((halfTop - halfBot) * (bot - y)) / Math.max(1, bot - top)
  for (let y = Math.max(0, top); y < Math.min(H, bot); y++) {
    const h = Math.round(edge(y))
    const xa = Math.max(0, cx + gx - h)
    const xb = Math.min(W - 1, cx + gx + h)
    // a faint tint, and a soft sheen running down its left side
    for (let x = xa; x <= xb; x++) {
      const o = y * W + x
      const sheen = x - xa < R(10) + (y - top) * 0.12 && x - xa > R(4) + (y - top) * 0.12
      fb[o] = mix(fb[o], GLASS, ((sheen ? 30 : 10) * k) >> 8)
    }
    // its polished edges
    if (xa > 0) fb[y * W + xa] = mix(fb[y * W + xa], y - top < (bot - top) * 0.5 ? GLINT : B[6], (150 * k) >> 8)
    if (xb < W - 1) fb[y * W + xb] = mix(fb[y * W + xb], B[5], (120 * k) >> 8)
  }
  if (top >= 0 && top < H) for (let x = cx + gx - halfTop; x <= cx + gx + halfTop; x++) if (x >= 0 && x < W) fb[top * W + x] = mix(fb[top * W + x], GLINT, (130 * k) >> 8)
  // the two arms that hold it
  for (const side of [-1, 1]) {
    for (let y = bot - R(14); y < bot + 2; y++) {
      const x = cx + gx + side * (Math.round(edge(y)) + 1)
      for (let i = 0; i < Math.max(2, R(3)); i++) {
        const xx = x + side * i
        if (xx >= 0 && xx < W && y >= 0 && y < H) fb[y * W + xx] = mix(fb[y * W + xx], i === 0 ? B[6] : B[2], k)
      }
    }
  }

  // the figures are focused far away: they stay put against the world while the glass moves,
  // and can only be seen through it
  const put = (x, y) => {
    if (y < top + 2 || y >= bot - 2 || x < 0 || x >= W) return
    if (Math.abs(x - cx - gx) > edge(y) - 2) return
    const o = y * W + x
    fb[o] = k >= 256 ? HUD : mix(fb[o], HUD, k)
  }
  const line = (xa, ya, xb, yb) => {
    const n = Math.max(1, Math.ceil(Math.max(Math.abs(xb - xa), Math.abs(yb - ya))))
    for (let i = 0; i <= n; i++) put(Math.round(xa + ((xb - xa) * i) / n), Math.round(ya + ((yb - ya) * i) / n))
  }
  const text = (x, y, str) => {
    for (let i = 0; i < str.length; i++) {
      const g = GLYPHS[str[i]]
      if (!g) continue
      for (let r = 0; r < 5; r++) for (let c = 0; c < 3; c++) if (g[r] & (4 >> c)) put(x + i * 4 + c, y + r)
    }
  }
  if (!live.gunSight) {
    // reticle: four corners and a cross
    const q = R(9)
    const l = Math.max(2, R(4))
    for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      line(cx + sx * q, py + sy * q, cx + sx * (q - l), py + sy * q)
      line(cx + sx * q, py + sy * q, cx + sx * q, py + sy * (q - l))
    }
    line(cx - R(3), py, cx + R(3), py)
    line(cx, py - R(3), cx, py + R(3))
  }
  // horizon and pitch bars: fixed to the world, so they tilt and slide with it
  const c = Math.cos(live.roll)
  const sn = Math.sin(live.roll)
  const hz = live.horizonY - py
  for (let deg = -20; deg <= 20; deg += 10) {
    const dy = hz - live.focal * Math.tan(((deg * Math.PI) / 180) * 0.8)
    const near = deg === 0 ? R(16) : R(8)
    const far = deg === 0 ? R(54) : R(20)
    for (let side = -1; side <= 1; side += 2) {
      const xa = side * near
      const xb = side * far
      line(cx + c * xa + sn * dy, py - sn * xa + c * dy, cx + c * xb + sn * dy, py - sn * xb + c * dy)
      if (deg !== 0) {
        const tk = dy + Math.sign(deg) * R(3)
        line(cx + c * xb + sn * dy, py - sn * xb + c * dy, cx + c * xb + sn * tk, py - sn * xb + c * tk)
      }
    }
  }
  // speed scale on the left, height scale on the right: the ticks run past a fixed pointer
  const half = R(30)
  const step = Math.max(3, R(5))
  for (let side = -1; side <= 1; side += 2) {
    const x = cx + side * R(62)
    line(x, py - half, x, py + half)
    const value = side < 0 ? live.speed * 0.6 : live.alt * 0.8
    const off = ((value % (step * 4)) + step * 4) % (step * 4)
    for (let y = -half - step * 4; y <= half; y += step) {
      const yy = Math.round(py + y + off)
      if (yy < py - half || yy > py + half) continue
      const long = Math.round((y + half + step * 4) / step) % 4 === 0
      line(x, yy, x - side * (long ? R(6) : R(3)), yy)
    }
    const px = x + side * R(4)
    line(px, py, px + side * R(4), py - R(3))
    line(px, py, px + side * R(4), py + R(3))
    line(px + side * R(4), py - R(3), px + side * R(4), py + R(3))
  }
  const spd = String(Math.round(live.speed * 4.2))
  text(cx - R(62) - spd.length * 2, py - half - 8, spd)
  const alt = String(Math.round(live.alt * 120))
  text(cx + R(62) - alt.length * 2, py - half - 8, alt)
  // three bars over the reticle: they fill as the thrusters open
  const bars = live.boost > 0.66 ? 3 : live.boost > 0.33 ? 2 : live.boost > 0.05 ? 1 : 0
  for (let i = 0; i < 3; i++) {
    const y = py - R(22) + i * R(4)
    const w = i === 1 ? R(6) : R(9)
    if (i >= 3 - bars) line(cx - w, y, cx + w, y)
    else { put(cx - w, y); put(cx + w, y) }
  }
  // heading scale along the bottom
  const by = py + R(40)
  const span = R(34)
  line(cx - span, by, cx + span, by)
  const hd = ((((live.heading * 180) / Math.PI) % 360) + 360) % 360
  const per = Math.max(2, R(4)) / 5 // px per degree: a tick every 5°
  for (let t = Math.floor((hd - 60) / 5) * 5; t <= hd + 60; t += 5) {
    const x = Math.round(cx + (t - hd) * per)
    if (Math.abs(x - cx) > span) continue
    line(x, by, x, by - (((t % 15) + 15) % 15 === 0 ? R(4) : R(2)))
  }
  line(cx, by + R(2), cx - R(3), by + R(6))
  line(cx, by + R(2), cx + R(3), by + R(6))
  line(cx - R(3), by + R(6), cx + R(3), by + R(6))
  text(cx - 5, by - R(4) - 8, String(Math.round(hd)).padStart(3, '0'))
}

/** lays the cockpit over the frame and draws its live parts */
export function drawCockpit(fb, art, live) {
  const { W, H, s, cx } = art
  const B = art.pal.body
  const A = art.pal.hot
  const R = (v) => Math.round(v * s)
  const a = clamp(live.inPlace, 0, 1)
  if (a <= 0) return
  const t = live.time

  // how far each layer is shifted: it slides in as the camera arrives, then sways with the head
  const hx = live.headX * s
  const hy = live.headY * s
  const away = 1 - a
  // (the slide keeps its fraction of a pixel, f, so the layers glide rather than step)
  const off = (near, slide) => {
    const whole = Math.floor(slide)
    return {
      x: -clamp(Math.round(hx * near), -art.pad, art.pad),
      y: -clamp(Math.round(hy * near), -art.pad, art.pad) + whole,
      f: slide - whole,
    }
  }
  const deckSlide = away * (H - art.deckTop + 8) * 1.5
  const oCanopy = off(NEAR.canopy, -away * H * 0.62)
  const oGlass = off(NEAR.glass, away * (H - art.panelTop + 8))
  const oPanel = off(NEAR.panel, away * (H - art.panelTop + 8))
  const oDeck = off(NEAR.deck, deckSlide)
  const oLever = off(NEAR.lever, deckSlide)
  const oStick = off(NEAR.stick, deckSlide)
  const oRear = off(NEAR.rear, -away * H * 0.9)

  // sunlight: a slanted band that crosses the cockpit as the jet turns to and from the sun
  let light = null
  if (live.sunPower > 0.02 && live.sunReach > 0.02) {
    // light from the right lands on the left, and leans the way it is travelling
    light = {
      x: cx - live.sunSide * R(176),
      slope: clamp(Math.tan(live.roll) * 0.9 - live.sunSide * 0.6, -2.4, 2.4),
      half: R(78),
      k: Math.round(58 * live.sunPower * live.sunReach),
      col: live.sunColor,
      y0: art.panelTop,
    }
  }

  // (the hoop is further from the light's path, so it catches less of it)
  const canopyLight = light ? { ...light, k: light.k >> 1 } : null
  lay(fb, art, art.canopy, oCanopy.x, oCanopy.y, oCanopy.f, -art.pad, H + art.pad, canopyLight)
  drawHud(fb, art, live, oGlass.x, oGlass.y)
  lay(fb, art, art.panel, oPanel.x, oPanel.y, oPanel.f, art.panelTop, H + art.pad, light)

  const v = new Sheet(fb, W, H)
  v.ox = oPanel.x
  v.oy = oPanel.y

  // lamp strip: two steady, one winking; all on when the thrusters are open
  for (let i = 0; i < art.lamps.length; i++) {
    const r = art.lamps[i]
    const on = live.boost > 0.25 || i < 2 || (i === 2 && ((t * 2) | 0) % 2 === 0) || (i === 4 && hash(((t * 3) | 0) * 7) > 200)
    if (!on) continue
    v.box(r.x, r.y, r.x + r.w, r.y + r.h, A[4])
    v.box(r.x, r.y, r.x + r.w, r.y + 1, A[5])
  }
  for (let i = 0; i < art.panelKeys.length; i++) {
    const r = art.panelKeys[i]
    if (hash(i * 53 + ((t * (0.7 + i * 0.23)) | 0)) > 150) continue
    v.box(r.x, r.y, r.x + r.w, r.y + r.h, B[3])
  }

  // a sheet of glass over a screen or dial: shaded under its rim, with a slanting reflection
  const glass = (x0, y0, w, h) => {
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

  // radar: the ground round the jet, nose up, under range rings, with a sweep
  {
    const r = art.radar
    const mx = r.x + (r.w >> 1)
    const my = r.y + (r.h >> 1)
    const rad = Math.min(r.w, r.h) * 0.47
    const zoom = 9 / s
    const sweep = (t * 1.6) % (Math.PI * 2)
    for (let y = 0; y < r.h; y++) {
      for (let x = 0; x < r.w; x++) {
        const dx = x - (r.w >> 1)
        const dy = y - (r.h >> 1)
        const d = Math.sqrt(dx * dx + dy * dy)
        const m = live.land(dx * zoom, -dy * zoom)
        let tone = m >= 3 ? 4 : m === 2 ? 3 : m === 1 ? 1 : (y & 1) === 0 ? 0 : 1
        if (m < 2 && (dx === 0 || dy === 0)) tone = 2
        const ring = d / rad
        if (m < 3 && (Math.abs(ring - 1) < 0.5 / rad || Math.abs(ring - 0.66) < 0.5 / rad || Math.abs(ring - 0.33) < 0.5 / rad)) tone = Math.max(tone, m === 2 ? 4 : 2)
        if (d <= rad) {
          let da = sweep - Math.atan2(dx, -dy)
          da -= Math.PI * 2 * Math.floor(da / (Math.PI * 2))
          if (da < 0.12) tone = 5
          else if (da < 0.7 && tone < 5) tone++
        }
        v.put(r.x + x, r.y + y, CRT[tone])
      }
    }
    for (let i = 0; i + 1 < live.blips.length; i += 2) {
      const bx = mx + Math.round(live.blips[i] / zoom)
      const by = my - Math.round(live.blips[i + 1] / zoom)
      if (bx > r.x + 1 && bx < r.x + r.w - 2 && by > r.y + 1 && by < r.y + r.h - 2) v.box(bx, by, bx + 2, by + 2, i < live.friendlyBlips ? rgb(95, 205, 255) : rgb(255, 117, 100))
    }
    for (const [ox, oy] of [[0, -2], [0, -1], [-1, 0], [0, 0], [1, 0], [-2, 1], [2, 1]]) v.put(mx + ox, my + oy, CRT[5])
    for (let i = 0; i < 3; i++) v.box(r.x + 3, r.y + 3 + i * 3, r.x + 3 + (i === 1 ? 9 : 13), r.y + 5 + i * 3, CRT[3])
    for (let i = 0; i < 3; i++) v.box(r.x + r.w - 15, r.y + r.h - 11 + i * 3, r.x + r.w - 3, r.y + r.h - 9 + i * 3, CRT[i === 2 ? 4 : 3])
    v.box(r.x + r.w - 14, r.y + 3, r.x + r.w - 3, r.y + 5, CRT[2])
    glass(r.x, r.y, r.w, r.h)
  }

  // status screen: the jet from above, engine bars, speed and height
  {
    const r = art.status
    for (let y = 0; y < r.h; y++) v.box(r.x, r.y + y, r.x + r.w, r.y + y + 1, CRT[(y & 1) === 0 ? 0 : 1])
    const j = live.jet
    const fit = Math.min((r.h - 8) / j.h, (r.w * 0.5) / j.w)
    const jw = Math.round(j.w * fit)
    const jh = Math.round(j.h * fit)
    const jx = r.x + Math.round(r.w * 0.31) - (jw >> 1)
    const jy = r.y + ((r.h - jh) >> 1)
    const at = (xx, yy) => (xx < 0 || yy < 0 || xx >= jw || yy >= jh ? 0 : j.cells[Math.min(j.h - 1, Math.floor(yy / fit)) * j.w + Math.min(j.w - 1, Math.floor(xx / fit))])
    for (let y = 0; y < jh; y++) {
      for (let x = 0; x < jw; x++) {
        const c = at(x, y)
        if (c === 0) continue
        const rim = at(x - 1, y) === 0 || at(x + 1, y) === 0 || at(x, y - 1) === 0 || at(x, y + 1) === 0
        v.put(jx + x, jy + y, c === 2 ? (rim ? A[2] : A[3]) : c === 3 ? CRT[5] : rim ? CRT[2] : CRT[3])
      }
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
      const filled = Math.round(bh * level)
      for (let y = 0; y < filled; y++) if (y % 3 !== 2) v.box(bx + 1, by + bh - 1 - y, bx + bw - 1, by + bh - y, y > bh * 0.8 ? A[4] : CRT[4])
      v.box(bx, r.y + 2, bx + bw, r.y + 4, CRT[3])
    }
    v.text(r.x + 3, r.y + r.h - 7, String(Math.round(live.speed * 4.2)).padStart(3, '0'), CRT[4])
    v.text(r.x + 3, r.y + 3, String(Math.round(live.alt * 120)).padStart(5, '0'), CRT[4])
    glass(r.x, r.y, r.w, r.h)
  }

  // attitude ball: a sphere of sky over ground with a pitch ladder, turning with the jet
  {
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

  // four dials: speed, height, climb, turn — needles standing off the face, glass on top
  {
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

  // ── the nearer layer: consoles and side walls, then the lever and the stick in front of them
  lay(fb, art, art.deck, oDeck.x, oDeck.y, oDeck.f, 0, H + art.pad, light)
  v.ox = oDeck.x
  v.oy = oDeck.y
  for (let i = 0; i < art.deckKeys.length; i++) {
    const r = art.deckKeys[i]
    if (hash(i * 91 + ((t * (0.9 + i * 0.31)) | 0)) > 150) continue
    v.box(r.x, r.y, r.x + r.w, r.y + r.h, B[3])
  }

  // throttle: the handle rides up its rails as the thrusters open
  {
    v.ox = oLever.x
    v.oy = oLever.y
    const th = art.throttle
    const hyy = Math.round(th.y1 - (th.y1 - th.y0) * clamp(0.18 + 0.82 * live.boost, 0, 1))
    const x0 = th.x - R(11)
    const x1 = th.x + th.w - R(6)
    v.box(th.x - R(7), hyy + R(5), th.x - R(4), H + 12, B[5])
    v.box(th.x - R(4), hyy + R(5), th.x - R(3), H + 12, B[1])
    v.box(th.x + R(10), hyy + R(5), th.x + R(13), H + 12, B[5])
    v.box(th.x + R(13), hyy + R(5), th.x + R(14), H + 12, B[1])
    // its shadow on the quadrant, then the grip: a rounded bar, bright on top
    v.box(x0 + R(3), hyy + R(9), x1 + R(3), hyy + R(12), BLACK)
    v.box(x0 - 1, hyy - 1, x1 + 1, hyy + R(9) + 1, B[0])
    v.box(x0, hyy, x1, hyy + R(9), A[3])
    v.box(x0, hyy, x1, hyy + Math.max(1, R(1.5)), A[4])
    v.box(x0 + 1, hyy + 1, x1 - 1, hyy + Math.max(2, R(3)), A[5])
    v.box(x0, hyy + R(6), x1, hyy + R(9), A[2])
    v.box(x0, hyy + R(8), x1, hyy + R(9), A[1])
    v.box(x1 - R(5), hyy + 1, x1 - R(4), hyy + R(8), A[2])
  }

  // stick: the nearest thing on the panel side, standing up in front of the instruments.
  // It leans with the turn and the climb, pivoting far below the frame.
  {
    v.ox = oStick.x
    v.oy = oStick.y
    const topY = art.stick.y - Math.round(clamp(live.climb, -1, 1) * R(3))
    const lean = clamp(live.turn, -1, 1) * R(9)
    const reach = H + R(40) - topY
    const headH = Math.max(7, R(14))
    const gripH = Math.max(8, R(17))
    const fold = Math.max(3, R(5))
    const bottom = H + art.pad
    // its shadow, thrown down and to the right on to the consoles
    for (let y = topY + R(4); y < bottom; y++) {
      const x = Math.round(art.stick.x + lean * (1 - (y - topY) / reach)) + R(5)
      const d = y - topY
      const hw = d < headH ? R(12) : d < headH + gripH ? R(8) : R(12) + Math.floor((d - headH - gripH) / fold) * R(3)
      for (let i = -hw; i <= hw; i++) if (((x + i + y) & 1) === 0) v.tint(x + i, y + R(3), BLACK, 150)
    }
    for (let y = topY; y < bottom; y++) {
      const d = y - topY
      const x = Math.round(art.stick.x + lean * (1 - d / reach))
      if (d < headH) {
        // the head: a rounded block, lit along its top
        const round = d < 2 ? 2 - d : d > headH - 2 ? 1 : 0
        const hw = R(12) - round
        for (let i = -hw; i <= hw; i++) {
          const f = i / hw
          v.put(x + i, y, d === 0 ? B[5] : d < Math.max(2, R(3)) ? B[6] : d > headH - Math.max(2, R(3)) ? B[1] : f < -0.8 ? B[5] : f > 0.78 ? B[1] : f > 0.3 ? B[2] : B[3])
        }
        v.put(x - hw - 1, y, B[0])
        v.put(x + hw + 1, y, B[0])
      } else if (d < headH + gripH) {
        // the grip: a column with finger grooves, bright down its left and dark down its right
        const hw = R(8)
        const groove = (d - headH) % Math.max(3, R(4)) === Math.max(2, R(3))
        for (let i = -hw; i <= hw; i++) {
          const f = i / hw
          let col = f < -0.8 ? B[2] : f < -0.45 ? B[5] : f < -0.05 ? B[4] : f < 0.45 ? B[3] : f < 0.8 ? B[1] : B[0]
          if (groove) col = f < -0.05 ? B[2] : B[0]
          v.put(x + i, y, col)
        }
        v.put(x - hw - 1, y, B[0])
        v.put(x + hw + 1, y, B[0])
        if (d === headH) for (let i = -hw; i <= hw; i++) v.put(x + i, y, B[0]) // under the head
      } else {
        // the rubber boot: folds that widen towards the floor
        const n = Math.floor((d - headH - gripH) / fold)
        const within = (d - headH - gripH) % fold
        const hw = R(12) + n * R(3) - (within === 0 ? 1 : 0)
        for (let i = -hw; i <= hw; i++) {
          const f = i / hw
          v.put(x + i, y, within === 0 ? (f < 0.2 ? B[4] : B[2]) : within === fold - 1 ? B[0] : f < -0.55 ? B[2] : f > 0.5 ? B[0] : B[1])
        }
        v.put(x - hw - 1, y, B[0])
        v.put(x + hw + 1, y, B[0])
      }
    }
    // outline over the head, then its buttons: one dark, one that lights with the thrusters
    const hx0 = Math.round(art.stick.x + lean)
    v.box(hx0 - R(12) + 2, topY - 1, hx0 + R(12) - 1, topY, B[0])
    v.disc(hx0 - R(6), topY + R(7) + 1, Math.max(2, R(4.2)), B[0])
    v.disc(hx0 - R(6), topY + R(7), Math.max(2, R(3.4)), B[2])
    v.disc(hx0 - R(6) - 1, topY + R(7) - 1, Math.max(1, R(1.4)), B[6])
    v.disc(hx0 + R(6), topY + R(7) + 1, Math.max(2, R(4.2)), B[0])
    v.disc(hx0 + R(6), topY + R(7), Math.max(2, R(3.4)), live.boost > 0.3 ? A[5] : A[3])
    v.put(hx0 + R(6) - 1, topY + R(7) - 1, live.boost > 0.3 ? WHITE : A[5])
  }

  // the frame behind your head, nearest of all
  lay(fb, art, art.rear, oRear.x, oRear.y, oRear.f, -art.pad, art.rearBottom + 1, null)
}
