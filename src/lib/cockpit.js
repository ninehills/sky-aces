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

import { instruments } from './cockpit-instruments.js'
import { rgb, WHITE, GLINT, GLYPHS, Sheet } from './cockpit-art.js'
import { BAYER, blend as mix } from './eject/pixels.js'
import { clamp, hash8 as hash } from './eject/math.js'

export { buildCockpit } from './cockpit-art.js'

const BLACK = rgb(0, 0, 0)
const HUD = rgb(120, 255, 164)
const GLASS = rgb(170, 226, 255)

// how much each layer shifts as the head moves: the nearer it is, the more
const NEAR = { canopy: 0.3, glass: 0.5, panel: 0.72, deck: 1, lever: 1.12, stick: 1.32, rear: 1.65 }

const fractures = [
  [[0, 0], [-5, -3], [-12, -2], [-14, -6], [-27, -9]],
  [[0, 0], [-3, 5], [-3, 12], [-8, 15], [-11, 25]],
  [[0, 0], [5, 2], [11, -2], [18, 1], [29, -3]],
  [[0, 0], [1, -6], [-2, -10], [-1, -16], [-7, -28]],
  [[-12, -2], [-14, 3], [-23, 5], [-26, 10], [-41, 9]],
  [[-8, 15], [-17, 18], [-19, 28], [-24, 33], [-26, 49]],
  [[0, 0], [-12, -2], [-3, 5], [5, 2], [1, -6], [-5, -3]],
  [[0, 0], [6, 8], [6, 15], [15, 21], [17, 29], [21, 33]],
  [[-1, -16], [4, -21], [3, -26], [9, -34], [21, -36]],
]

function drawCracks(fb, art, live, offset) {
  const { W, H, s, cx } = art
  const side = Math.sign(live.damage)
  const severe = Math.abs(live.damage) > 2
  const x = cx + side * Math.min(cx * 0.76, s * 143) + offset.x
  const y = 88 * s + offset.y
  const opacity = Math.round(live.inPlace * ((severe ? 148 : 112) + 80 * live.discharge))
  for (let n = 0; n < (severe ? fractures.length : 4); n++) {
    const line = fractures[n]
    for (let i = 1; i < line.length; i++) {
      const a = line[i - 1], b = line[i]
      const steps = Math.ceil(Math.hypot(a[0] - b[0], a[1] - b[1]) * s)
      const weight = Math.round(opacity * (1 - 0.64 * i / line.length))
      for (let k = 0; k < steps; k++) {
        const px = Math.round(x + side * (a[0] + (b[0] - a[0]) * k / steps) * s)
        const py = Math.round(y + (a[1] + (b[1] - a[1]) * k / steps) * s)
        if (px < 0 || px >= W || py < 0 || py >= H - 1) continue
        const at = py * W + px
        fb[at] = mix(fb[at], GLASS, weight)
        if (i <= 2) fb[at + W] = mix(fb[at + W], BLACK, weight >> 1)
      }
    }
  }
}

function sunBand(fb, row, left, right, xa, xb, sh0, sh1, light, dither) {
  const begin = Math.max(left, Math.ceil(xa))
  const end = Math.min(right, Math.ceil(xb))
  if (light.discharge) {
    const center = (xa + xb) * 0.5
    const falloff = light.k / (light.half * light.half)
    for (let x = begin; x < end; x++) {
      const strength = light.k - (x - center) ** 2 * falloff
      const k = Math.floor((strength + BAYER[dither | (x & 3)]) / 16) * 16
      if (k > 0) fb[row + x] = mix(fb[row + x], light.col, k)
    }
    return
  }
  const rim0 = Math.ceil(xa + 4)
  const rim1 = Math.ceil(xb - 4)
  for (let x = begin; x < end; x++) {
    if (x >= sh0 && x < sh1) continue
    if ((x < rim0 || x >= rim1) && BAYER[dither | (x & 3)] > Math.min(x - xa, xb - x) * 4) continue
    fb[row + x] = mix(fb[row + x], light.col, light.k)
  }
}

function lay(fb, art, layer, dx, dy, fy, top, bottom, light) {
  if (fy > 0.004 && fy < 0.996) {
    slideLayer(fb, art, layer.pixels, dx, dy, Math.round(fy * 256), top, bottom, light)
    return
  }
  if (fy >= 0.996) dy++
  const { pixels, spans, rows, strips } = layer
  const { W, H, aw, ah, pad } = art
  const y0 = Math.max(0, top + dy, dy - pad)
  const y1 = Math.min(H, bottom + dy, ah + dy - pad)
  const offset = dx - pad
  for (let ty = y0; ty < y1; ty++) {
    const sy = ty - dy + pad
    const start = rows[sy], stop = rows[sy + 1]
    if (start === stop) continue
    const i = sy * aw - offset, row = ty * W
    const mid = light ? light.x + (ty - light.y0) * light.slope : 0
    for (let run = start; run < stop; run += 2) {
      const x0 = spans[run] + offset
      const x1 = spans[run + 1] + offset
      const left = Math.max(0, x0), right = Math.min(W, x1)
      if (right <= left) continue
      const strip = strips[run >> 1]
      if (strip && x0 >= 0 && x1 <= W) fb.set(strip, row + x0)
      else for (let x = left; x < right; x++) fb[row + x] = pixels[i + x]
      if (!light || right <= mid - light.half || left >= mid + light.half) continue
      sunBand(fb, row, left, right, mid - light.half, mid + light.half,
        mid - light.half * 0.22, mid + light.half * 0.02, light, (ty & 3) << 2)
    }
  }
}

