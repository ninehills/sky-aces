import { clamp, hash8 as hash } from './eject/math.js'
import { blend as mix } from './eject/pixels.js'

export const rgb = (r, g, b) => ((255 << 24) | (b << 16) | (g << 8) | r) >>> 0
export const CRT = [rgb(3, 20, 13), rgb(5, 34, 22), rgb(10, 66, 40), rgb(22, 150, 78), rgb(70, 226, 126), rgb(186, 255, 210)]
const BRASS = [rgb(120, 86, 26), rgb(206, 158, 54), rgb(255, 222, 120)]
export const LAMP = [rgb(110, 84, 26), rgb(255, 206, 84), rgb(255, 244, 190)]
export const WHITE = rgb(255, 255, 255)
export const GLINT = rgb(232, 246, 255)

// 3 × 5 pixel digits and letters; each row is three bits, left pixel first
export const GLYPHS = {
  '0': [7, 5, 5, 5, 7], '1': [2, 6, 2, 2, 7], '2': [7, 1, 7, 4, 7], '3': [7, 1, 7, 1, 7], '4': [5, 5, 7, 1, 1],
  '5': [7, 4, 7, 1, 7], '6': [7, 4, 7, 5, 7], '7': [7, 1, 1, 2, 2], '8': [7, 5, 7, 5, 7], '9': [7, 5, 7, 1, 7],
}

/** a small drawing surface over a pixel buffer; (ox, oy) moves everything drawn on it */
export class Sheet {
  buf
  W
  H
  ox = 0
  oy = 0
  constructor(buf, W, H) {
    this.buf = buf
    this.W = W
    this.H = H
  }
  put(x, y, col) {
    x += this.ox
    y += this.oy
    if (x >= 0 && y >= 0 && x < this.W && y < this.H) this.buf[y * this.W + x] = col
  }
  /** blend a colour over what is there (k of 256) */
  tint(x, y, col, k) {
    x += this.ox
    y += this.oy
    if (x >= 0 && y >= 0 && x < this.W && y < this.H) {
      const o = y * this.W + x
      this.buf[o] = mix(this.buf[o], col, k)
    }
  }
  get(x, y) {
    x += this.ox
    y += this.oy
    return x >= 0 && y >= 0 && x < this.W && y < this.H ? this.buf[y * this.W + x] : 0
  }
  /** filled box; right and bottom edges are not included */
  box(x0, y0, x1, y1, col) {
    x0 += this.ox
    x1 += this.ox
    y0 += this.oy
    y1 += this.oy
    if (x0 < 0) x0 = 0
    if (y0 < 0) y0 = 0
    if (x1 > this.W) x1 = this.W
    if (y1 > this.H) y1 = this.H
    if (x0 >= x1) return
    for (let y = y0; y < y1; y++) this.buf.fill(col, y * this.W + x0, y * this.W + x1)
  }
  line(xa, ya, xb, yb, col) {
    const n = Math.max(1, Math.ceil(Math.max(Math.abs(xb - xa), Math.abs(yb - ya))))
    for (let i = 0; i <= n; i++) this.put(Math.round(xa + ((xb - xa) * i) / n), Math.round(ya + ((yb - ya) * i) / n), col)
  }
  disc(cx, cy, r, col) {
    const ri = Math.ceil(r)
    for (let dy = -ri; dy <= ri; dy++) for (let dx = -ri; dx <= ri; dx++) if (dx * dx + dy * dy <= r * r) this.put(cx + dx, cy + dy, col)
  }
  text(x, y, str, col) {
    for (let i = 0; i < str.length; i++) {
      const g = GLYPHS[str[i]]
      if (!g) continue
      for (let r = 0; r < 5; r++) for (let c = 0; c < 3; c++) if (g[r] & (4 >> c)) this.put(x + i * 4 + c, y + r, col)
    }
  }
  /** a raised plate: lit along the top and left, dark along the bottom and right */
  plate(x0, y0, x1, y1, face, lit, dark) {
    this.box(x0, y0, x1, y1, face)
    this.box(x0, y0, x1, y0 + 1, lit)
    this.box(x0, y0, x0 + 1, y1, lit)
    this.box(x0, y1 - 1, x1, y1, dark)
    this.box(x1 - 1, y0, x1, y1, dark)
  }
  /** a well sunk into the surface: shadowed along the top and left, lit along the bottom and right */
  well(x0, y0, x1, y1, face, lit, dark) {
    this.box(x0, y0, x1, y1, face)
    this.box(x0, y0, x1, y0 + 2, dark)
    this.box(x0, y0, x0 + 2, y1, dark)
    this.box(x0 + 1, y1 - 1, x1, y1, lit)
    this.box(x1 - 1, y0 + 1, x1, y1, lit)
  }
  /** a screw head */
  bolt(x, y, lit, dark) {
    this.put(x, y, lit)
    this.put(x + 1, y, dark)
    this.put(x, y + 1, dark)
    this.put(x + 1, y + 1, dark)
  }
}

