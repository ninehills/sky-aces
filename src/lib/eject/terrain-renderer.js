import { aircraftPlan } from '../airframes.js'
import { pack, grade } from '../palette.js'
import { N, NM, NSHIFT, NC, NCM, NCSHIFT, CK, CLOUD_ALT } from './world.js'
import { axes } from './kinematics.js'
import { clamp } from './math.js'
import { blend } from './pixels.js'
import { createSky } from './sky.js'
import { PEAK } from './world-grid.js'
import { materials, rgb, SURFACE as M } from './terrain-materials.js'

const VIEW_DIST = 1500 // how far the chase view sees
const FOG_START = 300
const FOG_STEPS = 10 // shades of haze between here and the horizon
const EPS = 1e-5

const MAT_TOP = materials.map(pair => rgb(pair[0]))
const MAT_SIDE = materials.map(pair => rgb(pair[1]))
const NMAT = MAT_TOP.length

export function createTerrainRenderer(world) {
  const { heightMap, matMap, cloudN, nz } = world
  const topLit = new Uint32Array(NMAT)
  const topShade = new Uint32Array(NMAT)
  const sideLit = new Uint32Array(NMAT)
  const sideShade = new Uint32Array(NMAT)
  const cloudTop = new Uint32Array(CK)
  const cloudSide = new Uint32Array(CK)
  const sky = createSky()
  let light
  let hazeCol = 0
  let cloudUnder = 0
  let sparkA = 0
  let sparkB = 0
  let foamCol = 0
  let sunX = 0.45
  let sunY = 0.3
  const silhouettes = []
  const sjx = new Float64Array(3)
  const sjy = new Float64Array(3)
  const srx = new Float64Array(3)
  const sry = new Float64Array(3)
  const sfx = new Float64Array(3)
  const sfy = new Float64Array(3)
  const sic = new Float64Array(3)
  const rowNow = new Int32Array(PEAK + 1) // screen row of every height at this depth step
  const rowPrev = new Int32Array(PEAK + 1) // … and at the step before

  function recolor(tod) {
    light = tod
    sky.recolor(tod)
    for (let m = 0; m < NMAT; m++) {
      const t = grade(MAT_TOP[m], tod, 1)
      const s = grade(MAT_SIDE[m], tod, 1)
      topLit[m] = pack(t[0], t[1], t[2])
      sideLit[m] = pack(s[0], s[1], s[2])
      topShade[m] = pack(t[0] * 0.62, t[1] * 0.67, t[2] * 0.8)
      sideShade[m] = pack(s[0] * 0.62, s[1] * 0.67, s[2] * 0.8)
    }
    for (let k = 0; k < CK; k++) {
      const f = k / (CK - 1)
      const ft = Math.min(1, k / 2)
      const ca = 1 - 0.26 * tod.night
      const t = grade([218 + 37 * ft, 230 + 25 * ft, 247 + 8 * ft], tod, ca)
      const s = grade([158 + 44 * f, 182 + 36 * f, 222 + 18 * f], tod, ca)
      cloudTop[k] = pack(t[0], t[1], t[2])
      cloudSide[k] = pack(s[0], s[1], s[2])
    }
    sparkA = tod.sparkA
    sparkB = tod.sparkB
    foamCol = tod.foamCol
    hazeCol = tod.haze
    cloudUnder = pack(...grade([139, 161, 207], tod, 1 - 0.22 * tod.night))
    sunX = tod.sunX
    sunY = tod.sunY
    return tod
  }

  // The islands and clouds, drawn from the nearest ground to the farthest. Every ground pixel
  // is a column of stacked layers: its top is drawn where the column ends and its wall where it
  // starts, and a pixel that is already taken stays taken (nearer things win).
  function drawWorld(frame, { p, time, introT, jets, wreck, scale }) {
    const { W, H, fb, zbuf, colY, colLo, colHi, rowLo, rowHi, cam, vCos, vSin, vQ, vS, vTan, vCx, vCy } = frame
    const _fb = fb
    const _zb = zbuf
    if (rowLo === 0 && rowHi === H && colLo === 0 && colHi === W) {
      _fb.fill(0)
      _zb.fill(1e9)
    } else {
      for (let y = rowLo; y < rowHi; y++) {
        _fb.fill(0, y * W + colLo, y * W + colHi)
        _zb.fill(1e9, y * W + colLo, y * W + colHi)
      }
    }
    colY.fill(rowHi)
    const c = vCos
    const s = vSin
    const q = vQ
    const S = vS
    const tn = vTan
    const Cx = vCx
    const Cy = vCy
    const A = cam.alt
    const bx = cam.x - Math.floor(cam.x / N) * N + N * 2
    const by = cam.y - Math.floor(cam.y / N) * N + N * 2
    const rankMax = Math.round(clamp(p.clouds, 0, 1) * 16)
    const cloudsOn = rankMax > 0
    const cdx = (time * 7) % NC
    const cdy = (time * 3) % NC
    const csx = sunX * CLOUD_ALT - cdx + NC
    const csy = sunY * CLOUD_ALT - cdy + NC
    const tW1 = ((time * 6) | 0) & 1023
    const tW2 = ((time * 4) | 0) & 1023
    const tF = (time * 36) | 0
    const sx = sunX
    const sy = sunY
    const isc = 1 / scale
    let reach = 0
    let nShadow = 0
    if (p.shadow && introT > 0.3) {
      const casting = wreck ? [wreck, ...jets] : jets
      for (let i = 0; i < casting.length && nShadow < 3; i++) {
        const jet = casting[i]
        if (jet.away) continue
        const j = nShadow
        const plan = aircraftPlan(jet.type ?? 'fighter')
        silhouettes[j] = plan
        reach = Math.max(reach, Math.hypot(plan.w / 2, plan.h / 2) * scale + 3)
        const ax = axes(jet)
        sjx[j] = bx + (jet.x - cam.x) + sx * jet.z
        sjy[j] = by + (jet.y - cam.y) + sy * jet.z
        const cs = Math.cos(jet.yaw)
        const sn = Math.sin(jet.yaw)
        srx[j] = cs
        sry[j] = sn
        sfx[j] = sn
        sfy[j] = -cs
        sic[j] = 1 / (Math.max(0.3, Math.abs(ax.cr)) * scale)
        nShadow++
      }
    }
    const peak = world.top
    const _h = heightMap
    const _m = matMap
    const _cn = cloudN
    const _nz = nz
    const _cy = colY
    const windows = light.night + light.warm * 0.65
    const towerGlass = light.windowDim
    const litGlass = light.windowLit
    const shadowSpan = Math.hypot(sunX, sunY) || 1
    const sunDepth = (sunX * s + sunY * c) / shadowSpan
    const sunAcross = (sunY * s - sunX * c) / shadowSpan
    const reflected = light.visibility > 0.01 && q > 0.0001 && sunDepth > 0.1
    const hzR = hazeCol & 255
    const hzG = (hazeCol >> 8) & 255
    const hzB = (hazeCol >> 16) & 255
    const mixHaze = (col, keep, fog) =>
      ((255 << 24) |
        (((((col >> 16) & 255) * keep + hzB * fog) >> 8) << 16) |
        (((((col >> 8) & 255) * keep + hzG * fog) >> 8) << 8) |
        (((col & 255) * keep + hzR * fog) >> 8)) >>> 0

    // start where the tallest thing sits on the bottom row; stop when the sea leaves the top
    // of the frame, or at the view distance once there is a horizon
    // (a camera down among the hills and clouds starts right in front of itself instead)
    const below = rowHi - Cy
    const nearest = q > 0 ? -0.85 / q : -1e9
    const camHigh = q > 0 ? A + tn / q : 1e9
    const dn = S * tn + q * below
    let v = camHigh > peak + 1 && dn > 1e-6 ? Math.max(nearest, (S * (A - peak) - below) / dn - 2) : nearest
    // from higher up it sees further, and the haze starts further out
    const viewDist = VIEW_DIST + 3 * A
    const fogStart = FOG_START + 2 * A
    const above = Cy - rowLo + 2
    let vEnd = viewDist
    if (S * tn > q * above) vEnd = Math.min(viewDist, (S * A + above) / (S * tn - q * above))
    let den = 1 + q * v
    let m = S / den
    let R = Cy - m * (tn * v - A) + EPS
    for (let z = 0; z <= peak; z++) rowNow[z] = Math.floor(R - m * z)
    const rowsK = S * (tn + q * A)
    for (let guard = 0; v < vEnd && guard < 4000; guard++) {
      // one step deeper: about one screen row of sea, never coarser than a few pixels across
      let dv = (den * den) / rowsK
      const cap = (2.5 * den) / S
      if (dv > cap) dv = cap
      if (dv < 0.5) dv = 0.5
      v += dv
      den = 1 + q * v
      m = S / den
      R = Cy - m * (tn * v - A) + EPS
      for (let z = 0; z <= peak; z++) {
        rowPrev[z] = rowNow[z]
        rowNow[z] = Math.floor(R - m * z)
      }
      const inv = den / S
      const ax = c * inv
      const ay = -s * inv
      let wx = bx - Cx * ax - v * s
      let wy = by - Cx * ay - v * c
      // distance haze: colours step towards the horizon colour, a few shades at a time
      let fog = 0
      if (q > 0 && v > fogStart) {
        const f = (v - fogStart) / (viewDist - fogStart)
        fog = Math.min(256, ((Math.sqrt(f) * FOG_STEPS + 0.5) | 0) * (256 / FOG_STEPS)) | 0
      }
      const keep = 256 - fog
      const fine = inv < 1.8
      const sunLine = reflected ? Cx + (S / q) * sunAcross / sunDepth : -1e6
      const sheen = reflected ? clamp(1 - Math.abs((A + tn / q) / Math.max(1, v + 1 / q) - light.tilt / sunDepth) * 1.55, 0, 1) : 0
      const shineW = Math.max(1, frame.frameW * (0.036 + 0.085 * (1 - sheen)))
      wx += ax * colLo
      wy += ay * colLo
      for (let px = colLo; px < colHi; px++, wx += ax, wy += ay) {
        // clouds: a stack of up to CK layers floating at CLOUD_ALT
        if (cloudsOn) {
          const cv = _cn[((((wy - cdy + NC) | 0) & NCM) << NCSHIFT) | (((wx - cdx + NC) | 0) & NCM)]
          if (cv !== 0 && cv >> 4 < rankMax) {
            const tk = cv & 15
            const zt = CLOUD_ALT + tk - 1
            let y0 = rowNow[zt]
            let y1 = rowPrev[zt]
            if (y0 < rowLo) y0 = rowLo
            if (y1 > rowHi) y1 = rowHi
            if (y0 < y1) {
              let col = cloudTop[tk - 1]
              if (fog > 0) col = mixHaze(col, keep, fog)
              for (let y = y0, o = y0 * W + px; y < y1; y++, o += W) {
                // the thinnest rim is a checker, so the cloud edge is soft
                if (_fb[o] !== 0 || (tk === 1 && ((px + y) & 1) === 0)) continue
                _fb[o] = col
                _zb[o] = v
              }
            }
            // its underside, when the camera is below the clouds
            let u0 = rowPrev[CLOUD_ALT]
            let u1 = rowNow[CLOUD_ALT]
            if (u0 < u1) {
              if (u0 < rowLo) u0 = rowLo
              if (u1 > rowHi) u1 = rowHi
              const col = fog > 0 ? mixHaze(cloudUnder, keep, fog) : cloudUnder
              for (let y = u0, o = u0 * W + px; y < u1; y++, o += W) {
                if (_fb[o] !== 0 || (tk === 1 && ((px + y) & 1) === 0)) continue
                _fb[o] = col
                _zb[o] = v
              }
            }
            for (let k = tk - 2; k >= 0; k--) {
              let ya = rowPrev[CLOUD_ALT + k + 1]
              let yb = rowPrev[CLOUD_ALT + k]
              if (ya < rowLo) ya = rowLo
              if (yb > rowHi) yb = rowHi
              if (ya >= yb) continue
              let col = cloudSide[k]
              if (fog > 0) col = mixHaze(col, keep, fog)
              for (let y = ya, o = ya * W + px; y < yb; y++, o += W) {
                if (_fb[o] === 0) { _fb[o] = col; _zb[o] = v }
              }
            }
          }
        }
        // terrain
        const gx = wx | 0
        const gy = wy | 0
        const idx = ((gy & NM) << NSHIFT) | (gx & NM)
        const h = _h[idx]
        let cY = _cy[px]
        let yT = rowNow[h]
        let yR = rowPrev[h]
        if (yT >= cY && yR >= cY) continue
        const mat = _m[idx]
        // shadows: clouds, then the jets
        let shade = 0
        if (cloudsOn) {
          const sv = _cn[((((gy + csy) | 0) & NCM) << NCSHIFT) | (((gx + csx) | 0) & NCM)]
          if ((sv & 15) > 1 && sv >> 4 < rankMax) shade = 1
        }
        if (shade === 0 && nShadow > 0) {
          for (let j = 0; j < nShadow; j++) {
            const dx = gx - sjx[j] + sx * h
            const dy = gy - sjy[j] + sy * h
            if (dx > -reach && dx < reach && dy > -reach && dy < reach) {
              const a = (dx * srx[j] + dy * sry[j]) * sic[j]
              const b = (dx * sfx[j] + dy * sfy[j]) * isc
              const { w, h, cells, pivot } = silhouettes[j]
              const i = Math.floor(a + w / 2)
              const k = Math.floor(pivot - b)
              if (i >= 0 && i < w && k >= 0 && k < h && cells[k * w + i]) { shade = 1; break }
            }
          }
        }
        let top
        let side
        if (mat < 4) {
          top = shade ? topShade[mat] : topLit[mat]
          if (mat === 3) {
            if (((_nz[((gy & 255) << 8) | (gx & 255)] + tF) & 255) < 120) top = shade ? topShade[2] : foamCol
          } else if (shade === 0 && fine) {
            const n1 = _nz[((gy & 255) << 8) | (((gx + tW1) >> 2) & 255)]
            if (n1 > 243) {
              const n2 = _nz[(((gy + 91) & 255) << 8) | (((gx + 1024 - tW2) >> 2) & 255)]
              if (n2 > 128) top = n1 > 252 ? sparkB : sparkA
            }
          }
          if (sheen > 0 && !shade && mat < 3 && Math.abs(px - sunLine) < shineW) {
            const glint = _nz[((gy & 255) << 8) | (((gx + tW2) >> 3) & 255)]
            const strength = (1 - Math.abs(px - sunLine) / shineW) * sheen * light.visibility
            if (glint * strength > 46) top = blend(top, glint > 193 ? sparkB : light.sunGlow, Math.round(244 * strength))
          }
          side = top
        } else {
          top = shade ? topShade[mat] : topLit[mat]
          side = shade ? sideShade[mat] : sideLit[mat]
          if (mat >= M.chalk && mat <= M.slate && (_h[idx - 1] < h || _h[idx + 1] < h)) side = sideShade[mat]
          if (mat === M.signal && ((time * 2) | 0) % 3 === 0) top = pack(255, 100, 64)
          if (mat === M.lamp || mat === M.beacon) top = blend(top, litGlass, 256 * windows)
          if (mat === M.cable) {
            const wire = fog ? mixHaze(side, keep, fog) : side
            const deckY = rowNow[Math.min(11, h - 1)]
            const stop = Math.min(cY, (gx & 7) === 0 ? deckY : yR + 1)
            for (let y = Math.max(rowLo, Math.min(yT, yR)); y < stop; y++) {
              const o = y * W + px
              if (!_fb[o]) { _fb[o] = wire; _zb[o] = v }
            }
            yT = deckY
            yR = rowPrev[Math.min(11, h - 1)]
            top = topLit[M.bridge]
            side = sideLit[M.road]
          }
        }
        if (fog > 0) {
          top = mixHaze(top, keep, fog)
          side = mixHaze(side, keep, fog)
        }
        // the wall of this column, where it starts …
        if (yR < cY) {
          if (yR < rowLo) yR = rowLo
          const glazed = mat >= M.chalk && mat <= M.slate && ((gx + gy) & 3) !== 0 && inv < 3
          if (glazed && cY - yR > 1) {
            const phase = rowPrev[h]
            for (let y = yR, o = yR * W + px; y < cY; y++, o += W) {
              if (_fb[o] !== 0) continue
              const floor = ((y - phase) * inv) | 0
              const windowSeed = _nz[(((gx + gy) & 255) << 8) | ((floor * 7 + gy) & 255)]
              const glass = windowSeed > 201 ? litGlass : towerGlass
              const pane = (floor & 3) === 2 && (windowSeed >= 100 * windows)
              _fb[o] = pane ? fog > 0 ? mixHaze(glass, keep, fog) : glass : side
              _zb[o] = v
            }
          } else {
            for (let y = yR, o = yR * W + px; y < cY; y++, o += W) {
              if (_fb[o] === 0) { _fb[o] = side; _zb[o] = v }
            }
          }
          cY = yR
        }
        // … and its top, up to where it ends (unless the camera is below it)
        if (yT < cY) {
          const y0 = yT < rowLo ? rowLo : yT
          for (let y = y0, o = y0 * W + px; y < cY; y++, o += W) {
            if (_fb[o] === 0) { _fb[o] = top; _zb[o] = v }
          }
          cY = yT
        }
        _cy[px] = cY
      }
    }
  }

  return { recolor, drawWorld, drawSky: sky.draw }
}
