import { SIDE, GRID } from './field.js'

const wrap = x => x - SIDE * Math.round(x / SIDE)
const unit = GRID / SIDE
const stride = 8

export function projectClouds(frame, air, layer, emit) {
  if (air.whiteout === 1) return
  const { cam, vCos: cos, vSin: sin, colLo, colHi, rowLo, rowHi, vCx, vCy, vQ, vS, vTan } = frame
  const overhead = vQ < 0.00001
  const clip = overhead ? (vCy - rowHi) / vS - 21 : -18 - 46 * frame.vK
  const span = vTan > 0.8 ? Math.max(1300, cam.alt + 600) : 1380
  const repeats = Math.ceil(span / SIDE)
  const maxSide = Math.max(vCx - colLo, colHi - vCx) / vS
  for (const bank of layer.clouds) {
    if (!bank.on) continue
    const cx = wrap(bank.cx + air.x - cam.x)
    const cy = wrap(bank.cy + air.y - cam.y)
    const r = bank.span
    for (let x = -repeats; x <= repeats; x++) {
      const dx = cx + x * SIDE
      if (Math.abs(dx) > span) continue
      for (let y = -repeats; y <= repeats; y++) {
        const dy = cy + y * SIDE
        const distance = Math.sqrt(dx * dx + dy * dy)
        if (distance > span) continue
        const front = -dx * sin - dy * cos
        if (front + r <= clip) continue
        const side = dx * cos - dy * sin
        if (Math.abs(side) > r + (1 + vQ * (front + r)) * maxSide) continue
        const alpha = Math.min(1, (span - distance) / 330) * bank.size
        for (let i = 0; i < bank.count; i++) {
          const part = bank.parts[i]
          const offset = side + part.x * cos - part.y * sin
          const depth = front - part.x * sin - part.y * cos
          const z = part.floor - cam.alt
          const ahead = depth + part.r
          const back = Math.max(clip, -0.995 / vQ, depth - part.r)
          if (ahead < back) continue
          const near = vS / (1 + vQ * back), far = vS / (1 + vQ * ahead)
          const x0 = Math.max(colLo, Math.floor(vCx + Math.min(near * (offset - part.r), far * (offset - part.r))))
          const x1 = Math.min(colHi, Math.ceil(vCx + Math.max(near * (offset + part.r), far * (offset + part.r))))
          if (x0 >= x1) continue
          const y0 = Math.max(rowLo, Math.floor(vCy - Math.max(near * (z + part.h + vTan * back), far * (z + part.h + vTan * ahead))))
          const y1 = Math.min(rowHi, Math.ceil(vCy - Math.min(near * (z + vTan * back), far * (z + vTan * ahead))))
          if (y0 >= y1) continue
          emit(x0, y0, x1, y1, offset, depth, z, part.r, part.h, alpha, bank.storm, i)
        }
      }
    }
  }
}

export function bakeShadows(out, clouds) {
  out.fill(0)
  for (const bank of clouds) {
    if (!bank.on) continue
    for (let i = 0; i < bank.count; i++) {
      const part = bank.parts[i]
      const x = (bank.cx + part.x) * unit
      const y = (bank.cy + part.y) * unit
      const radius = part.r * unit
      for (let v = Math.ceil(y - radius); v <= y + radius; v++) {
        const half = Math.sqrt(radius * radius - (v - y) ** 2)
        for (let u = Math.ceil(x - half); u <= x + half; u++) {
          const at = ((v & 255) * GRID + (u & 255)) * 2
          out[at] = Math.max(out[at], Math.round(bank.size * 255))
          out[at + 1] = Math.max(out[at + 1], Math.min(255, Math.round((part.floor + part.h * 0.4) * 0.5)))
        }
      }
    }
  }
}

export function cloudJobs(device, allocate, capacity) {
  const size = 1600
  const descriptors = new Float32Array(size * stride)
  const tiles = new Uint32Array(3 * Math.ceil(capacity / 16))
  const parts = allocate('像素云轮廓', descriptors.byteLength)
  const jobs = allocate('云团绘制区域', tiles.byteLength)
  let n, k
  function emit(x0, y0, x1, y1, x, y, z, radius, height, alpha, storm, id) {
    if (n >= size || k * 3 >= tiles.length) return
    const p = n * stride
    descriptors[p] = x
    descriptors[p + 1] = y
    descriptors[p + 2] = z
    descriptors[p + 3] = radius
    descriptors[p + 4] = height
    descriptors[p + 5] = alpha
    descriptors[p + 6] = storm
    descriptors[p + 7] = id
    for (let j = y0; j < y1; j += 16) {
      for (let i = x0; i < x1; i += 16) {
        if (k * 3 >= tiles.length) break
        tiles[k * 3] = n
        tiles[k * 3 + 1] = i
        tiles[k * 3 + 2] = j
        k++
      }
    }
    n++
  }
  function prepare(frame, state) {
    n = k = 0
    projectClouds(frame, state.air, state.clouds, emit)
    if (!k) return 0
    device.queue.writeBuffer(parts, 0, descriptors, 0, n * stride)
    device.queue.writeBuffer(jobs, 0, tiles, 0, k * 3)
    return k
  }
  return { jobs, parts, prepare }
}