function foreground(pixels, width, height) {
  const spans = []
  const strips = []
  const rows = new Uint32Array(height + 1)
  for (let y = 0; y < height; y++) {
    const start = y * width
    let x = 0
    while (x < width) {
      while (x < width && !pixels[start + x]) x++
      if (x === width) break
      spans.push(x)
      while (x < width && pixels[start + x]) x++
      const left = spans[spans.length - 1]
      strips.push(x - left >= 48 ? pixels.subarray(start + left, start + x) : null)
      spans.push(x)
    }
    rows[y + 1] = spans.length
  }
  return { pixels, rows, strips, spans: new Uint32Array(spans) }
}

/** paints the fixed parts of the cockpit for a frame of W × H */
export function buildCockpit(W, H, pal) {
  const s = H / 300
  const cx = W >> 1
  const pad = Math.ceil(14 * s) + 3
  const aw = W + pad * 2
  const ah = H + pad * 2
  const R = (v) => Math.round(v * s)
  const X = (u) => cx + Math.round(u * s)
  const B = pal.body
  const A = pal.hot
  const layer = () => {
    const buf = new Uint32Array(aw * ah)
    const sh = new Sheet(buf, aw, ah)
    sh.ox = pad
    sh.oy = pad
    return sh
  }
  const rv = layer()
  const cv = layer()
  const pv = layer()
  const kv = layer()
  const P = 2.5
  const inside = (dx, dy, ax, ay) => Math.pow(Math.abs(dx) / ax, P) + Math.pow(Math.abs(dy) / ay, P)

  // ── the frame behind your head: the nearest thing, a dark edge in the top corners
  let rearBottom = 0
  {
    const oy = 252 * s
    const rx = 280 * s
    const ry = 276 * s
    for (let y = -pad; y < H; y++) {
      const dy = oy - y
      if (dy <= 0) break
      for (let x = -pad; x < W + pad; x++) {
        const v = inside(x - cx, dy, rx, ry)
        if (v <= 1) continue
        const f = (Math.pow(v, 1 / P) - 1) * rx // px beyond the opening
        const n = hash(x * 71 + y * 409)
        rv.put(x, y, f < 1.2 ? B[5] : f < 2.4 + s ? B[3] : f < 2.4 + 6 * s ? (n < 20 ? B[1] : B[2]) : n > 248 ? B[2] : B[1])
        if (y > rearBottom) rearBottom = y
      }
    }
    // padding studs along its edge
    for (let i = 0; i < 40; i++) {
      const ang = (i / 40) * Math.PI
      const m = 1 + (9 * s) / rx
      const bx = Math.round(cx + Math.sign(Math.cos(ang)) * Math.pow(Math.abs(Math.cos(ang)), 2 / P) * rx * m)
      const by = Math.round(oy - Math.pow(Math.abs(Math.sin(ang)), 2 / P) * ry * m)
      if (rv.get(bx, by) !== 0) rv.bolt(bx, by, B[5], B[0])
    }
  }

  // ── canopy hoop: a thick bar bent round the glass, in riveted sections, some painted
  {
    const oy = 236 * s
    const rx = 226 * s
    const ry = 228 * s
    const bar = Math.max(6, 13 * s)
    const SECTIONS = 15
    const PAINTED = [1, 4, 7, 10, 13]
    for (let y = -pad; y < H + pad; y++) {
      const dy = oy - y
      if (dy <= 0) break
      for (let x = -pad; x < W + pad; x++) {
        const dx = x - cx
        const vi = inside(dx, dy, rx, ry)
        if (vi <= 1) continue
        const vo = inside(dx, dy, rx + bar, ry + bar)
        if (vo > 1) continue
        // how far across the bar (0 at the glass, 1 at the outside)
        const f = clamp((Math.pow(vi, 1 / P) - 1) / ((rx + bar) / rx - 1), 0, 1)
        const part = (Math.atan2(dy / ry, dx / rx) / Math.PI) * SECTIONS
        const sec = Math.floor(part)
        const along = part - sec
        const n = hash(x * 131 + y * 977)
        const seam = along < 0.035 || along > 0.965
        // a round bar: bright where it turns to the light, dark underneath
        let col
        if (seam) col = B[0]
        else if (f < 0.08) col = B[2]
        else if (f < 0.2) col = B[6]
        else if (f < 0.34) col = B[5]
        else if (f < 0.66) col = n < 14 ? B[3] : B[4]
        else if (f < 0.86) col = B[2]
        else col = B[0]
        // paint, chipped at the edges and seams
        if (!seam && PAINTED.indexOf(sec) >= 0 && f > 0.14 && f < 0.86) {
          const edge = Math.min(along, 1 - along) * 9 + Math.min(f - 0.14, 0.86 - f) * 5
          if (n > 70 - edge * 150) col = f < 0.3 ? A[5] : f < 0.42 ? A[4] : f < 0.68 ? A[3] : A[2]
        } else if (!seam && f > 0.24 && f < 0.8 && n > 249) {
          col = A[2] // a fleck of old paint
        }
        cv.put(x, y, col)
      }
    }
    // screws either side of every seam
    for (let i = 1; i < SECTIONS; i++) {
      for (const off of [-0.09, 0.09]) {
        const ang = ((i + off) / SECTIONS) * Math.PI
        const m = 1 + bar / (2 * rx)
        const bx = Math.round(cx + Math.sign(Math.cos(ang)) * Math.pow(Math.abs(Math.cos(ang)), 2 / P) * rx * m)
        const by = Math.round(oy - Math.pow(Math.abs(Math.sin(ang)), 2 / P) * ry * m)
        if (cv.get(bx, by) !== 0) cv.bolt(bx - 1, by - 1, B[7], B[0])
      }
    }
    // lamp housing at the top of the hoop
    {
      const ty = Math.round(oy - ry - bar)
      const w = R(26)
      for (let y = -pad; y < R(21); y++) {
        const inset = Math.max(0, Math.round(y * 0.45))
        cv.box(cx - w + inset, ty + y, cx + w - inset, ty + y + 1, y < 2 ? B[5] : y > R(21) - 3 ? B[1] : B[3])
        cv.put(cx - w + inset, ty + y, B[0])
        cv.put(cx + w - inset - 1, ty + y, B[0])
      }
      cv.box(cx - R(14), ty + R(7), cx + R(14), ty + R(13), B[0])
      cv.box(cx - R(12), ty + R(8), cx + R(12), ty + R(12), A[4])
      cv.box(cx - R(12), ty + R(8), cx + R(12), ty + R(9), A[5])
      cv.bolt(cx - R(21), ty + R(5), B[7], B[0])
      cv.bolt(cx + R(19), ty + R(5), B[7], B[0])
    }
    // latches on either side
    for (const side of [-1, 1]) {
      const ly = Math.round(118 * s)
      const hw = rx * Math.pow(1 - Math.pow((oy - ly) / ry, P), 1 / P)
      const lx = Math.round(cx + side * (hw + bar * 0.35))
      cv.box(lx - R(5), ly - R(9), lx + R(5), ly + R(9), B[0])
      cv.box(lx - R(4), ly - R(8), lx + R(4), ly + R(8), A[3])
      cv.box(lx - R(4), ly - R(8), lx + R(4), ly - R(6), A[5])
      cv.box(lx - R(4), ly + R(5), lx + R(4), ly + R(8), A[2])
      cv.bolt(lx - 1, ly - 1, B[7], B[0])
    }
    // glints on the glass: diagonal streaks inside the hoop and out towards the corners
    for (const side of [-1, 1]) {
      for (const [u0, v0, u1, v1, wide] of [[-152, 66, -124, 38, 3], [-141, 72, -127, 58, 2], [-190, 40, -170, 20, 3], [-197, 54, -184, 41, 2], [-178, 44, -172, 38, 1]]) {
        const n = Math.max(1, Math.round(Math.abs(u1 - u0) * s))
        for (let i = 0; i <= n; i++) {
          for (let k = 0; k < Math.max(1, Math.round(wide * s)); k++) {
            const x = Math.round(cx + side * (u0 + ((u1 - u0) * i) / n) * s) + k * side
            const y = Math.round((v0 + ((v1 - v0) * i) / n) * s) + k
            if (cv.get(x, y) !== 0) continue
            // solid at its core, broken at the edges and the ends
            const ends = Math.min(i, n - i) < 2
            if (k === 0 && !ends ? true : ((x + y) & 1) === 0) cv.put(x, y, GLINT)
          }
        }
      }
    }
  }

  // ── instrument panel: a hooded shelf (the glare shield) over an upright face
  const topOf = (u) => {
    const a = Math.abs(u)
    if (a <= 58) return 168
    if (a <= 74) return 168 + ((a - 58) / 16) * 11
    if (a <= 92) return 179
    if (a <= 104) return 179 - ((a - 92) / 12) * 9
    if (a <= 206) return 170 + (a - 104) * 0.02
    return 172 + ((a - 206) / 16) * 10
  }
  const G = Math.max(5, R(11)) // depth of the shelf, as seen from the seat
  let panelTop = H
  for (let x = -pad; x < W + pad; x++) {
    const u = (x - cx) / s
    if (Math.abs(u) > 232) continue
    const top = Math.round(topOf(u) * s)
    if (top < panelTop) panelTop = top
    for (let y = top; y < H + pad; y++) {
      const d = y - top
      const n = hash(x * 53 + y * 311)
      let col
      if (d < G) {
        // the top of the shelf, running away towards the glass: its far edge catches the sky
        const near = d / G
        const ray = Math.abs(u) / (15 + near * 9)
        const groove = ray - Math.floor(ray) < 0.07
        col = d === 0 ? B[6] : d === 1 ? B[4] : groove ? B[0] : near < 0.45 ? (n > 236 ? B[3] : B[2]) : B[1]
        // worn paint out at its far edge
        if (d > 0 && d < G * 0.5 && hash((x >> 3) * 7 + 5) > 208 && n > 120) col = d < 3 ? A[3] : A[2]
      } else if (d < G + 2) {
        col = d === G ? B[5] : B[3] // the rolled lip of the hood
      } else if (d < G + 4) {
        col = B[0] // its underside
      } else {
        // the upright face, in the hood's shadow at the top and darker again towards the floor
        const below = d - G - 4
        const shade = below < R(4) ? 0 : below < R(8) ? (((x + y) & 1) === 0 ? 0 : 1) : 1
        const v = y / s
        col = shade === 0 ? B[0] : v > 262 ? B[0] : v > 250 ? (((x + y) & 1) === 0 ? B[0] : B[1]) : v > 222 ? B[1] : ((x + y) & 3) === 0 ? B[1] : B[2]
        if (shade === 1 && n > 251) col = B[3]
      }
      pv.put(x, y, col)
    }
  }
  // grilles let into the shelf
  for (const side of [-1, 1]) {
    for (let i = 0; i < 5; i++) {
      const gx = X(side * (150 + i * 5))
      pv.box(gx, R(173), gx + Math.max(1, R(2)), R(179), B[0])
    }
  }

  // lamp strip and vents on the hood of the centre console
  const lamps = []
  pv.well(X(-34), R(183), X(34), R(191), B[0], B[4], B[0])
  for (let i = 0; i < 5; i++) {
    const r = { x: X(-30 + i * 12.4), y: R(185), w: Math.max(4, R(10)), h: Math.max(3, R(5)) }
    lamps.push(r)
    pv.box(r.x, r.y, r.x + r.w, r.y + r.h, A[1])
  }
  for (const side of [-1, 1]) for (let i = 0; i < 4; i++) pv.box(X(side * (41 + i * 4)), R(184), X(side * (41 + i * 4)) + 1, R(190), B[0])

  // the two screens, sunk into thick bezels with keys along the bottom
  const panelKeys = []
  const screen = (u0) => {
    const x0 = X(u0)
    const x1 = X(u0 + 100)
    const y0 = R(193)
    const y1 = R(261)
    // the bezel stands proud of the face and throws a shadow down and to the right
    pv.box(x0 + 2, y0 + 2, x1 + 3, y1 + 3, B[0])
    pv.plate(x0, y0, x1, y1, B[3], B[6], B[1])
    pv.box(x0 + 1, y0 + 1, x1 - 1, y0 + 2, B[5])
    pv.box(x0 + 2, y0 + 2, x1 - 2, y1 - 2, B[3])
    const m = Math.max(4, R(7))
    const r = { x: x0 + m, y: y0 + m - 1, w: x1 - x0 - m * 2, h: y1 - y0 - m * 2 - R(3) }
    pv.well(r.x - 3, r.y - 3, r.x + r.w + 3, r.y + r.h + 3, B[1], B[5], B[0])
    pv.box(r.x - 1, r.y - 1, r.x + r.w + 1, r.y + r.h + 1, B[0])
    pv.box(r.x, r.y, r.x + r.w, r.y + r.h, CRT[0])
    for (const [bx, by] of [[x0 + 3, y0 + 3], [x1 - 5, y0 + 3], [x0 + 3, y1 - 5], [x1 - 5, y1 - 5]]) pv.bolt(bx, by, B[7], B[0])
    for (let i = 0; i < 6; i++) {
      const k = { x: r.x + R(4) + i * Math.round(r.w / 6.4), y: y1 - R(7), w: Math.max(3, R(7)), h: Math.max(2, R(3)) }
      pv.box(k.x, k.y + 1, k.x + k.w + 1, k.y + k.h + 1, B[0])
      pv.box(k.x, k.y, k.x + k.w, k.y + k.h, B[5])
      pv.box(k.x, k.y, k.x + k.w, k.y + 1, B[7])
      if (i === 1 || i === 4) panelKeys.push(k)
    }
    return r
  }
  const radar = screen(-206)
  const status = screen(106)

  // centre plate: the attitude ball with four small dials round it, each sunk in its own well
  pv.box(X(-100) + 2, R(193) + 2, X(100) + 3, R(262) + 3, B[0])
  pv.plate(X(-100), R(193), X(100), R(262), B[2], B[5], B[0])
  for (const [bu, bv] of [[-97, 196], [94, 196], [-97, 257], [94, 257]]) pv.bolt(X(bu), R(bv), B[7], B[0])
  const ball = { x: cx, y: R(228), r: R(25) }
  {
    const ro = ball.r + Math.max(4, R(8))
    for (let dy = -ro - 3; dy <= ro + 3; dy++) {
      for (let dx = -ro - 3; dx <= ro + 3; dx++) {
        const d = Math.sqrt(dx * dx + dy * dy)
        if (d > ro + 3) continue
        let col
        if (d > ro + 1) {
          // shadow thrown by the raised ring
          if (dx + dy < ro * 0.4) continue
          col = B[0]
        } else if (d > ro) col = B[0]
        else if (d > ball.r + 2) {
          // the ring: a turned bevel, bright where it faces the light
          const lightSide = (-dx - dy) / (d * 1.4142 + 0.001)
          col = lightSide > 0.55 ? B[7] : lightSide > 0.1 ? B[5] : lightSide > -0.45 ? B[4] : B[2]
        } else col = B[0]
        pv.put(ball.x + dx, ball.y + dy, col)
      }
    }
    const rb = ball.r + Math.max(3, R(5))
    for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      const bx = Math.round(ball.x + sx * rb * 0.7071)
      const by = Math.round(ball.y + sy * rb * 0.7071)
      pv.put(bx, by, BRASS[2])
      pv.put(bx + 1, by, BRASS[1])
      pv.put(bx, by + 1, BRASS[1])
      pv.put(bx + 1, by + 1, BRASS[0])
    }
    // pointer at the top, knob at the bottom
    const ph = Math.max(3, R(5))
    for (let i = 0; i < ph; i++) pv.box(ball.x - i, ball.y - ro + ph - i, ball.x + i + 1, ball.y - ro + ph - i + 1, i === 0 ? BRASS[2] : BRASS[1])
    pv.box(ball.x - R(6), ball.y + ro - R(2), ball.x + R(6) + 2, ball.y + ro + R(4), B[0])
    pv.box(ball.x - R(6), ball.y + ro - R(3), ball.x + R(6) + 1, ball.y + ro + R(3), BRASS[1])
    pv.box(ball.x - R(6), ball.y + ro - R(3), ball.x + R(6) + 1, ball.y + ro - R(2), BRASS[2])
    pv.box(ball.x - R(6), ball.y + ro + R(2), ball.x + R(6) + 1, ball.y + ro + R(3), BRASS[0])
    for (let i = -R(5); i <= R(5); i += 2) pv.put(ball.x + i, ball.y + ro, BRASS[0])
  }
  const dials = []
  for (const [du, dvv] of [[-72, 211], [-72, 246], [72, 211], [72, 246]]) {
    const d = { x: X(du), y: R(dvv), r: Math.max(6, R(12)) }
    dials.push(d)
    for (let dy = -d.r - 3; dy <= d.r + 4; dy++) {
      for (let dx = -d.r - 3; dx <= d.r + 4; dx++) {
        const dd = Math.sqrt(dx * dx + dy * dy)
        if (dd > d.r + 3.5) continue
        let col
        if (dd > d.r + 2) {
          if (dx + dy < d.r * 0.5) continue
          col = B[0] // shadow of the rim
        } else if (dd > d.r) col = -dx - dy > d.r * 0.4 ? B[7] : -dx - dy > -d.r * 0.5 ? B[5] : B[2]
        else if (dd > d.r - 1.5) col = B[0]
        // the face sits deep: the rim shades its upper left
        else col = dd > d.r - 4 && -dx - dy > d.r * 0.3 ? B[0] : B[1]
        pv.put(d.x + dx, d.y + dy, col)
      }
    }
    for (let i = 0; i < 10; i++) {
      const an = (-225 + i * 30) * (Math.PI / 180)
      pv.put(Math.round(d.x + Math.cos(an) * (d.r - 3)), Math.round(d.y + Math.sin(an) * (d.r - 3)), i > 7 ? A[4] : B[7])
    }
  }
  // push-buttons between the dials: raised, each with its own shadow
  for (const side of [-1, 1]) {
    for (let j = 0; j < 2; j++) {
      for (let i = 0; i < 2; i++) {
        const k = { x: X(side * 72) - R(8) + i * R(9), y: R(224) + j * R(6), w: Math.max(4, R(7)), h: Math.max(3, R(5)) }
        const lit = (i + j) % 2 === 0
        pv.box(k.x - 1, k.y - 1, k.x + k.w + 2, k.y + k.h + 2, B[0])
        pv.box(k.x, k.y, k.x + k.w, k.y + k.h, lit ? A[3] : B[4])
        pv.box(k.x, k.y, k.x + k.w, k.y + 1, lit ? A[5] : B[6])
        if (lit && j === 0) panelKeys.push(k)
      }
    }
  }
  // wear on the panel: paint rubbed off along plate edges in patches, and a few scratches
  const weather = (sh, y0, salt) => {
    const buf = sh.buf
    const isPlate = (c) => c === B[2] || c === B[3] || c === B[1]
    const isEdge = (c) => c === B[0] || c === B[4] || c === B[5] || c === B[6]
    const worn = []
    for (let y = y0 + pad; y < ah - 1; y++) {
      for (let x = 1; x < aw - 1; x++) {
        const o = y * aw + x
        if (!isPlate(buf[o])) continue
        if (hash((x >> 3) * 31 + (y >> 2) * 17 + salt) < 234) continue
        if (!(isEdge(buf[o - 1]) || isEdge(buf[o + 1]) || isEdge(buf[o - aw]) || isEdge(buf[o + aw]))) continue
        if (hash(x * 7 + y * 13) > 96) worn.push(o)
      }
    }
    for (const o of worn) buf[o] = hash(o) > 170 ? A[3] : hash(o) > 70 ? A[2] : A[1]
    for (let i = 0; i < Math.round(16 * s * (W / H)); i++) {
      const sx = Math.round((hash(i * 97 + salt) / 255) * (aw - 8)) + 2
      const sy = y0 + pad + Math.round((hash(i * 57 + salt * 3) / 255) * (ah - y0 - pad - 6))
      const len = 2 + (hash(i * 11 + salt) & 3)
      for (let k = 0; k < len; k++) {
        const o = (sy + k) * aw + sx + k
        if (sy + k < ah && sx + k < aw && isPlate(buf[o])) buf[o] = hash(i) > 128 ? B[4] : B[0]
      }
    }
  }
  weather(pv, panelTop + G + R(10), 3)

  // ── consoles and side walls: the layer nearest the seat. Its top is a shelf you look down on.
  const deckOf = (u) => {
    const a = Math.abs(u)
    if (a <= 212) return 263
    if (a <= 222) return 263 - ((a - 212) / 10) * 77
    return Math.max(110, 186 - (a - 222) * 0.42)
  }
  let deckTop = H
  for (let x = -pad; x < W + pad; x++) {
    const u = (x - cx) / s
    const a = Math.abs(u)
    const top = Math.round(deckOf(u) * s)
    if (a <= 212 && top < deckTop) deckTop = top
    for (let y = top; y < H + pad; y++) {
      const d = y - top
      const n = hash(x * 59 + y * 211)
      let col
      if (a > 212) {
        // side wall: panels running away towards the nose, under a padded rail
        const v = y / s
        const ray = ((v - 112) / Math.max(1, a)) * 7
        const rib = ray - Math.floor(ray) < 0.06
        if (d === 0) col = B[6]
        else if (d < R(3)) col = B[4]
        else if (d < R(5)) col = B[2]
        else if (d < R(7)) col = B[0]
        else if (a < 222) col = a < 215 ? B[5] : a < 218 ? B[3] : B[1] // the corner post
        else col = rib ? B[0] : Math.floor(ray) % 2 === 0 ? (n > 250 ? B[3] : B[2]) : B[1]
        if (v > 276 && !rib) col = ((x + y) & 1) === 0 ? col : B[0]
      } else {
        // the shelf: a bright front edge, then its top, dimmer the nearer the floor
        const v = y / s
        col = d === 0 ? B[6] : d === 1 ? B[4] : v > 290 ? (((x + y) & 1) === 0 ? B[1] : B[2]) : n > 250 ? B[4] : B[3]
      }
      kv.put(x, y, col)
    }
  }
  const deckKeys = []
  const KEYCOL = [A[3], A[3], B[4], LAMP[1], LAMP[1], B[4], B[4], A[3]]
  const key = (k, col) => {
    // a raised cap: shadow underneath and to the right
    kv.box(k.x, k.y + 1, k.x + k.w + 1, k.y + k.h + 2, B[0])
    kv.box(k.x - 1, k.y - 1, k.x + k.w + 1, k.y, B[1])
    kv.box(k.x, k.y, k.x + k.w, k.y + k.h, col)
    kv.box(k.x, k.y, k.x + k.w, k.y + 1, col === B[4] ? B[6] : col === LAMP[1] ? LAMP[2] : A[5])
    kv.box(k.x, k.y + k.h - 1, k.x + k.w, k.y + k.h, col === B[4] ? B[2] : col === LAMP[1] ? LAMP[0] : A[2])
  }
  // left: lit keys, then the throttle quadrant
  for (let j = 0; j < 3; j++) {
    for (let i = 0; i < 3; i++) {
      const k = { x: X(-209 + i * 12), y: R(269 + j * 9), w: Math.max(5, R(10)), h: Math.max(3, R(6)) }
      const col = KEYCOL[(i + j * 3) % KEYCOL.length]
      key(k, col)
      if (col === LAMP[1] && i === 0) deckKeys.push(k)
    }
  }
  const throttle = { x: X(-150), y0: R(270), y1: R(290), w: R(34) }
  kv.well(X(-173), R(267), X(-109), H + pad, B[1], B[5], B[0])
  for (const ru of [-158, -141, -124]) {
    kv.box(X(ru), R(270), X(ru) + Math.max(2, R(3)), H + pad, B[0])
    for (let y = R(272); y < H + pad; y += Math.max(2, R(4))) kv.put(X(ru) + Math.max(2, R(3)) + 1, y, B[5])
  }
  // right: toggles, a knob and more keys
  for (let i = 0; i < 4; i++) {
    const tx = X(112 + i * 11)
    kv.box(tx - 1, R(281), tx + Math.max(4, R(6)) + 1, R(288), B[0])
    kv.box(tx, R(282), tx + Math.max(3, R(5)), R(286), B[5])
    const up = i % 2 === 0
    kv.box(tx + 2, up ? R(274) : R(285), tx + Math.max(2, R(3)) + 2, up ? R(284) : R(294), B[0])
    kv.box(tx + 1, up ? R(273) : R(284), tx + Math.max(2, R(3)), up ? R(283) : R(293), B[7])
    kv.box(tx + 1, up ? R(273) : R(290), tx + Math.max(2, R(3)), up ? R(275) : R(293), WHITE)
  }
  kv.disc(X(167), R(282), Math.max(4, R(8)), B[0])
  kv.disc(X(166), R(280), Math.max(4, R(8)), B[1])
  kv.disc(X(166), R(280), Math.max(3, R(7)), B[5])
  kv.disc(X(166), R(279), Math.max(2, R(5)), A[3])
  kv.disc(X(165), R(278), Math.max(1, R(2.5)), A[5])
  for (let j = 0; j < 3; j++) {
    for (let i = 0; i < 3; i++) {
      const k = { x: X(180 + i * 12), y: R(269 + j * 9), w: Math.max(5, R(10)), h: Math.max(3, R(6)) }
      const col = KEYCOL[(i * 2 + j * 3 + 2) % KEYCOL.length]
      key(k, col)
      if (col === A[3] && j === 1) deckKeys.push(k)
    }
  }
  // the well the stick stands in
  const stick = { x: cx, y: R(253) }
  for (let dy = -R(10); dy <= R(10); dy++) {
    for (let dx = -R(32); dx <= R(32); dx++) {
      const d = (dx * dx) / (R(32) * R(32)) + (dy * dy) / (R(10) * R(10))
      if (d <= 1) kv.put(cx + dx, R(296) + dy, d > 0.8 ? (dy < 0 ? B[1] : B[5]) : d > 0.62 ? B[0] : B[1])
    }
  }
  // keys on the side walls
  for (const side of [-1, 1]) {
    for (let j = 0; j < 4; j++) {
      const k = { x: X(side * 233) - (side < 0 ? R(8) : 0), y: R(212 + j * 15), w: Math.max(4, R(8)), h: Math.max(3, R(6)) }
      key(k, j === 1 ? A[3] : j === 2 ? LAMP[1] : B[4])
    }
  }
  weather(kv, deckTop + R(4), 11)

  return {
    W, H, s, cx, pad, aw, ah,
    rear: foreground(rv.buf, aw, ah), canopy: foreground(cv.buf, aw, ah),
    panel: foreground(pv.buf, aw, ah), deck: foreground(kv.buf, aw, ah),
    panelTop, deckTop, rearBottom,
    radar, status, ball, dials, lamps, panelKeys, deckKeys, throttle, stick, pal,
  }
}
