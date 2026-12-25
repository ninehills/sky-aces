import {
  JET_PIVOT_K, JET_PIVOT_Y, JET_ENGINE_A, JET_ENGINE_Y, JET_NOZZLE_K,
  JET_WINGTIP_A, JET_WINGTIP_K, JET_WINGTIP_Y,
} from '../jet-model.js'
import { axes, TRAIL_N } from './kinematics.js'
import { clamp, hash8 } from './math.js'
import { BAYER, blend } from './pixels.js'
import { NM, NSHIFT } from './world.js'

export const SMOKE_RADIUS = 60
export const SMOKE_N = 360 // puffs of smoke kept alive at once
export const SMOKE_F = 10 // numbers kept per puff
export const WAKE_N = 150 // marks of a jet's wake on the water kept at once
export const WAKE_F = 6 // numbers kept per mark: x y, when it was made, how strong, and which way is across the wake (x y)
const WAKE_LIFE = 2.8 // seconds a mark of it lasts

export const wingtips = {
  fighter: [JET_WINGTIP_A, JET_PIVOT_K - JET_WINGTIP_K, JET_WINGTIP_Y - JET_PIVOT_Y],
  interceptor: [20, -11, 0],
  bomber: [48, -1, 2],
}
const nozzles = {
  fighter: [JET_ENGINE_A, JET_PIVOT_K - JET_NOZZLE_K, JET_ENGINE_Y - JET_PIVOT_Y],
  interceptor: [4, -29, -1],
}

export function traceWingtips(j, time, sc) {
  const dx = j.x - j.lastTrailX
  const dy = j.y - j.lastTrailY
  if (dx * dx + dy * dy <= 6.25) return
  j.lastTrailX = j.x
  j.lastTrailY = j.y
  const ax = axes(j)
  const [x, y, z] = wingtips[j.type ?? 'fighter']
  const b = y * sc
  const hy = z * sc
  for (let w = 0; w < 2; w++) {
    const a = (w === 0 ? -x : x) * sc
    const o = j.trailHead * 4
    j.trail[w][o] = j.x + a * ax.rx + b * ax.fx + hy * ax.ux
    j.trail[w][o + 1] = j.y + a * ax.ry + b * ax.fy + hy * ax.uy
    j.trail[w][o + 2] = j.z + a * ax.rz + b * ax.fz + hy * ax.uz
    j.trail[w][o + 3] = time
  }
  j.trailHead = (j.trailHead + 1) % TRAIL_N
  if (j.trailLen < TRAIL_N) j.trailLen++
}

export function exhaustSmoke(jets, smoke, smokeHead, { length, bend, boost, afterburner, time, sc }) {
  const lead = jets[0]
  for (let i = 0; i < jets.length; i++) {
    const j = jets[i]
    const nozzle = nozzles[j.type ?? 'fighter']
    if (j.away || !nozzle) continue
    const ax = axes(j)
    const side = (smokeHead + i) & 1 ? 1 : -1
    const t = j.type === 'interceptor' ? 8 * afterburner : length * 0.78
    const a = (side * nozzle[0] + bend * t * t / Math.max(1, length)) * sc
    const b = (nozzle[1] - t) * sc
    const hy = nozzle[2] * sc
    const o = smokeHead * SMOKE_F
    smoke[o] = j.x + a * ax.rx + b * ax.fx + hy * ax.ux
    smoke[o + 1] = j.y + a * ax.ry + b * ax.fy + hy * ax.uy
    smoke[o + 2] = j.z + a * ax.rz + b * ax.fz + hy * ax.uz
    smoke[o + 3] = time
    smoke[o + 4] = (1.3 + (hash8(smokeHead * 31 + 7) / 255) * 1.2) * sc
    smoke[o + 5] = -lead.vx * 0.3 + (hash8(smokeHead * 17 + 3) - 128) * 0.05
    smoke[o + 6] = -lead.vy * 0.3 + (hash8(smokeHead * 13 + 5) - 128) * 0.05
    smoke[o + 7] = (0.12 + 0.07 * boost) * clamp(afterburner * 1.4, 0, 1)
    smoke[o + 8] = 0.75 + 0.5 * boost + (hash8(smokeHead * 5) / 255) * 0.3
    smoke[o + 9] = 0
    smokeHead = (smokeHead + 1) % SMOKE_N
  }
  return smokeHead
}

