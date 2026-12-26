import { SMOKE_N, SMOKE_RADIUS } from '../eject/flight-effects.js'

const tileShift = 5
const nodes = (Math.ceil(2 * SMOKE_RADIUS / (1 << tileShift)) + 1) ** 2
export const smokeWords = (6 + 2 * nodes) * SMOKE_N

export const burstWords = 131072

export function createPlumes() {
  let records = new Uint32Array(0)
  let data, cols, rows, left, top, used, header

  function reset(frame) {
    left = frame.colLo
    top = frame.rowLo
    cols = (frame.colHi - left + 31) >> tileShift
    rows = (frame.rowHi - top + 31) >> tileShift
    used = header = cols * rows
    if (records.length < header) {
      records = new Uint32Array(header * 2 + 4096)
      data = new Float32Array(records.buffer)
    } else records.fill(0, 0, header)
  }

  function add(x, y, distance, radius, alpha, shade) {
    if (Math.abs(alpha) < 1 / 256) return true
    const x0 = Math.max(0, Math.floor(x - radius - left) >> tileShift)
    const x1 = Math.min(cols - 1, Math.floor(x + radius - left) >> tileShift)
    const y0 = Math.max(0, Math.floor(y - radius - top) >> tileShift)
    const y1 = Math.min(rows - 1, Math.floor(y + radius - top) >> tileShift)
    if (x1 < x0 || y1 < y0) return true
    const end = used + 6 + (x1 - x0 + 1) * (y1 - y0 + 1) * 2
    if (end > header + burstWords) return false
    if (end > records.length) {
      const bigger = new Uint32Array(Math.max(end, records.length * 2))
      bigger.set(records)
      records = bigger
      data = new Float32Array(records.buffer)
    }
    const start = used
    data[used++] = x
    data[used++] = y
    data[used++] = distance
    data[used++] = 1 / (radius * radius)
    data[used++] = alpha
    data[used++] = shade
    for (let row = y0; row <= y1; row++) {
      for (let t = row * cols + x0; t <= row * cols + x1; t++) {
        records[used] = records[t]
        records[used + 1] = start
        records[t] = used
        used += 2
      }
    }
    return true
  }

  function upload(queue, buffer, view, base, index) {
    view[index] = 0
    if (used === header) return base
    if (index === 52) view[index] = cols
    else view[index] = base + 1
    queue.writeBuffer(buffer, base * 4, records, 0, used)
    const usedWords = used
    used = header
    records.fill(0, 0, header)
    return base + usedWords
  }

  return { reset, add, upload }
}
