import { SMOKE_N, SMOKE_RADIUS } from '../eject/flight-effects.js'

const tileShift = 5
const nodes = (Math.ceil(2 * SMOKE_RADIUS / (1 << tileShift)) + 1) ** 2
export const smokeWords = (6 + 2 * nodes) * SMOKE_N

export function createPlumes() {
  let records = new Uint32Array(0)
  let data, cols, rows, left, top, used, header

  function reset(frame) {
    left = frame.colLo
    top = frame.rowLo
    cols = (frame.colHi - left + 31) >> tileShift
    rows = (frame.rowHi - top + 31) >> tileShift
    used = header = cols * rows
    if (records.length < header + smokeWords) {
      records = new Uint32Array(header * 2 + smokeWords)
      data = new Float32Array(records.buffer)
    } else records.fill(0, 0, header)
  }

  function add(x, y, distance, radius, alpha, shade) {
    if (alpha < 1 / 256) return
    const x0 = Math.max(0, Math.floor(x - radius - left) >> tileShift)
    const x1 = Math.min(cols - 1, Math.floor(x + radius - left) >> tileShift)
    const y0 = Math.max(0, Math.floor(y - radius - top) >> tileShift)
    const y1 = Math.min(rows - 1, Math.floor(y + radius - top) >> tileShift)
    if (x1 < x0 || y1 < y0) return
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
  }

  function upload(queue, buffer, view) {
    view[52] = used > header ? cols : 0
    if (used === header) return 0
    queue.writeBuffer(buffer, 0, records, 0, used)
    return used
  }
  return { reset, add, upload }
}