export function drawTrails({ W, H, fb, zbuf, project, trails }, { jets, wreck, jetFade, trailPal, time }) {
  const LIFE = 2.6
  const _fb = fb
  const _zb = zbuf
  for (const j of wreck ? [...jets, wreck] : jets) {
    if (j === jets[0] && jetFade < 0.5) continue
    const g = j.g
    for (let w = 0; w < 2; w++) {
      const tr = j.trail[w]
      let prevX = 0
      let prevY = 0
      let has = false
      for (let n = 0; n < j.trailLen; n++) {
        const o = ((j.trailHead - 1 - n + TRAIL_N * 2) % TRAIL_N) * 4
        const age = (time - tr[o + 3]) / (LIFE * (0.3 + 0.7 * g))
        if (age >= 1) break
        const point = project(tr[o], tr[o + 1], tr[o + 2])
        if (!point) { has = false; continue }
        const { x: sxp, y: syp, scale: prM, distance: prV } = point
        if (has) {
          // short line from the previous point, thicker when it is close to the camera
          const span = Math.max(Math.abs(sxp - prevX), Math.abs(syp - prevY))
          if (span < 600) {
            const steps = Math.max(1, Math.ceil(span))
            const alpha = age < 0.5 ? 1 : (1 - age) * 2
            const col = age < 0.25 ? trailPal[0] : age < 0.6 ? trailPal[1] : trailPal[2]
            const thick = prM > 2.4 ? 2 : 1
            for (let k = 0; k < steps; k++) {
              const x0 = Math.round(prevX + ((sxp - prevX) * k) / steps)
              const y0 = Math.round(prevY + ((syp - prevY) * k) / steps)
              for (let yy = y0; yy < y0 + thick; yy++) {
                for (let xx = x0; xx < x0 + thick; xx++) {
                  if (xx < 0 || yy < 0 || xx >= W || yy >= H) continue
                  if (_zb[yy * W + xx] < prV - 1) continue // behind a hill or a cloud
                  if (alpha * 16 <= BAYER[((yy & 3) << 2) | (xx & 3)]) continue
                  _fb[yy * W + xx] = col
                  trails?.pixel(xx, yy, prV - 1)
                }
              }
            }
          }
        }
        prevX = sxp
        prevY = syp
        has = true
      }
    }
  }
}

export function drawWake({ W, H, fb, zbuf, project, vQ, vTan, trails }, { wake, time, sunlight, heightMap, matMap, sc }) {
  // (seen from behind, what lies flat on the sea is squashed; from overhead it is not)
  const flat = vQ > 1e-6 ? clamp(vTan / Math.sqrt(1 + vTan * vTan), 0.22, 1) : 1
  for (let i = 0; i < WAKE_N; i++) {
    const o = i * WAKE_F
    const age = time - wake[o + 2]
    if (age < 0 || age >= WAKE_LIFE) continue
    const u = age / WAKE_LIFE
    const s = wake[o + 3]
    const wide = (3 + 27 * Math.pow(u, 0.7)) * sc * (0.7 + 0.3 * s)
    for (let side = -1; side <= 1; side++) {
      if (side === 0 && u > 0.45) continue // (the churned strip down its middle settles first)
      const x = wake[o] + wake[o + 4] * wide * side
      const y = wake[o + 1] + wake[o + 5] * wide * side
      const at = (((y | 0) & NM) << NSHIFT) | ((x | 0) & NM)
      if (matMap[at] >= 4) continue
      const point = project(x, y, heightMap[at] + 0.6)
      if (!point) continue
      const { x: prX, y: prY, scale: prM, distance: prV } = point
      const rx = Math.max(1, (side === 0 ? 2.6 - 2 * u : 1.7 + 3.4 * u) * sc * prM * (0.7 + 0.5 * s))
      const ry = Math.max(0.7, rx * flat)
      const k = Math.min(1, s * 1.25) * (side === 0 ? 0.75 * (1 - u / 0.45) : Math.pow(1 - u, 1.3)) * (u < 0.03 ? u / 0.03 : 1)
      const strength = Math.round(235 * k)
      if (strength < 8) continue
      const x0 = Math.max(0, Math.floor(prX - rx))
      const x1 = Math.min(W - 1, Math.ceil(prX + rx))
      const y0 = Math.max(0, Math.floor(prY - ry))
      const y1 = Math.min(H - 1, Math.ceil(prY + ry))
      for (let yy = y0; yy <= y1; yy++) {
        for (let xx = x0; xx <= x1; xx++) {
          const d2 = ((xx - prX) / rx) ** 2 + ((yy - prY) / ry) ** 2
          if (d2 > 1) continue
          const to = yy * W + xx
          if (zbuf[to] < prV - 2) continue
          // broken up at its edge, and more and more as it fades: foam, not paint
          if (BAYER[((yy & 3) << 2) | (xx & 3)] < d2 * 7 + u * 12 - 5) continue
          fb[to] = blend(fb[to], sunlight.foamCol, strength)
          trails?.pixel(xx, yy, prV - 2)
        }
      }
    }
  }
}

