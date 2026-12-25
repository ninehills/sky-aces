// The finish laid over each frame once the scene is drawn: the flash of an explosion, a glow
// round everything that burns or shines, richer colour, darkened corners and film grain.
// It works on the picture's own pixels (one Uint32 each, 0xAABBGGRR), so the glow is in the same
// big pixels as everything else. Every part can be turned down to nothing.

export const glowSlots = 4096
function glowIndex(table, rgb) {
  let i = Math.imul(rgb, 0x9e3779b1) >>> 20
  while (table[i] && (table[i] & 0xffffff) !== rgb) i = (i + 1) & (glowSlots - 1)
  return i
}

export function createPost() {
  let W = 0
  let H = 0
  let hw = 0
  let hh = 0
  let glow = new Float32Array(0) // half-size, three numbers a cell
  let tmp = new Float32Array(0)
  let corner = new Uint8Array(0) // 0 in the middle of the frame … 255 in its corners
  const hot = new Uint32Array(glowSlots)
  const curve = new Uint8Array(256) // contrast
  let curveFor = -1
  let seed = 1

  function resize(w, h) {
    W = w
    H = h
    hw = (w + 1) >> 1
    hh = (h + 1) >> 1
    glow = new Float32Array(hw * hh * 3)
    tmp = new Float32Array(hw * hh * 3)
    corner = new Uint8Array(w * h)
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const dx = (x + 0.5) / w - 0.5
        const dy = (y + 0.5) / h - 0.5
        const d = clamp01(((dx * dx + dy * dy) * 4 - 0.3) / 1.5)
        corner[y * w + x] = Math.round(255 * d * d * (3 - 2 * d))
      }
    }
  }

  function blur(from, to, r, down, x0, x1, y0, y1) {
    const last = (down ? hh : hw) - 1
    const stride = (down ? hw : 1) * 3
    const line = (down ? 1 : hw) * 3
    const k = 1 / (r * 2 + 1)
    const start = down ? x0 : y0
    const stop = down ? x1 : y1
    const lo = down ? y0 : x0
    const hi = down ? y1 : x1
    for (let l = start; l <= stop; l++) {
      const base = l * line
      let red = 0, green = 0, blue = 0
      for (let t = lo - r; t <= lo + r; t++) {
        const i = base + Math.min(last, Math.max(0, t)) * stride
        red += from[i]
        green += from[i + 1]
        blue += from[i + 2]
      }
      for (let t = lo, i = base + lo * stride; t <= hi; t++, i += stride) {
        to[i] = red * k
        to[i + 1] = green * k
        to[i + 2] = blue * k
        const plus = base + Math.min(last, t + r + 1) * stride
        const minus = base + Math.max(0, t - r) * stride
        red += from[plus] - from[minus]
        green += from[plus + 1] - from[minus + 1]
        blue += from[plus + 2] - from[minus + 2]
      }
    }
  }

  return {
    hot,
    /** which colours shine, and how strongly (0..1): the scene's own flat colours for fire, the sun and so on */
    setHot(list) {
      hot.fill(0)
      for (const [c, w] of list) {
        const rgb = c & 0xfefefe
        const index = glowIndex(hot, rgb)
        const weight = Math.max(hot[index] >>> 24, Math.round(255 * clamp01(w)))
        hot[index] = (weight << 24) | rgb
      }
    },
    apply(fb, w, h, look) {
      if (w !== W || h !== H) resize(w, h)
      const n = w * h
      // the flash of an explosion: everything is lit, warm and white, for a moment
      const flash = clamp01(look.flash)
      if (flash > 0.01) {
        const k = Math.round(150 * flash)
        for (let i = 0; i < n; i++) {
          const c = fb[i]
          const r = c & 255
          const g = (c >> 8) & 255
          const b = (c >> 16) & 255
          fb[i] = ((255 << 24) | ((b + (((214 - b) * k) >> 8)) << 16) | ((g + (((244 - g) * k) >> 8)) << 8) | (r + (((255 - r) * k) >> 8))) >>> 0
        }
      }
      // the glow: what shines is gathered at half size, blurred, and added back
      const bloom = clamp01(look.bloom)
      if (bloom > 0.01) {
        glow.fill(0)
        let minX = w, minY = h, maxX = -1, maxY = -1
        for (let y = 0; y < h; y++) {
          const row = (y >> 1) * hw
          let i = y * w
          for (let x = 0; x < w; x++, i++) {
            const c = fb[i]
            const s = hot[glowIndex(hot, c & 0xfefefe)] >>> 24
            if (s === 0) continue
            const o = (row + (x >> 1)) * 3
            glow[o] += (c & 255) * s
            glow[o + 1] += ((c >> 8) & 255) * s
            glow[o + 2] += ((c >> 16) & 255) * s
            if (x < minX) minX = x
            if (x > maxX) maxX = x
            if (y < minY) minY = y
            maxY = y
          }
        }
        if (maxX >= 0) {
          const r = Math.max(2, Math.round(hw / 70))
          const x0 = Math.max(0, (minX >> 1) - 2 * r)
          const y0 = Math.max(0, (minY >> 1) - 2 * r)
          const x1 = Math.min(hw - 1, (maxX >> 1) + 2 * r)
          const y1 = Math.min(hh - 1, (maxY >> 1) + 2 * r)
          tmp.fill(0)
          for (let pass = 0; pass < 2; pass++) {
            blur(glow, tmp, r, false, x0, x1, y0, y1)
            blur(tmp, glow, r, true, x0, x1, y0, y1)
          }
          // (a cell holds up to four pixels at full strength: 4 × 255 × 255)
          const gain = (bloom * 3.4) / (4 * 255)
          const limitX = Math.min(w, x1 * 2 + 2), limitY = Math.min(h, y1 * 2 + 2)
          for (let y = y0 * 2; y < limitY; y++) {
            const row = (y >> 1) * hw
            let i = y * w + x0 * 2
            for (let x = x0 * 2; x < limitX; x++, i++) {
              const o = (row + (x >> 1)) * 3
              const gr = glow[o] * gain
              const gg = glow[o + 1] * gain
              const gb = glow[o + 2] * gain
              if (gr + gg + gb < 3) continue
              const c = fb[i]
              const rr = (c & 255) + gr
              const g2 = ((c >> 8) & 255) + gg
              const bb = ((c >> 16) & 255) + gb
              fb[i] = ((255 << 24) | ((bb > 255 ? 255 : bb | 0) << 16) | ((g2 > 255 ? 255 : g2 | 0) << 8) | (rr > 255 ? 255 : rr | 0)) >>> 0
            }
          }
        }
      }
      // colour, corners and grain, in one go over the frame
      const vivid = clamp01(look.vivid)
      const vig = Math.round(clamp01(look.vignette) * 150)
      const grain = Math.round(clamp01(look.grain) * 28)
      if (vivid < 0.01 && vig === 0 && grain === 0) return
      const key = Math.round(vivid * 100)
      if (key !== curveFor) {
        curveFor = key
        const cn = 1 + 0.22 * vivid
        for (let v = 0; v < 256; v++) curve[v] = Math.min(255, Math.max(0, Math.round(128 + (v - 128) * cn + 4 * vivid)))
      }
      const sat = Math.round(256 * (1 + 0.38 * vivid))
      for (let i = 0; i < n; i++) {
        const c = fb[i]
        let r = c & 255
        let g = (c >> 8) & 255
        let b = (c >> 16) & 255
        if (key > 0) {
          const l = (r * 77 + g * 150 + b * 29) >> 8
          r = l + (((r - l) * sat) >> 8)
          g = l + (((g - l) * sat) >> 8)
          b = l + (((b - l) * sat) >> 8)
          r = curve[r < 0 ? 0 : r > 255 ? 255 : r]
          g = curve[g < 0 ? 0 : g > 255 ? 255 : g]
          b = curve[b < 0 ? 0 : b > 255 ? 255 : b]
        }
        if (vig > 0) {
          const k = 256 - ((corner[i] * vig) >> 8)
          r = (r * k) >> 8
          g = (g * k) >> 8
          b = (b * k) >> 8
        }
        if (grain > 0) {
          seed = (Math.imul(seed, 1664525) + 1013904223) | 0
          const d = (((seed >>> 16) & 255) * grain >> 8) - (grain >> 1)
          r += d
          g += d
          b += d
          r = r < 0 ? 0 : r > 255 ? 255 : r
          g = g < 0 ? 0 : g > 255 ? 255 : g
          b = b < 0 ? 0 : b > 255 ? 255 : b
        }
        fb[i] = ((255 << 24) | (b << 16) | (g << 8) | r) >>> 0
      }
    },
  }
}

function clamp01(v) {
  return v < 0 ? 0 : v > 1 ? 1 : v
}
