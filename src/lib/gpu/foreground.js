const block = 16

export function createForeground(width, height) {
  const pixels = width * height
  const blocks = Math.ceil(pixels / block)
  const data = new Uint32Array(2 * blocks * (block + 1))
  let cursor = blocks

  function collect(source, size, header) {
    const aligned = size - size % block
    for (let i = 0; i < aligned; i += block) {
      const mask = source[i] | source[i + 1] | source[i + 2] | source[i + 3]
        | source[i + 4] | source[i + 5] | source[i + 6] | source[i + 7]
        | source[i + 8] | source[i + 9] | source[i + 10] | source[i + 11]
        | source[i + 12] | source[i + 13] | source[i + 14] | source[i + 15]
      if (!mask) {
        data[header++] = 0
        continue
      }
      data[header++] = pixels + cursor
      for (let j = i; j < i + block; j++) data[cursor++] = source[j]
    }
    if (aligned === size) return
    data[header] = pixels + cursor
    for (let j = aligned; j < size; j++) data[cursor++] = source[j]
  }

  function glass(source, rows) {
    cursor = 2 * blocks
    collect(source, rows * width, blocks)
  }

  function send(queue, buffer, source) {
    collect(source, pixels, 0)
    queue.writeBuffer(buffer, pixels * 4, data, 0, cursor)
    cursor = blocks
  }

  return { glass, send, bytes: pixels * 4 + data.byteLength }
}
