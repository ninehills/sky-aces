import { createPlumes } from './plumes.js'

export function createTrails() {
  const smoke = createPlumes()
  let left = new Int32Array(0)
  let right = new Int32Array(0)
  let depth = new Float32Array(0)
  let data = new Uint32Array(0)
  let words
  let stride
  let width
  let offset
  let lo
  let hi
  let active
  let base

  function reset(frame) {
    smoke.reset(frame)
    const { W, H, colLo, colHi, rowLo, rowHi } = frame
    if (H > left.length) {
      left = new Int32Array(H)
      right = new Int32Array(H)
    }
    if (W * H > depth.length) depth = new Float32Array(W * H)
    stride = W
    width = colHi - colLo
    offset = colLo
    lo = rowLo
    hi = rowHi
    base = 0
    clear()
  }

  function clear() {
    left.fill(offset + width, lo, hi)
    right.fill(offset, lo, hi)
    active = false
  }

  function pixel(x, y, distance) {
    if (x < offset || x >= offset + width || y < lo || y >= hi) return
    active = true
    if (x < left[y]) left[y] = x
    if (x >= right[y]) right[y] = x + 1
    depth[y * stride + x] = distance
  }

  function span(x0, x1, y, distance) {
    const start = Math.max(offset, x0)
    const end = Math.min(offset + width, x1)
    if (start >= end || y < lo || y >= hi) return
    active = true
    if (start < left[y]) left[y] = start
    if (end > right[y]) right[y] = end
    depth.fill(distance, y * stride + start, y * stride + end)
  }

  function upload(queue, buffer, fb) {
    if (!active) return 0
    const header = (hi - lo) * 3
    let total = header
    for (let y = lo; y < hi; y++) total += Math.max(0, right[y] - left[y]) * 2
    if ((base + total) * 4 > buffer.size) throw new RangeError('烟雾绘制区域超出设备容量')
    if (total > data.length) {
      data = new Uint32Array(Math.max(16384, 2 ** Math.ceil(Math.log2(total))))
      words = new Float32Array(data.buffer)
    }
    let start = header
    for (let y = lo; y < hi; y++) {
      const row = (y - lo) * 3
      const min = left[y], max = right[y]
      data[row] = min
      data[row + 1] = max
      data[row + 2] = base + start
      if (max <= min) continue
      let at = y * stride + min
      for (let x = min; x < max; x++, at++) {
        data[start++] = fb[at]
        words[start++] = depth[at]
        depth[at] = 0
        fb[at] = 0
      }
    }
    const address = base + 1
    queue.writeBuffer(buffer, base * 4, data, 0, start)
    base += start
    clear()
    return address
  }

  function plumes(queue, buffer, view) {
    base = smoke.upload(queue, buffer, view)
  }
  return { reset, pixel, span, upload, plumes, smoke: smoke.add }
}
