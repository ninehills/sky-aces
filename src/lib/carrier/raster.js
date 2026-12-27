import { pack } from '../palette.js'
import { blend } from '../eject/pixels.js'
import { paint } from './mesh.js'
import { coating } from './cinema.js'
import { shieldZone } from './layout.js'

const edge = pack(8,18,35)
const gilt = pack(255, 217, 19), rim = pack(255, 226, 82), spark = pack(255, 249, 185)
const clear = 1e8
const NEAR = 0.12

export function createRaster() {
  let depth = new Float32Array(0)
  let pixels = new Uint32Array(0)
  let view, coated, beamSize
  let surface = new Uint8Array(0)
  let left, top, right, bottom
  let x = new Float32Array(0), y = new Float32Array(0), d = new Float32Array(0)
  let rawX = new Float32Array(0), rawY = new Float32Array(0), rawD = new Float32Array(0)
  const colors = new Uint32Array(paint.length)
  const indices = new Uint16Array(4)
  const dark = new Uint32Array(paint.length)

  function begin(frame, light, air) {
    view = frame
    const size = frame.W * frame.H
    if (size > depth.length) {
      depth = new Float32Array(size)
      pixels = new Uint32Array(size)
      surface = new Uint8Array(size)
    }
    depth.fill(clear, frame.W * frame.rowLo, frame.W * frame.rowHi)
    left = frame.colHi
    right = frame.colLo
    top = frame.rowHi
    bottom = frame.rowLo
    const sun = 1 - 0.64 * light.night - 0.19 * air.shade
    for (let k = 0; k < paint.length; k++) {
      const c = paint[k]
      const v = k >= 16 ? 1 : sun
      const base = pack((c >> 16) * v, ((c >> 8) & 255) * v, (c & 255) * v + (k < 16 ? 19 * light.night : 0))
      colors[k] = base
      dark[k] = blend(colors[k], edge, 177)
    }
  }

  function triangle(a, b, c, color) {
    if (y[b] < y[a]) { const v = a; a = b; b = v }
    if (y[c] < y[b]) { const v = b; b = c; c = v }
    if (y[b] < y[a]) { const v = a; a = b; b = v }
    const { W, rowLo, rowHi, colLo, colHi } = view
    const y0 = Math.max(rowLo, Math.ceil(y[a])), y1 = Math.min(rowHi, Math.ceil(y[c]))
    if (y0 >= y1 || (x[a] < colLo && x[b] < colLo && x[c] < colLo) || (x[a] >= colHi && x[b] >= colHi && x[c] >= colHi)) return
    const inv = 1 / (y[c] - y[a])
    const slope = (x[c] - x[a]) * inv
    const zStep = (d[c] - d[a]) * inv
    const width = x[b] - x[a] - (y[b] - y[a]) * slope
    if (Math.abs(width) < 1e-4) return
    const dz = (d[b] - d[a] - (y[b] - y[a]) * zStep) / width
    const ab = (x[b] - x[a]) / (y[b] - y[a] || 1)
    const bc = (x[c] - x[b]) / (y[c] - y[b] || 1)
    for (let row = y0; row < y1; row++) {
      const ax = x[a] + (row - y[a]) * slope
      const bx = row < y[b] ? x[a] + (row - y[a]) * ab : x[b] + (row - y[b]) * bc
      const start = Math.max(colLo, Math.ceil(Math.min(ax, bx)))
      const end = Math.min(colHi, Math.ceil(Math.max(ax, bx)))
      if (start >= end) continue
      let z = d[a] + (row - y[a]) * zStep + (start - ax) * dz
      let at = row * W + start
      for (let i = start; i < end; i++, at++, z += dz) {
        if (z >= depth[at]) continue
        depth[at] = z
        pixels[at] = color
        surface[at] = coated
      }
      if (start < left) left = start
      if (end > right) right = end
    }
    if (top > y0) top = y0
    if (bottom < y1) bottom = y1
  }

  function clip(a, b, c, n, near, color) {
    if (rawD[a] < near && rawD[b] < near && rawD[c] < near) return
    let k = 0
    for (let j = 0; j < 3; j++) {
      const from = j === 0 ? c : j === 1 ? a : b
      const to = j === 0 ? a : j === 1 ? b : c
      if ((rawD[from] < near) !== (rawD[to] < near)) {
        const p = (near - rawD[from]) / (rawD[to] - rawD[from])
        x[n] = view.vCx + (rawX[from] + (rawX[to] - rawX[from]) * p) / NEAR
        y[n] = view.vCy + (rawY[from] + (rawY[to] - rawY[from]) * p) / NEAR
        d[n] = near / NEAR
        indices[k++] = n++
      }
      if (rawD[to] >= near) indices[k++] = to
    }
    triangle(indices[0], indices[1], indices[2], color)
    if (k === 4) triangle(indices[0], indices[2], indices[3], color)
  }

  function model(mesh, j, ax, scale, dim, shielded) {
    coated = mesh.laser ? 2 : Number(shielded)
    if (mesh.laser) beamSize = ax.fadeDiameter * view.vS / view.frameH
    const { vCx, vCy, vQ, vS, vTan, vSin, vCos, cam } = view
    const pts = mesh.vertices
    const n = pts.length / 3
    if (x.length < n+3) {
      const size = n+3
      x = new Float32Array(size)
      y = new Float32Array(size)
      d = new Float32Array(size)
      rawX = new Float32Array(size)
      rawY = new Float32Array(size)
      rawD = new Float32Array(size)
    }
    const near = vQ > 0 ? (NEAR - 1) / vQ : -Infinity
    const ox = j.x - cam.x, oy = j.y - cam.y, oz = j.z - cam.alt
    let all = true
    for (let i = 0, p = 0; i < n; i++, p += 3) {
      const r = pts[p] * scale, f = pts[p+1] * scale, u = pts[p+2] * scale
      const wx = ox + r*ax.rx + f*ax.fx + u*ax.ux
      const wy = oy + r*ax.ry + f*ax.fy + u*ax.uy
      const h = oz + r*ax.rz + f*ax.fz + u*ax.uz
      const dist = -(wx * vSin + wy * vCos)
      const inv = 1 / (1 + vQ * dist)
      rawD[i] = dist
      rawX[i] = vS * (wx * vCos - wy * vSin)
      rawY[i] = -vS * (h + dist * vTan)
      if (dist < near) { all = false; continue }
      x[i] = vCx + rawX[i] * inv
      y[i] = vCy + rawY[i] * inv
      d[i] = dist * inv
    }
    const index = mesh.indices
    const palette = dim ? dark : colors
    for (let k = 0, t = 0; k < index.length; k += 3, t++) {
      const a = index[k], b = index[k+1], c = index[k+2]
      const color = palette[mesh.colors[t]]
      if (all || (rawD[a] >= near && rawD[b] >= near && rawD[c] >= near)) triangle(a,b,c,color)
      else clip(a,b,c,n,near,color)
    }
  }

  function flush(carrier, clock) {
    const { W, trails, fb, zbuf, atmosphere, vQ, rowLo, rowHi, colLo, colHi } = view
    if (right <= left) return
    const { cam, vCx, vCy, vYaw, vS, vTan } = view
    const { j } = carrier.body
    const cs = Math.cos(j.yaw + vYaw), sn = Math.sin(j.yaw + vYaw)
    const s = Math.sin(j.yaw), c = Math.cos(j.yaw)
    const localX = (cam.x-j.x)*c + (cam.y-j.y)*s
    const localY = (cam.x-j.x)*s - (cam.y-j.y)*c
    const tick = clock * 73
    const pulseAge = carrier.clock - carrier.ripple
    const mask = coating(carrier)
    const x0 = Math.max(left-1, colLo), x1 = Math.min(right+1, colHi)
    const y0 = Math.max(top-1, rowLo), y1 = Math.min(bottom+1, rowHi)
    for (let row = y0; row < y1; row++) {
      let i = W * row + x0
      for (let col = x0; col < x1; col++, i++) {
        let z = depth[i]
        let color = pixels[i]
        let nearest = i
        if (z >= clear) {
          z = Math.min(col === x0 ? clear : depth[i-1], col === x1-1 ? clear : depth[i+1],
            row === y0 ? clear : depth[i-W], row === y1-1 ? clear : depth[i+W])
          if (z >= clear) continue
          color = edge
          nearest = col > x0 && depth[i-1] === z ? i-1 : col+1 < x1 && depth[i+1] === z ? i+1 :
            row > y0 && depth[i-W] === z ? i-W : i+W
        }
        const distance = z / (1 - vQ * z)
        if (mask && surface[nearest] === 1) {
          const unit = (1 + vQ * distance) / vS
          const across = (col - vCx) * unit
          const local = localX + across * cs - distance * sn
          const zone = shieldZone(local)
          if (mask & (1 << zone)) {
            const impact = pulseAge < 0.36 && zone === shieldZone(carrier.rippleX) ?
              (1 - pulseAge / 0.36) * Math.max(0, 1 - Math.abs(Math.abs(local - carrier.rippleX) - pulseAge * 145) / 22) : 0
            const pulse = (local + 2048 - tick % 380) % 380
            const glint = Math.max(0, 1 - Math.abs(pulse - 46) / 21)
            if (i !== nearest) color = glint > 0.4 || impact > 0.5 ? spark : rim
            else {
              const longitudinal = localY + across * sn + distance * cs
              const height = cam.alt - j.z + (vCy - row) * unit - vTan * distance
              const u = Math.abs((local + 510) % 30 - 15)
              const v = Math.abs((longitudinal + height * 0.86 + 520) % 17.32 - 8.66)
              const seam = Math.abs(u + v * 0.577 - 10) < 0.66 || v < 0.7 && u > 10 || v > 7.96 && u < 5
              const wire = unit < 3.3 && seam
              const amount = 93 + 43 * glint + 67 * impact
              color = blend(color, wire ? spark : gilt, Math.round(amount + (wire ? 45 : 0)))
            }
          }
        }
        if (trails) trails.pixel(col, row, distance)
        else {
          if (distance > zbuf[i]) continue
          zbuf[i] = Math.max(distance, view.playerDepth ?? -1e9)
          const laser = surface[nearest] === 2 && vQ > 0
          if (laser && i !== nearest) color = pack(128,37,21)
          if (atmosphere) color = atmosphere.aircraft(i, color, distance)
          if (laser) {
            const size = beamSize / (1 + vQ*distance)
            const step = Math.min(7, Math.max(0, Math.floor((size - 0.48) * 7)))
            color = blend(fb[i], color, 256 - 30 * step)
          }
        }
        fb[i] = color
      }
    }
  }

  return { begin, model, flush }
}
