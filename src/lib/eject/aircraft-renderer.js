import {
  JET_W, JET_L, JET_H,
  JET_PIVOT_K as PIV_K, JET_PIVOT_Y as PIV_Y,
  JET_ENGINE_A as ENGINE_A, JET_ENGINE_Y as ENGINE_Y, JET_ENGINE_R as ENGINE_R, JET_NOZZLE_K as NOZZLE_K,
} from '../jet-model.js'
import { byType } from '../aircraft.js'
import { composeAircraft, fighterSlices } from '../airframes.js'
import { createVoxelPainter } from '../voxel-sprite.js'
import { axes } from './kinematics.js'
import { clamp } from './math.js'
import { enginePower, exhaustPalette, paintExhaust } from './exhaust.js'
import { createPaint } from './paint.js'
import { scarInk, scarMap } from './condition.js'
import { blend } from './pixels.js'

const FLAME_MAX = 6 // smooth flames: two a jet
export const FLAME_F = 16 // numbers kept per smooth flame
const FLAME_GROW = 1.3 // a smooth flame fades out along its length, so it is drawn this much longer

// 四个象限在半像素内都有相邻采样点时，中心样本无论如何取整都会与其中一点重合。
function compactSamples(xs, ys, count, limit) {
  let out = 0
  for (let i = 0; i < count; i++) {
    let mask = 0
    const x = xs[i], y = ys[i]
    if (i < count - 1) {
      const skipped = i + 1 - out
      for (let n = 0; n < count - skipped; n++) {
        const j = n < out ? n : n + skipped
        const dx = xs[j] - x
        if (Math.abs(dx) > limit) continue
        const dy = ys[j] - y
        if (Math.abs(dy) > limit) continue
        mask |= (dx < 0 ? 5 : dx > 0 ? 10 : 15) & (dy < 0 ? 3 : dy > 0 ? 12 : 15)
        if (mask === 15) break
      }
    }
    if (mask === 15) continue
    xs[out] = x
    ys[out] = y
    out++
  }
  return out
}

function fighterGeometry() {
  // ── the jet's slices as lists of voxels
  const slices = fighterSlices()
  const sliceA = []
  const sliceB = []
  const sliceC = []
  let firstSlice = JET_H
  for (let y = 0; y < JET_H; y++) {
    const s = slices[y]
    let n = 0
    for (let o = 0; o < s.length; o++) if (s[o]) n++
    const a = new Float32Array(n)
    const b = new Float32Array(n)
    const c = new Uint8Array(n)
    let j = 0
    for (let k = 0; k < JET_L; k++) {
      for (let i = 0; i < JET_W; i++) {
        const v = s[k * JET_W + i]
        if (!v) continue
        a[j] = i - (JET_W - 1) / 2
        b[j] = PIV_K - k
        c[j] = v
        j++
      }
    }
    if (n && y < firstSlice) firstSlice = y
    sliceA.push(a)
    sliceB.push(b)
    sliceC.push(c)
  }
  // where the canopy's glass is: it lifts like a lid, hinged at its back edge, and the seat is under it
  let lidB0 = 1e9
  let lidB1 = -1e9
  let lidY0 = JET_H
  for (let y = 0; y < JET_H; y++) {
    for (let v = 0; v < sliceC[y].length; v++) {
      if ((sliceC[y][v] - 1) >> 4 !== 2) continue
      if (sliceB[y][v] < lidB0) lidB0 = sliceB[y][v]
      if (sliceB[y][v] > lidB1) lidB1 = sliceB[y][v]
      if (y < lidY0) lidY0 = y
    }
  }
  if (lidB0 > lidB1) { lidB0 = 6; lidB1 = 14; lidY0 = Math.round(PIV_Y) + 3 } // a jet with no glass: a guess
  const SEAT_B = (lidB0 + lidB1) / 2
  const SEAT_H = lidY0 - PIV_Y
  const scars = sliceA.map((row, i) => scarMap('fighter', row, sliceB[i]))
  const model = { sliceA, sliceB, sliceC, scars }
  return { model, firstSlice, lidB0, lidB1, lidY0, SEAT_B, SEAT_H }
}

