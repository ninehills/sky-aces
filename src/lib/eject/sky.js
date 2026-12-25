import { clamp, hash8 } from './math.js'
import { blend, BAYER } from './pixels.js'
import { overDeck, sunlightAt } from '../weather/ceiling.js'
import { ANGLE, HEIGHT, MASK, WIDTH, cloudMap, ridges } from './horizon.js'

const STEPS = 28

export function createSky() {
  const sky = new Uint32Array(STEPS)
  const clouds = new Uint32Array(7)
  let light
  let stars
  let fogPeak
  let farPeak
  const peaks = new Uint32Array(6)
  let snow
  let crater

  function recolor(next) {
    light = next
    const { color, haze } = next
    const stops = [
      haze,
      color(0xfff6d5, 0xffcd79, 0x443e77, 0xffd4ac),
      color(0x9bdafa, 0xf67a60, 0x202952, 0xf09392),
      color(0x529fe3, 0x904c91, 0x101937, 0x7967a3),
      color(0x3069c1, 0x30306d, 0x070d24, 0x3f5393),
    ]
    for (let i = 0; i < STEPS; i++) {
      const u = (i / (STEPS - 1)) ** 0.76 * 3.999
      const k = Math.floor(u)
      sky[i] = blend(stops[k], stops[k + 1], Math.round((u - k) * 256))
    }
    clouds[1] = color(0x95b9db, 0x875583, 0x1f2a54, 0x986997)
    clouds[2] = color(0xbad7ed, 0xd46577, 0x2b3666, 0xd48091)
    clouds[3] = color(0xe2f1fc, 0xff9663, 0x3b487c, 0xffaf97)
    clouds[4] = color(0xfffef2, 0xffd784, 0x6578a6, 0xffdec3)
    clouds[5] = color(0xc8e0f0, 0xd87a80, 0x364173, 0xd4989f)
    clouds[6] = color(0xfff9e7, 0xffc178, 0x465e9b, 0xffcebc)
    stars = color(0xfffde9, 0xffe2b3, 0xe5ecff)
    fogPeak = color(0x749cc4, 0xb96d69, 0x192b52, 0xb67683)
    farPeak = blend(fogPeak, haze, 140)
    snow = color(0xe9f7ff, 0xf3a87b, 0x526297, 0xffcfa2)
    peaks[1] = blend(fogPeak, haze, 35)
    peaks[2] = blend(fogPeak, haze, 71)
    peaks[3] = blend(fogPeak, haze, 108)
    peaks[4] = blend(fogPeak, snow, 148)
    peaks[5] = blend(fogPeak, snow, 221)
    crater = color(0xabb6e0, 0xc6c9ed, 0xb5c9ec)
  }

  function draw(frame, fade, time, air) {
    const { W, fb, colLo, colHi, rowLo, rowHi, frameH, frameW, vQ, vCy, vS, vTan, vCos, vSin, vCx, vYaw } = frame
    if (vQ < 1e-7) return
    const { sunX, sunY, sunCol, sunGlow, night, warm, moon, haze, tilt } = light
    const visibility = light.visibility * sunlightAt(air, frame.cam.alt)
    const cover = Math.round(air.skyCover * (1 - overDeck(air, frame.cam.alt)))
    const focal = vS / vQ
    const horizon = vCy - focal * vTan
    const cos = 1 / Math.max(1e-3, Math.hypot(sunX, sunY))
    const front = (sunX * vSin + sunY * vCos) * cos
    const side = (sunY * vSin - sunX * vCos) * cos
    const visible = front > 0.28
    const sx = visible ? vCx + focal * side / front : -1e6
    const sy = visible ? horizon - focal * tilt / front : -1e6
    const radius = Math.min(frameW, frameH * 1.8) * (moon ? 0.029 : 0.024 + warm * 0.014)
    const invRadius = 1 / (radius * radius)
    const mountainScale = 1 / fade
    const drift = (time * 2.5) | 0
    const span = Math.min(0.78 * frameH, Math.max(frameH * 0.37, 0.52 * focal))
    const hazeDepth = clamp(focal * frame.cam.alt / (1500 + 3 * frame.cam.alt), 0, frameH * 0.143)
    const stop = Math.min(rowHi, Math.ceil(horizon + hazeDepth))
    for (let x = colLo; x < colHi; x++) {
      const dx = x - vCx
      const az = Math.atan2(dx, focal) - vYaw
      const index = (Math.floor(az * ANGLE) & MASK)
      const unit = ANGLE / Math.sqrt(focal * focal + dx * dx)
      const mountain = ridges.heights[index] * fade - 9
      const distant = ridges.heights[(index + 1312) & MASK] * fade * 0.91
      const column = (index - drift) & MASK
      const sunDistance = (x - sx) ** 2 * invRadius
      let o = rowLo * W + x
      for (let y = rowLo; y < stop; y++, o += W) {
        if (fb[o]) continue
        const up = horizon + hazeDepth - y
        const coord = up * unit
        const level = (up / span) * STEPS
        const threshold = BAYER[((y & 3) << 2) | (x & 3)]
        const band = Math.min(STEPS - 1, (level + threshold / 32) | 0)
        let col = sky[band]
        const d = sunDistance + (y - sy) ** 2 * invRadius
        if (d < 1 && visibility > 0) {
          let disc = sunCol
          if (moon && (d > 0.85 || ((x - sx) / radius + 0.31) ** 2 + ((y - sy) / radius - 0.26) ** 2 < 0.062 ||
            ((x - sx) / radius - 0.37) ** 2 + ((y - sy) / radius + 0.37) ** 2 < 0.035)) disc = crater
          col = blend(col, disc, 256 * visibility)
        } else if (d < 35) {
          const glow = Math.max(0, 1 - Math.sqrt(d / 35))
          col = blend(col, sunGlow, Math.floor(glow * glow * (moon ? 169 : 236) * visibility / 12) * 12)
        } else if (night > 0.15 && coord > 80) {
          const k = hash8((index >> 1) * 73 + (coord >> 1) * 9973)
          if (k < 1) col = blend(col, stars, night * (146 + 92 * Math.sin(time * 1.7 + index * 3)))
        }
        if (coord >= 0 && coord < HEIGHT && cover > 0) {
          const cv = cloudMap[(coord | 0) * WIDTH + column]
          if (cv && (cv >> 3) < cover) {
            const shade = cv & 7
            const opacity = shade > 4 ? 92 : shade === 4 ? 215 : 171
            const cloud = d < 36 ? blend(clouds[shade], sunGlow, (36 - d) * 3.4 * visibility) : clouds[shade]
            col = blend(col, cloud, opacity)
          }
        }
        if (coord < distant) col = farPeak
        if (coord < mountain) {
          const slope = ridges.face[Math.floor((coord + 9) * mountainScale) * WIDTH + index]
          col = peaks[slope || 2]
        }
        if (coord < 49) col = blend(haze, col, Math.round(5.2 * coord))
        fb[o] = col
      }
      for (let y = Math.max(stop, rowLo); y < rowHi; y++, o += W) {
        if (!fb[o]) fb[o] = haze
      }
    }
  }
  function writeColors(out) {
    out.set(sky, 280)
    out.set(clouds, 308)
    out.set(peaks, 316)
    out.set([light.sunCol, light.sunGlow, crater, stars, farPeak], 324)
  }
  return { recolor, draw, writeColors }
}
