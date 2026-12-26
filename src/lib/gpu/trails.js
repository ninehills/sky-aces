import { createPlumes } from './plumes.js'

export function createTrails() {
  const smoke = createPlumes()
  const fire = createPlumes()
  let data = new Uint32Array(0)
  let words
  let depth = new Float32Array(0)
  let mask = new Uint32Array(0)
  let active = new Uint32Array(0)
  let stride, cols, left, right, top, bottom, rows
  let base, count

  function reset(frame) {
    smoke.reset(frame)
    fire.reset(frame)
    stride = frame.W
    left = frame.colLo
    right = frame.colHi
    top = frame.rowLo
    bottom = frame.rowHi
    cols = (right - left + 31) >> 5
    rows = bottom - top
    if (active.length < rows * cols) {
      active = new Uint32Array(rows * cols * 2)
      mask = new Uint32Array(active.length)
    } else if (count) mask.fill(0)
    if (depth.length < frame.H * stride) depth = new Float32Array(frame.H * stride)
    base = count = 0
  }

  function pixel(x, y, distance) {
    if (x < left || x >= right || y < top || y >= bottom) return
    const u = x - left
    const slot = (y - top) * cols + (u >> 5)
    if (!mask[slot]) active[count++] = slot
    mask[slot] |= 1 << (u & 31)
    depth[y * stride + x] = distance
  }

  function span(x0, x1, y, distance) {
    const start = Math.max(x0, left)
    const end = Math.min(x1, right)
    if (start >= end || y < top || y >= bottom) return
    depth.fill(distance, y * stride + start, y * stride + end)
    for (let x = start - left; x < end - left;) {
      const slot = (y - top) * cols + (x >> 5)
      const size = Math.min(32 - (x & 31), end - left - x)
      if (!mask[slot]) active[count++] = slot
      mask[slot] |= (0xffffffff >>> (32 - size)) << (x & 31)
      x += size
    }
  }

  function upload(queue, buffer, fb) {
    if (!count) return 0
    const capacity = rows + Math.min(rows, count) * cols + count * 65
    if (capacity > data.length) {
      data = new Uint32Array(Math.max(16384, 2 ** Math.ceil(Math.log2(capacity))))
      words = new Float32Array(data.buffer)
    }
    data.fill(0, 0, rows)
    let used = rows
    for (let i = 0; i < count; i++) {
      const slot = active[i]
      const row = Math.floor(slot / cols)
      const col = slot % cols
      if (!data[row]) {
        data[row] = used
        data.fill(0, used, used + cols)
        used += cols
      }
      data[data[row] + col] = used
      let bits = mask[slot]
      data[used++] = bits
      mask[slot] = 0
      const first = (row + top) * stride + left + col * 32
      while (bits) {
        const at = first + 31 - Math.clz32(bits & -bits)
        data[used++] = fb[at]
        words[used++] = depth[at]
        fb[at] = 0
        bits &= bits - 1
      }
    }
    if ((base + used) * 4 > buffer.size) throw new RangeError('烟雾绘制区域超出设备容量')
    const address = base + 1
    queue.writeBuffer(buffer, base * 4, data, 0, used)
    base += used
    count = 0
    return address
  }

  function burst(cx, cy, radius, color, distance, alpha, ragged) {
    return fire.add(cx, cy, distance, radius, (ragged ? alpha : -alpha) / 256, color & 0xffffff)
  }

  function plumes(queue, buffer, view) {
    base = smoke.upload(queue, buffer, view, 0, 52)
    base = fire.upload(queue, buffer, view, base, 53)
    view[54] = 0
  }

  function explosions(queue, buffer, view) {
    base = fire.upload(queue, buffer, view, base, 54)
  }

  return { reset, pixel, span, burst, upload, plumes, explosions, smoke: smoke.add }
}