export function drawSmoke({ W, H, fb, zbuf, project, trails }, { smoke, time, darkness }) {
  const _fb = fb
  const _zb = zbuf
  const night = 1 - darkness * 0.45
  for (let i = 0; i < SMOKE_N; i++) {
    const o = i * SMOKE_F
    const life = smoke[o + 8]
    const kind = smoke[o + 9] // 0 exhaust, 1 white (a rocket's trail, steam), 2 the black smoke of a wreck
    if (life <= 0) continue
    const age = time - smoke[o + 3]
    if (age < 0 || age >= life) continue
    const u = age / life
    // the exhaust shoves it backwards at first; then it just hangs and rises a little
    const push = kind === 3 ? age : (1 - Math.exp(-age * 5)) / 5
    const point = project(smoke[o] + smoke[o + 5] * push, smoke[o + 1] + smoke[o + 6] * push, smoke[o + 2] + age * (kind >= 2 ? 15 : kind === 1 ? 5 : 2.5))
    if (!point) continue
    const { x: prX, y: prY, scale: prM, distance: prV } = point
    const rad = Math.max(0.8, smoke[o + 4] * (1 + 2.4 * u) * prM)
    if (rad > SMOKE_RADIUS) continue
    const alpha = smoke[o + 7] * (1 - u) * (1 - u) * (u < 0.08 ? u / 0.08 : 1) * night
    const shade = kind === 1 ? 238 - 44 * u : kind >= 2 ? 16 + 58 * u : 26 + 70 * u
    if (trails) {
      trails.smoke(prX, prY, prV - 1, rad, alpha, shade)
      continue
    }
    const cr = shade
    const cg = shade + 1
    const cb = shade + 7
    const x0 = Math.max(0, Math.floor(prX - rad))
    const x1 = Math.min(W - 1, Math.ceil(prX + rad))
    const y0 = Math.max(0, Math.floor(prY - rad))
    const y1 = Math.min(H - 1, Math.ceil(prY + rad))
    const inv = 1 / (rad * rad)
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const d2 = ((x - prX) * (x - prX) + (y - prY) * (y - prY)) * inv
        if (d2 > 1) continue
        const at = y * W + x
        if (_zb[at] < prV - 1) continue
        const k = (alpha * (1 - d2) * (1 - 0.45 * d2) * 256) | 0
        const bg = _fb[at]
        const r = ((bg & 255) * (256 - k) + cr * k) >> 8
        const g = (((bg >> 8) & 255) * (256 - k) + cg * k) >> 8
        const b = (((bg >> 16) & 255) * (256 - k) + cb * k) >> 8
        const a = 255 - (((255 - (bg >>> 24)) * (256 - k)) >> 8)
        _fb[at] = ((a << 24) | (b << 16) | (g << 8) | r) >>> 0
      }
    }
  }
}
