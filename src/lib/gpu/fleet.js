import { JET_H, JET_PIVOT_Y, JET_ENGINE_R, JET_ENGINE_Y } from '../jet-model.js'

const MESH_WORDS = 64
const PAINT_WORDS = 4 + 3 * 96
const MAX_UNITS = 64
const GROUP_SIZE = 64
const ALL = 0x80000000

function array(device, label, Type, length) {
  const data = new Type(length)
  const buffer = device.createBuffer({
    label, size: data.byteLength, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST,
  })
  return { data, buffer, send(start, end) {
    if (end > start) device.queue.writeBuffer(buffer, start * 4, data, start, end - start)
  } }
}

export function createFleet(device) {
  const atlas = array(device, '机体体素', Float32Array, 32768 * 4)
  const meshes = array(device, '机身与部件变换', Float32Array, MESH_WORDS * MAX_UNITS * 10)
  const jobs = array(device, '体素绘制批次', Uint32Array, MAX_UNITS * 96 * 2)
  const colors = array(device, '各机涂装', Uint32Array, PAINT_WORDS * MAX_UNITS)
  const samples = array(device, '机体采样位置', Float32Array, MAX_UNITS * 512 * 2)
  const floats = new Float32Array(colors.data.buffer)
  const keys = new Uint32Array(meshes.data.buffer)
  const models = new Map()
  let written = 0
  let size = 0
  let n = 0
  let groups = 0
  let units = 0
  let offsets = 0

  function reset() {
    n = groups = units = offsets = 0
  }

  function store(x, y, z, ink) {
    const base = size++ * 4
    atlas.data[base] = x
    atlas.data[base + 1] = y
    atlas.data[base + 2] = z
    atlas.data[base + 3] = ink
  }

  function mesh(model, layers, divisions) {
    let record = models.get(model)
    if (!record) {
      const start = size
      if (layers) {
        const { sliceA, sliceB, sliceC } = model
        for (let y = 0; y < JET_H; y++) {
          for (let v = 0; v < sliceC[y].length; v++) {
            store(sliceA[y][v], sliceB[y][v], y, sliceC[y][v] + v * 128 + model.scars[y][v] * 524288)
          }
        }
      } else {
        for (let v = 0; v < model.n; v++) {
          store(model.x[v], model.y[v], model.z[v], model.c[v] + model.d[v] * 128 + (model.scars?.[v] ?? 0) * 524288)
        }
      }
      record = { start, count: size - start }
      models.set(model, record)
    }
    const i = n++ * MESH_WORDS
    keys[i + 20] = record.start
    keys[i + 21] = record.count
    keys[i + 22] = units
    keys[i + 23] = divisions
    for (let v = 0; v < record.count; v += GROUP_SIZE) job(v)
    return i
  }

  function job(index) {
    jobs.data[groups * 2] = n - 1
    jobs.data[groups * 2 + 1] = index
    groups++
  }

  function paint(distance, opacity, outline, layers, palettes) {
    const base = ++units * PAINT_WORDS
    floats[base] = distance
    floats[base + 1] = opacity
    colors.data[base + 2] = outline
    colors.data[base + 3] = Number(layers)
    for (let i = 0; i < palettes.length; i++) colors.data.set(palettes[i], base + 4 + i * 96)
    return base + 4
  }

  const painter = {
    begin() {},
    add(model, pose, x, y, z, light, floor, grade) {
      const big = Math.max(Math.hypot(pose[0], pose[1]), Math.hypot(pose[3], pose[4]), Math.hypot(pose[6], pose[7]))
      const i = mesh(model, false, Math.min(5, Math.max(1, Math.ceil(big * 1.7))))
      const data = meshes.data
      data[i] = x
      data[i + 1] = y
      data[i + 2] = z
      data[i + 3] = model.scars ? grade : 0
      for (let a = 0; a < 9; a++) data[i + 4 + a + Math.floor(a / 3)] = pose[a]
      data.set(light, i + 16)
    },
  }

  function airframe(distance, opacity, outline, palettes) {
    paint(distance, opacity, outline, false, palettes)
    return painter
  }

  function jet(model, options) {
    const { center, across, forward, up, palL, palR, outline, fade, order, drop, spread, m0, sc,
      nOff, offX, offY, flameLen, flameWide, flamePal, bend, arch, boost, behind, puy } = options
    const palette = paint(center[1], fade, outline, true, [palL, palR])
    colors.data.set(flamePal, palette + 256)
    const i = mesh(model, true, 0)
    const data = meshes.data
    data.set(center, i)
    data[i + 3] = options.grade
    data.set(across, i + 4)
    data.set(forward, i + 8)
    data.set(up, i + 12)
    data[i + 15] = Number(options.lidUp)
    data[i + 19] = sc
    data.set([offsets * 0.5, nOff, 1 / m0, spread], i + 24)
    data.set([flameLen, flameWide, bend, arch, boost, JET_PIVOT_Y, puy, Number(behind)], i + 28)
    for (let o = 0; o < nOff; o++) {
      samples.data[offsets++] = offX[o]
      samples.data[offsets++] = offY[o]
    }
    for (let layer = 0; layer < order.length; layer++) {
      const y = order[layer]
      const fall = drop(y)
      data[i + 36 + y * 2] = Number.isNaN(fall) ? -1e6 : fall
      data[i + 37 + y * 2] = layer
      if (flameLen < 0.5 || Math.abs(y + 0.5 - JET_ENGINE_Y) >= JET_ENGINE_R * 1.25) continue
      for (let t = 0; t < flameLen; t += GROUP_SIZE * 0.5) job(ALL + y + t * 32)
    }
  }

  function flush() {
    if (units >= MAX_UNITS || groups * 2 > jobs.data.length || size * 4 > atlas.data.length) {
      throw new RangeError('机体数量超出绘制容量')
    }
    atlas.send(written * 4, size * 4)
    written = size
    meshes.send(0, n * MESH_WORDS)
    jobs.send(0, groups * 2)
    colors.send(PAINT_WORDS, (units + 1) * PAINT_WORDS)
    samples.send(0, offsets)
    return groups
  }

  const buffers = [atlas, meshes, jobs, samples, colors].map(a => a.buffer)
  return {
    reset, airframe, jet, flush,
    geometry: buffers.slice(0, 4), colors: colors.buffer,
    dispose: () => buffers.forEach(buffer => buffer.destroy()),
  }
}
