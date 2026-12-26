export function createForeground(device, image, width, height) {
  const pixels = width * height
  const bytes = image.size
  const pool = []
  const buffers = []
  let active, pending, data, count
  let closed = false

  function begin() {
    if (active) return
    if (!pool.length && buffers.length < 3 && bytes <= 16 * 1024 * 1024) {
      const buffer = device.createBuffer({
        label: '前景传输', size: bytes, usage: GPUBufferUsage.MAP_WRITE | GPUBufferUsage.COPY_SRC, mappedAtCreation: true,
      })
      buffers.push(buffer)
      pool.push(buffer)
    }
    active = pool.pop()
    count = pixels
    if (active) data = new Uint32Array(active.getMappedRange())
  }

  function glass(source, rows) {
    begin()
    if (active) {
      data.set(source.subarray(0, rows * width), pixels)
      count += rows * width
    } else device.queue.writeBuffer(image, pixels * 4, source, 0, rows * width)
  }

  function send(encoder, source) {
    begin()
    if (!active) {
      device.queue.writeBuffer(image, 0, source, 0, pixels)
      return
    }
    data.set(source.subarray(0, pixels))
    active.unmap()
    encoder.copyBufferToBuffer(active, 0, image, 0, count * 4)
    pending = active
    active = data = null
  }

  function recycle() {
    if (!pending) return
    const buffer = pending
    pending = null
    buffer.mapAsync(GPUMapMode.WRITE).then(() => {
      if (!closed) pool.push(buffer)
    }).catch(() => {})
  }

  function destroy() {
    closed = true
    for (const buffer of buffers) buffer.destroy()
  }

  return { glass, send, recycle, destroy }
}