function slideLayer(fb, art, src, dx, dy, w1, top, bottom, light) {
  const { W, H, aw, ah, pad } = art
  const y0 = Math.max(0, top + dy)
  const y1 = Math.min(H, bottom + dy + 1)
  for (let ty = y0; ty < y1; ty++) {
    const sy = ty - dy + pad
    if (sy < 0 || sy > ah) continue
    let i = sy * aw + pad - dx
    let o = ty * W
    const mid = light ? light.x + (ty - light.y0) * light.slope : 0
    for (let x = 0; x < W; x++, o++, i++) {
      let c = sy < ah ? src[i] : 0
      const up = sy ? src[i - aw] : 0
      if ((up | c) === 0) continue
      let cover = 256
      if (up !== c) {
        if (up === 0) cover = 256 - w1
        else if (c === 0) { c = up; cover = w1 }
        else c = mix(c, up, w1)
      }
      if (light?.discharge) {
        const fade = 1 - ((x - mid) / light.half) ** 2
        if (fade > 0) c = mix(c, light.col, Math.round(light.k * fade))
      } else if (light && (x < mid - light.half * 0.22 || x >= mid + light.half * 0.02)) {
        const edge = light.half - Math.abs(x - mid)
        if (edge > 0 && (edge >= 4 || BAYER[((ty & 3) << 2) | (x & 3)] <= edge * 4)) c = mix(c, light.col, light.k)
      }
      fb[o] = cover === 256 ? c : mix(fb[o], c, cover)
    }
  }
}

function glassStrip(fb, begin, end, weight) {
  const k = 256 - weight
  const rb = (GLASS & 0xff00ff) * weight
  const g = (GLASS & 0x00ff00) * weight
  for (let i = begin; i < end; i++) {
    const bg = fb[i]
    const alpha = 255 - (((255 - (bg >>> 24)) * k) >> 8)
    fb[i] = (alpha << 24) | ((((bg & 0xff00ff) * k + rb) >>> 8) & 0xff00ff)
      | ((((bg & 0x00ff00) * k + g) >>> 8) & 0x00ff00)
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
  const sheenLeft = R(4), sheenRight = R(10)
  const mist = (10 * k) >> 8, shine = (30 * k) >> 8
  live.pane?.(cx + gx, top, bot, halfTop, halfBot, sheenLeft, sheenRight, k)
  for (let y = Math.max(0, top); y < Math.min(H, bot); y++) {
    const h = Math.round(edge(y))
    const xa = Math.max(0, cx + gx - h)
    const xb = Math.min(W - 1, cx + gx + h)
    const start = y * W + xa, end = y * W + xb + 1
    const drift = (y - top) * 0.12
    const a = Math.min(end, start + sheenLeft + Math.floor(drift) + 1)
    const b = Math.min(end, start + sheenRight + Math.ceil(drift))
    if (!live.pane) {
      glassStrip(fb, start, a, mist)
      glassStrip(fb, a, b, shine)
      glassStrip(fb, b, end, mist)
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
  if (live.discharge > 0.05) {
    light = {
      x: cx - live.dischargeSide * R(158),
      slope: live.dischargeSide * -0.65,
      half: R(209),
      discharge: true,
      k: Math.round(153 * live.discharge),
      col: rgb(159, 198, 255),
      y0: art.panelTop,
    }
  } else if (live.sunPower > 0.02 && live.sunReach > 0.02) {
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
  const canopyLight = light && live.discharge <= 0.05 ? { ...light, k: light.k >> 1 } : light
  if (Math.abs(live.damage) >= 2) drawCracks(fb, art, live, oCanopy)
  if (!live.panel) lay(fb, art, art.canopy, oCanopy.x, oCanopy.y, oCanopy.f, -art.pad, H + art.pad, canopyLight)
  drawHud(fb, art, live, oGlass.x, oGlass.y)
  if (live.panel) live.panel(fb, art, [oCanopy, oPanel, oDeck, oRear], light, live.clear)
  else lay(fb, art, art.panel, oPanel.x, oPanel.y, oPanel.f, art.panelTop, H + art.pad, light)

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

  instruments(v, art, live)

  // ── the nearer layer: consoles and side walls, then the lever and the stick in front of them
  if (!live.panel) lay(fb, art, art.deck, oDeck.x, oDeck.y, oDeck.f, 0, H + art.pad, light)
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
  if (!live.panel) lay(fb, art, art.rear, oRear.x, oRear.y, oRear.f, -art.pad, art.rearBottom + 1, null)
}