const { model, firstSlice, lidB0, lidB1, lidY0, SEAT_B, SEAT_H } = fighterGeometry()
const { sliceA, sliceB, sliceC } = model

export function createAircraftRenderer({ inkPals, enemyPals, allyPals, painter, pilotAboard }) {
  const seats = {
    fighter: { forward: SEAT_B, height: SEAT_H + 0.5 },
    interceptor: { forward: 17, height: 4 },
    bomber: { forward: 20, height: 5 },
  }
  const paint = createPaint()
  // Smooth flames are not drawn into the picture: the fire layer over it draws them. For each:
  // nozzle x y, a point straight behind it x y, tip x y (frame px), radius at the nozzle,
  // how much larger things are at the tip, thrust 0..1, strength 0..1, how much of the nozzle,
  // middle and tip can be seen, which flame it is, the afterburner setting, and its true
  // length in nozzle radii.
  const flameData = new Float32Array(FLAME_MAX * FLAME_F)
  const flameOut = { count: 0, data: flameData }
  const flameSeen = new Float32Array(FLAME_MAX * 3).fill(1)
  const flameV = [0, 0, 0]

  const offX = new Float32Array(512)
  const offY = new Float32Array(512)
  const sliceOrder = new Int32Array(JET_H)
  const sliceKey = new Float64Array(JET_H)
  const pose = new Float64Array(9)
  const lightIn = new Float64Array(3)
  const planePainter = createVoxelPainter()
  function drawAirframe(frame, stateNow, { j, type, turrets, state }, base, opacity) {
    const { W, H, fb, zbuf, vQ, vS, vCx, vCy, vCos, vSin, vTan, colLo, colHi, rowLo, rowHi, screenPoint } = frame
    const { p, time, sunlight, outlineCol, spreadNow, burn, scale } = stateNow
    if (opacity < 0.004 || j.away) return
    const point = screenPoint(j)
    if (!point) return
    const { x: cx, y: cy, scale: prM, distance } = point
    const reach = (byType[type].reach + 16) * prM * scale
    if (cx < colLo - reach || cx > colHi + reach || cy < rowLo - reach || cy > rowHi + reach) return
    const ax = axes(j)
    const stretch = Math.min(7, spreadNow)
    const slope = vTan + (vQ * (cy - vCy)) / vS
    const skew = (vQ * (cx - vCx)) / vS
    const depth = Math.hypot(1, slope, skew)
    const transform = (i, x, y, z, spacing) => {
      const d = -(x * vSin + y * vCos)
      const across = x * vCos - y * vSin
      pose[i] = prM * scale * spacing * (across - skew * d)
      pose[i + 1] = -prM * scale * spacing * (z + slope * d)
      pose[i + 2] = (spacing * (d + skew * across - slope * z)) / depth
      lightIn[i / 3] = -x * sunlight.sunX - y * sunlight.sunY + z * 1.1
    }
    transform(0, ax.rx, ax.ry, ax.rz, 1)
    transform(3, ax.fx, ax.fy, ax.fz, 1)
    transform(6, ax.ux, ax.uy, ax.uz, stretch)
    const power = type === 'bomber' ? 0 : enginePower(j, type, stateNow)
    const flame = state === 0 && stretch < 2.6 ? burn * p.afterburner * (1 + 1.35 * power) : 0
    const palette = paint.shell(ax, base, stateNow, j)
    if (type !== 'bomber') paintExhaust(palette, power)
    const brush = frame.fleet?.airframe(distance, opacity, outlineCol, palette) ?? planePainter
    composeAircraft(brush, type, pose, lightIn, cx, cy, time, turrets, flame, j.condition.grade)
    if (!frame.fleet) planePainter.end(fb, zbuf, W, H, distance, palette, outlineCol, 3, null, opacity, frame.atmosphere)
  }

  let jetMask = new Uint8Array(0)
  let backdrop = new Uint32Array(0)
  function drawJet(frame, state, j, index, fade) {
    const { W, H, fb, zbuf, cam, vCos, vSin, vQ, vS, vTan, vCx, vCy, vC, vK } = frame
    const { p, time, outlineCol, introT, spreadNow, burn, scale: sc,
      boarding, climbTilt, flameBend, cockpit } = state
    if (j.type && j.type !== 'fighter') {
      drawAirframe(frame, state, { j, type: j.type, turrets: j.turrets, state: index < 0 ? 1 : 0 }, inkPals, fade)
      return
    }
    if (j.away) return
    const openCanopy = j.glass && j.lid > 0
    const lidUp = !j.glass || openCanopy
    const c = vCos
    const s = vSin
    const q = vQ
    const S = vS
    const tn = vTan
    const ax = axes(j)
    // the jet's own axes in view space, per voxel: across the screen (U), into it (V), up (W)
    const rU = (ax.rx * c - ax.ry * s) * sc
    const rV = -(ax.rx * s + ax.ry * c) * sc
    const rW = ax.rz * sc
    const fU = (ax.fx * c - ax.fy * s) * sc
    const fV = -(ax.fx * s + ax.fy * c) * sc
    const fW = ax.fz * sc
    const uU = (ax.ux * c - ax.uy * s) * sc
    const uV = -(ax.ux * s + ax.uy * c) * sc
    const uW = ax.uz * sc
    const dx = j.x - cam.x
    const dy = j.y - cam.y
    const cU = dx * c - dy * s
    const cV = -(dx * s + dy * c)
    const cW = j.z - cam.alt
    if (fade < 0.004) return
    const fading = fade < 1
    if (!frame.fleet || openCanopy) {
      if (jetMask.length < W * H) jetMask = new Uint8Array(W * H)
      if (fading && backdrop.length < W * H) backdrop = new Uint32Array(W * H)
    }
    const _bg = backdrop
    const den0 = 1 + q * cV
    if (den0 < 0.2) return
    const m0 = S / den0
    const cx = vCx + m0 * cU
    const cy = vCy - m0 * (cW + tn * cV)
    const far = JET_L * sc * m0 + 40
    if (cx < frame.colLo - far || cy < frame.rowLo - far || cx > frame.colHi + far || cy > frame.rowHi + far + (introT < 2 ? H : 0)) return
    // screen steps for one voxel along the wing and along the fuselage, at the jet's centre
    const prx = m0 * rU
    const pry = -m0 * (rW + tn * rV)
    const pfx = m0 * fU
    const pfy = -m0 * (fW + tn * fV)
    const _fb = fb
    const _mk = jetMask
    const _zb = zbuf
    const [palL, palR] = paint.stack(ax, j.foe ? enemyPals.fighter : inkPals, state, j)
    const boost = enginePower(j, 'fighter', state)
    const { flame: flamePal, nozzle } = exhaustPalette(boost)
    palL.set(nozzle, 49)
    palR.set(nozzle, 49)
    let x0 = W
    let y0 = H
    let x1 = -1
    let y1 = -1
    // several samples per voxel, more the larger it is drawn, so a turned slice has no pin-holes
    const big = (sc * S) / Math.max(0.2, den0 - q * JET_L * 0.6 * sc)
    const ns = clamp(Math.ceil(big * 2 - 0.24), 2, 8)
    // … and each voxel is as thick as it is wide: where the slices would come apart on screen (the
    // jet seen from its side, climbing or diving steeply), the gap between one and the next is filled
    const pux = m0 * uU
    const puy = -m0 * (uW + tn * uV)
    const nu = clamp(Math.ceil(Math.hypot(pux, puy) * 1.15), 1, 8)
    let nOff = 0
    for (let i = 0; i < ns; i++) {
      for (let k = 0; k < ns; k++) {
        const oi = (i + 0.5) / ns - 0.5
        const ok = (k + 0.5) / ns - 0.5
        for (let e = 0; e < nu; e++) {
          const ou = (e + 0.5) / nu - 0.5
          offX[nOff] = oi * prx + ok * pfx + ou * pux
          offY[nOff] = oi * pry + ok * pfy + ou * puy
          nOff++
        }
      }
    }
    if (nOff > 16) {
      const right = (JET_W - 1) / 2
      const forward = Math.max(PIV_K, JET_L - 1 - PIV_K)
      const extension = openCanopy ? lidB1 - lidB0 : 0
      const up = Math.max(PIV_Y, JET_H - 1 - PIV_Y + extension) * spreadNow
      const nearest = den0 - q * (Math.abs(rV) * right + Math.abs(fV) * forward + Math.abs(uV) * up)
      const limit = 0.49999 * Math.max(0.2, nearest) / den0
      nOff = compactSamples(offX, offY, nOff, limit)
    }
    // slices are drawn from the one farthest from eye level to the nearest, so nearer ones cover
    let eye
    if (q < 1e-6) eye = tn * uW - uV >= 0 ? 1e9 : -1e9
    else eye = (-cU * uU + (-1 / q - cV) * uV + (tn / q - cW) * uW) / (sc * sc)
    for (let y = 0; y < JET_H; y++) {
      sliceOrder[y] = y
      sliceKey[y] = Math.abs((y - PIV_Y) * spreadNow - eye)
    }
    for (let i = 1; i < JET_H; i++) {
      const y = sliceOrder[i]
      const key = sliceKey[y]
      let k = i - 1
      while (k >= 0 && sliceKey[sliceOrder[k]] < key) { sliceOrder[k + 1] = sliceOrder[k]; k-- }
      sliceOrder[k + 1] = y
    }
    const it = j.foe ? 99 : introT - index * 0.25
    const flameOn = burn > 0.02 && p.afterburner > 0.01 && spreadNow < 2.6
    const flick = 0.82 + 0.18 * Math.sin(time * 47 + index * 2) * Math.sin(time * 31)
    const flameLength = state.idleFlame * (1 + 1.6 * boost)
    const flameLen = flameLength * flick
    const flameWide = 1.15 * (1 + 0.22 * boost)
    const behind = vC + vK > 0.5 // seen from behind, the flames sit in front of the whole tail
    const bend = j === state.lead ? flameBend : 0
    const arch = j === state.lead ? climbTilt * 0.35 : 0
    const smooth = p.flameStyle === 'realistic' && !j.foe // (the smooth flames are kept for the player's own flight)
    const dropOf = (y) => {
      // the intro: slices fall in from the top one after another and land on the stack
      if (it >= 2) return 0
      const tt = (it - (y - firstSlice) * 0.07) / 0.36
      if (tt <= 0) return NaN
      return tt < 1 ? -(1 - tt * tt) * ((H >> 1) + 44) : 0
    }
    // afterburner, sliced the same way so it stacks with the jet
    const flames = (y, bU, bV, bW, drop) => {
      const dyv = (y + 0.5 - ENGINE_Y) / (ENGINE_R * 1.25)
      if (dyv <= -1 || dyv >= 1 || flameLen <= 0.5) return
      const prof = Math.sqrt(1 - dyv * dyv)
      for (let e = -1; e <= 1; e += 2) {
        for (let t = 0; t < flameLen; t += 0.5) {
          const u = t / flameLen
          const rad = ENGINE_R * flameWide * Math.pow(1 - u, 0.75) * prof * (0.9 + 0.2 * Math.sin(t * 1.9 - time * 40 + e))
          if (rad < 0.2) continue
          const b = PIV_K - NOZZLE_K - t
          // the plume trails round the inside of a turn, and along the arc of a climb or dive
          const curl = (t * t) / flameLen
          const swing = bend * curl
          const lift = arch * curl
          for (let a = -rad; a <= rad; a += 0.5) {
            const aa = e * ENGINE_A + a + swing
            const V = bV + aa * rV + b * fV + lift * uV
            const den = 1 + q * V
            if (den < 0.2) continue
            const m = S / den
            const heat = u * 0.9 + (Math.abs(a) / (rad + 0.01)) * 0.55 + Math.abs(dyv) * 0.3 - 0.16 * boost
            const col = flamePal[heat < 0.28 ? 0 : heat < 0.5 ? 1 : heat < 0.75 ? 2 : heat < 1.0 ? 3 : heat < 1.25 ? 4 : 5]
            const fx = Math.round(vCx + m * (bU + aa * rU + b * fU + lift * uU))
            const fy = Math.round(vCy - m * (bW + aa * rW + b * fW + lift * uW + tn * V) + drop)
            const size = Math.max(1, Math.ceil(m * sc * 0.55))
            const deep = Math.max(size, Math.ceil(Math.abs(puy) * (m / m0) * 1.1)) // (as tall as the gap to the next slice of it)
            for (let yy = fy - ((deep - size) >> 1); yy < fy + size + ((deep - size + 1) >> 1); yy++) {
              for (let xx = fx; xx < fx + size; xx++) {
                if (xx < 0 || yy < 0 || xx >= W || yy >= H) continue
                const at = yy * W + xx
                if (_zb[at] < V - 1) continue
                if (fading && _mk[at] === 0) _bg[at] = _fb[at]
                _fb[at] = col
                _mk[at] = 2 // flame: never outlined
              }
            }
            if (fx < x0) x0 = fx
            if (fx + size > x1) x1 = fx + size
            if (fy < y0) y0 = fy
            if (fy + size > y1) y1 = fy + size
          }
        }
      }
    }
    // a smooth flame is only measured here: where its nozzle, a point straight behind it and its
    // tip (which swings out in a turn) fall in the frame, and how much of it the world hides
    const smoothFlames = () => {
      // (the fire flickers by itself, so its length is held much steadier than the pixel flames')
      const L = flameLength * (0.94 + 0.3 * (flick - 0.82)) * FLAME_GROW
      const wide = ENGINE_R * (1 + 0.12 * boost) * 1.5
      const show = fade * (1 - cockpit)
      if (L <= 0.6 || show < 0.01) return
      const hgt = (ENGINE_Y - 0.5 - PIV_Y) * spreadNow
      const bU = cU + hgt * uU
      const bV = cV + hgt * uV
      const bW = cW + hgt * uW
      for (let e = -1; e <= 1; e += 2) {
        if (flameOut.count >= FLAME_MAX) return
        const o = flameOut.count * FLAME_F
        let inView = true
        let mA = 0
        let mC = 0
        for (let n = 0; n < 3; n++) {
          const curl = n === 2 ? L : 0
          const aa = e * ENGINE_A + bend * curl
          const b = PIV_K - NOZZLE_K - n * 0.5 * L
          const lift = arch * curl
          const V = bV + aa * rV + b * fV + lift * uV
          const den = 1 + q * V
          if (den < 0.2) { inView = false; break }
          const m = S / den
          flameData[o + n * 2] = vCx + m * (bU + aa * rU + b * fU + lift * uU)
          flameData[o + n * 2 + 1] = vCy - m * (bW + aa * rW + b * fW + lift * uW + tn * V)
          flameV[n] = V
          if (n === 0) mA = m
          else if (n === 2) mC = m
        }
        if (!inView) continue
        const rad = wide * sc * mA
        const slot = ((index < 0 ? 2 : index) * 2 + (e > 0 ? 1 : 0)) % FLAME_MAX
        for (let n = 0; n < 3; n++) {
          const mid = n === 1
          const px = mid ? 0.25 * flameData[o] + 0.5 * flameData[o + 2] + 0.25 * flameData[o + 4] : flameData[o + n * 2]
          const py = mid ? 0.25 * flameData[o + 1] + 0.5 * flameData[o + 3] + 0.25 * flameData[o + 5] : flameData[o + n * 2 + 1]
          const V = mid ? 0.25 * flameV[0] + 0.5 * flameV[1] + 0.25 * flameV[2] : flameV[n]
          let open = 0
          for (let k = 0; k < 5; k++) {
            const xx = Math.round(px + (k === 1 ? -rad : k === 2 ? rad : 0))
            const yy = Math.round(py + (k === 3 ? -rad : k === 4 ? rad : 0))
            if (xx < 0 || yy < 0 || xx >= W || yy >= H || _zb[yy * W + xx] >= V - 1) open++
          }
          // eased, so a flame slips behind a cloud rather than blinking out
          const at = slot * 3 + n
          flameSeen[at] += (open / 5 - flameSeen[at]) * 0.3
          flameData[o + 10 + n] = flameSeen[at]
        }
        flameData[o + 6] = rad
        flameData[o + 7] = mC / mA
        flameData[o + 8] = boost
        flameData[o + 9] = show
        flameData[o + 13] = slot
        flameData[o + 14] = clamp(p.afterburner, 0, 1)
        flameData[o + 15] = L / wide
        flameOut.count++
      }
    }
    if (frame.fleet) {
      frame.fleet.jet(model, {
        center: [cU, cV, cW], across: [rU, rV, rW], forward: [fU, fV, fW], up: [uU, uV, uW],
        lidUp, grade: j.condition.grade, palL, palR, outline: outlineCol, fade, order: sliceOrder, drop: dropOf, spread: spreadNow, m0, sc,
        nOff, offX, offY, flameLen: flameOn && !smooth ? flameLen : 0, flameWide, flamePal, bend, arch, boost, behind, puy,
      })
    } else {
      for (let n = 0; n < JET_H; n++) {
        const y = sliceOrder[n]
        const cnt = sliceC[y].length
        if (cnt === 0) continue
        const drop = dropOf(y)
        if (drop !== drop) continue
        const hgt = (y - PIV_Y) * spreadNow
        const bU = cU + hgt * uU
        const bV = cV + hgt * uV
        const bW = cW + hgt * uW
        const A = sliceA[y]
        const B = sliceB[y]
        const C = sliceC[y]
        for (let v = 0; v < cnt; v++) {
          const a = A[v]
          const b = B[v]
          if (lidUp && (C[v] - 1) >> 4 === 2) continue
          const V = bV + a * rV + b * fV
          const den = 1 + q * V
          if (den < 0.2) continue
          const m = S / den
          const ink = j.condition.grade ? scarInk(C[v], model.scars[y][v], a, j.condition.grade) : C[v]
          const col = a < 0 ? palL[ink] : palR[ink]
          const px = vCx + m * (bU + a * rU + b * fU)
          const py = vCy - m * (bW + a * rW + b * fW + tn * V) + drop
          const k = m / m0
          let x = 0
          let yy = 0
          for (let o = 0; o < nOff; o++) {
            x = Math.floor(px + 0.5 + offX[o] * k)
            yy = Math.floor(py + 0.5 + offY[o] * k)
            if ((x >>> 0) >= W || (yy >>> 0) >= H) continue
            const at = yy * W + x
            if (_zb[at] < V - 1) continue // a hill or a cloud is in front
            if (fading && _mk[at] === 0) _bg[at] = _fb[at]
            _fb[at] = col
            _mk[at] = 1
          }
          if (x < x0) x0 = x
          if (x > x1) x1 = x
          if (yy < y0) y0 = yy
          if (yy > y1) y1 = yy
        }
        if (flameOn && !smooth && !behind) flames(y, bU, bV, bW, drop)
      }
      if (flameOn && !smooth && behind) {
        for (let y = 0; y < JET_H; y++) {
          const drop = dropOf(y)
          if (drop !== drop) continue
          const hgt = (y - PIV_Y) * spreadNow
          flames(y, cU + hgt * uU, cV + hgt * uV, cW + hgt * uW, drop)
        }
      }
    }
    if (flameOn && smooth) smoothFlames()
    if (frame.fleet && !openCanopy) return
    // the canopy standing open: its glass, swung up about its back edge
    if (openCanopy) {
      const th = j.lid * 1.15
      const ct = Math.cos(th)
      const st = Math.sin(th)
      // the pilot, if he is in this jet (or falling into it) and its raised canopy is nearer the
      // camera than he is: he goes in first, and the glass over him
      const half = (lidB1 - lidB0) / 2
      const glaze = Math.round(150 + 106 * (1 - j.lid) * (1 - j.lid)) // (clear while it is up; as it shuts, the sky on it hides him)
      const lidV = cV + (lidY0 - PIV_Y + half * st) * uV + (lidB0 + half * ct) * fV
      const seatV = cV + (SEAT_H + 0.5) * uV + SEAT_B * fV
      if (index === 0 && !fading && boarding && vK <= 0.2 && lidV < seatV) {
        pilotAboard(_mk)
        if (painter.right >= painter.left) {
          x0 = Math.min(x0, Math.max(0, painter.left))
          y0 = Math.min(y0, Math.max(0, painter.top))
          x1 = Math.max(x1, Math.min(W - 1, painter.right))
          y1 = Math.max(y1, Math.min(H - 1, painter.bottom))
        }
      }
      for (let y = lidY0; y < JET_H; y++) {
        const A = sliceA[y]
        const B = sliceB[y]
        const C = sliceC[y]
        for (let v = 0; v < C.length; v++) {
          if ((C[v] - 1) >> 4 !== 2) continue
          const db = B[v] - lidB0
          const dh = y - lidY0
          const a = A[v]
          const b = lidB0 + db * ct - dh * st
          const hgt = (lidY0 - PIV_Y + db * st + dh * ct) * spreadNow
          const V = cV + hgt * uV + a * rV + b * fV
          const den = 1 + q * V
          if (den < 0.2) continue
          const m = S / den
          const col = a < 0 ? palL[C[v]] : palR[C[v]]
          const frame = ((C[v] - 1) & 15) <= 1
          const px = vCx + m * (cU + hgt * uU + a * rU + b * fU)
          const py = vCy - m * (cW + hgt * uW + a * rW + b * fW + tn * V)
          const k = m / m0
          let x = 0
          let yy = 0
          for (let o = 0; o < nOff; o++) {
            x = Math.round(px + offX[o] * k)
            yy = Math.round(py + offY[o] * k)
            if (x < 0 || yy < 0 || x >= W || yy >= H) continue
            const at = yy * W + x
            if (_zb[at] < V - 1) continue
            if (fading && _mk[at] === 0) _bg[at] = _fb[at]
            // its frame is solid; the glass itself is seen through (once: a pixel is glazed one pane deep)
            if (frame) { _fb[at] = col; _mk[at] = 1 } else if (_mk[at] !== 5) { _fb[at] = blend(_fb[at], col, glaze); _mk[at] = 5 }
          }
          if (x < x0) x0 = x
          if (x > x1) x1 = x
          if (yy < y0) y0 = yy
          if (yy > y1) y1 = yy
        }
      }
    }
    // a dark 1 px outline around the whole stack, so it reads over any ground
    x0 = Math.max(1, x0 - 4)
    y0 = Math.max(1, y0 - 4)
    x1 = Math.min(W - 2, x1 + 4)
    y1 = Math.min(H - 2, y1 + 4)
    for (let yy = y0; yy <= y1; yy++) {
      let o = yy * W + x0
      for (let x = x0; x <= x1; x++, o++) {
        if (_mk[o] && frame.atmosphere) _fb[o] = frame.atmosphere.aircraft(o, _fb[o], cV)
        if (fading) {
          // let what was behind show through
          if (_mk[o] !== 0) {
            const bg = _bg[o]
            const fg = _fb[o]
            const k = (fade * 256) | 0
            _fb[o] = blend(bg, fg, k)
          }
        } else if (_mk[o] === 0 && ((_mk[o - 1] | _mk[o + 1] | _mk[o - W] | _mk[o + W]) & 1) === 1 && _zb[o] >= cV - 2) {
          _fb[o] = frame.atmosphere ? frame.atmosphere.aircraft(o, outlineCol, cV) : outlineCol
        }
      }
    }
    for (let yy = y0 - 1; yy <= y1 + 1; yy++) _mk.fill(0, yy * W + x0 - 1, yy * W + x1 + 2)
  }

  function draw(frame, state, { jets, wreck, foes, allies, falling }) {
    const { cam, vSin, vCos } = frame
    paint.prepare(frame, state)
    if (state.air.obscured) {
      drawJet(frame, state, jets[0], 0, state.jetFade)
      return
    }
    if (wreck) drawJet(frame, state, wreck, -1, state.jetFade)
    const order = jets.map((j, i) => ({ j, i, d: (j.x - cam.x) * vSin + (j.y - cam.y) * vCos }))
    for (const unit of [...foes, ...allies, ...falling]) {
      if (unit.state === 2 || unit.opacity === 0 || unit.structure || unit.type === 'drone') continue
      const { j } = unit
      order.push({ j, unit, i: 3 + unit.slot, d: (j.x - cam.x) * vSin + (j.y - cam.y) * vCos })
    }
    order.sort((a, b) => a.d - b.d)
    for (const { j, i, unit } of order) {
      if (unit?.friendly) drawAirframe(frame, state, unit, allyPals, 1)
      else if (unit && unit.type !== 'fighter') drawAirframe(frame, state, unit, enemyPals[unit.type], unit.opacity ?? 1)
      else drawJet(frame, state, j, i, i === 0 ? state.jetFade : unit?.opacity ?? 1)
    }
  }

  return { draw, seats, flameOut }
}
