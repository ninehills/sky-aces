import { glowSlots } from '../post.js'
import { cloudJobs } from '../weather/projection.js'
import { cloudPalette } from '../weather/palette.js'
import { smokeWords, burstWords } from './plumes.js'
import { createTrails } from './trails.js'
import { createForeground } from './foreground.js'
import { createPanel } from './panel.js'
import { createFleet } from './fleet.js'
import { createCarrierBatch, hullSurface } from './carrier.js'
import { createMaps, createProjection } from './maps.js'

const storage = () => GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST

function group(device, pipeline, entries) {
  return device.createBindGroup({
    layout: pipeline.getBindGroupLayout(0),
    entries: entries.flatMap((entry, binding) => {
      if (!entry) return []
      return [{ binding, resource: entry instanceof GPUBuffer ? { buffer: entry } : entry }]
    }),
  })
}

function targets(driver, size, fixed) {
  const { device, pipelines } = driver
  const { w, h, capacity, width, height } = size
  const resources = []
  const memory = (label, bytes) => {
    const buffer = device.createBuffer({ label, size: bytes, usage: storage() })
    resources.push(buffer)
    return buffer
  }
  const surface = (label, usage) => {
    const texture = device.createTexture({ label, size: [w, h], format: 'rgba8unorm', usage })
    resources.push(texture)
    return texture
  }
  const hits = memory('地形深度', capacity * 4)
  const ink = memory('飞机深度与材质', capacity * 4)
  const blocks = Math.ceil(width / 32)
  const trailWords = 2 * height * (1 + blocks * 66)
  const cloudWords = 3 * blocks * Math.ceil(height / 32) + smokeWords + 2 * burstWords
  const rear = memory('航迹与烟尘', Math.min(device.limits.maxStorageBufferBindingSize, 4 * (trailWords + cloudWords)))
  const image = memory('前景、合成画面与座舱玻璃', w * h * 8)
  const foreground = createForeground(device, image, w, h)
  resources.push(foreground)
  const half = ((w + 1) >> 1) * ((h + 1) >> 1)
  const glow = memory('高光', half * 16)
  const temp = memory('模糊缓存', half * 16)
  const panel = createPanel(device, w, h)
  resources.push(panel.texture)
  const result = surface('最终色彩', GPUTextureUsage.STORAGE_BINDING | GPUTextureUsage.TEXTURE_BINDING)
  const bank = memory('云层遮挡与雨幕', capacity * 8)
  const clouds = cloudJobs(device, memory, capacity)
  let hull = hullSurface(device, 1, 1)
  const raw = [fixed.view, fixed.depths, ...fixed.maps.views.slice(0, 3), hits]
  const passes = []
  function compute(key, bindings, x, y) {
    const pipeline = pipelines[key]
    const pass = { key, pipeline, group: group(device, pipeline, bindings), x, y }
    passes.push(pass)
    return pass
  }
  const hx = Math.ceil(w / 16), hy = Math.ceil(h / 16)
  compute('landscape', [raw[0], raw[1], raw[2], raw[3], null, hits], 0, 0)
  compute('aircraft', [fixed.view, ...fixed.fleet.geometry, ink], 0, 1)
  compute('pixelClouds', [fixed.view, clouds.parts, clouds.jobs, bank, fixed.maps.views[6]], 0, 1)
  const compositeInputs = texture => [...raw, fixed.palette, ...fixed.maps.views.slice(3, 6), null, image, ink,
    fixed.fleet.colors, rear, bank, panel.image, texture]
  const composite = compute('composite', compositeInputs(hull.texture), Math.ceil(w / 8), Math.ceil(h / 8))
  function carrierSurface() {
    if (hull.pass) return hull
    hull.destroy()
    hull = hullSurface(device, width, height)
    composite.group = group(device, composite.pipeline, compositeInputs(hull.texture))
    return hull
  }
  compute('highlights', [fixed.view, image, fixed.hot, glow], hx, hy)
  compute('horizontal', [fixed.view, null, null, glow, temp], Math.ceil(w / 32), Math.ceil(h / 8))
  compute('vertical', [fixed.view, null, null, glow, temp], Math.ceil(w / 32), Math.ceil(h / 8))
  compute('finish', [fixed.view, image, null, glow, null, result.createView()], Math.ceil(w / 8), Math.ceil(h / 8))
  const output = group(device, pipelines.present, [result.createView(), device.createSampler()])
  function dispose() {
    hull.destroy()
    for (const item of resources) item.destroy()
  }
  return { ...size, carrierSurface, bank, clouds, hits, ink, rear, panel, image, foreground, passes, output, dispose }
}

export function createRenderer(driver, canvas) {
  const { device, format, pipelines } = driver
  const { queue } = device
  const ctx = canvas.getContext('webgpu')
  if (!ctx) return null
  ctx.configure({ device, format, alphaMode: 'premultiplied' })
  const data = createProjection()
  const colors = new Uint32Array(336)
  const upload = (label, size) => device.createBuffer({ label, size, usage: storage() })
  const fixed = {
    maps: createMaps(device),
    fleet: createFleet(device),
    trails: createTrails(),
    view: device.createBuffer({
      label: '投影参数', size: data.view.byteLength, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
    }),
    depths: upload('地形采样', data.depths.byteLength),
    palette: upload('环境色板', colors.byteLength),
    hot: upload('发光材质', glowSlots * 4),
  }
  const carrier = createCarrierBatch(driver, fixed.view, data.view)
  let target
  let lastShade
  let lastLight
  let frames = 0
  let count = 0

  function begin(frame, state) {
    const { frameW: w, frameH: h, colLo, colHi, rowLo, rowHi } = frame
    const area = (colHi - colLo) * (rowHi - rowLo)
    if (!target || target.w !== w || target.h !== h || target.width < frame.W || target.height < frame.H) {
      const width = frame.W, height = frame.H
      const capacity = Math.min(Math.floor(device.limits.maxStorageBufferBindingSize / 8), width * height)
      target?.dispose()
      target = targets(driver, { w, h, width, height, capacity }, fixed)
    }
    if (area > target.capacity) throw new RangeError('画面超出设备缓冲区容量')
    fixed.fleet.reset()
    carrier.reset()
    fixed.trails.reset(frame)
    fixed.maps.sync(state.world, state.clouds)
    const tiles = target.clouds.prepare(frame, state)
    target.passes[2].x = Math.min(65535, tiles)
    target.passes[2].y = Math.ceil(tiles / 65535)
    if (state.sunlight !== lastLight || Math.abs(lastShade - state.air.shade) > 0.01) {
      state.terrain.writeColors(colors)
      lastShade = state.air.shade
      cloudPalette(colors, state.sunlight, lastShade)
      queue.writeBuffer(fixed.palette, 0, colors)
      queue.writeBuffer(fixed.hot, 0, state.post.hot)
      lastLight = state.sunlight
    }
    count = data.prepare(frame, state)
    data.view[58] = 0
    data.view[119] = tiles
    target.passes[0].x = state.air.whiteout === 1 ? 0 : Math.ceil((colHi - colLo) / 32)
    target.passes[0].y = Math.ceil((count - 1) / 4)
  }

  function backdrop(frame) {
    fixed.trails.plumes(queue, target.rear, data.view)
    data.view[50] = fixed.trails.upload(queue, target.rear, frame.fb)
    data.view[51] = 0
  }

  function weapons(frame) {
    fixed.trails.explosions(queue, target.rear, data.view)
    data.view[51] = fixed.trails.upload(queue, target.rear, frame.fb)
  }

  function panel(fb, art, positions, light, clear) {
    target.panel.paint(data.view, fb, art, positions, light, clear, target.foreground)
  }

  function scope(x, y, width, height, range) {
    data.view.set([x, y, width, height, range], 172)
  }

  function pane(...geometry) {
    data.view.set(geometry, 180)
  }

  function barrier(parameters) {
    data.view.set(parameters, 156)
  }

  function visor(fade, pulse) {
    data.view[168] = fade
    data.view[169] = pulse
  }

  function present(fb, look) {
    const { passes, output, hits, ink } = target
    passes[1].x = fixed.fleet.flush()
    const { view, depths } = data
    view.set([look.bloom, look.vivid, look.vignette, look.grain, look.flash, ++frames % 65536], 44)
    queue.writeBuffer(fixed.view, 0, view)
    queue.writeBuffer(fixed.depths, 0, depths, 0, count * 4)
    const encoder = device.createCommandEncoder()
    if (carrier.active) carrier.draw(encoder, target.carrierSurface())
    target.foreground.send(encoder, fb)
    encoder.clearBuffer(hits, 0, view[2] * view[3] * 4)
    encoder.clearBuffer(target.bank, 0, view[2] * view[3] * (view[154] > 0 ? 8 : 4))
    encoder.clearBuffer(ink, 0, view[2] * view[3] * 4)
    const pass = encoder.beginComputePass()
    for (let i = 0; i < passes.length; i++) {
      const entry = passes[i]
      if (entry.x === 0 || entry.y === 0) continue
      if (look.bloom <= 0.01 && (entry.key === 'highlights' || entry.key === 'horizontal' || entry.key === 'vertical')) continue
      pass.setPipeline(entry.pipeline)
      pass.setBindGroup(0, entry.group)
      pass.dispatchWorkgroups(entry.x, entry.y)
    }
    pass.end()
    const render = encoder.beginRenderPass({
      colorAttachments: [{
        view: ctx.getCurrentTexture().createView(), loadOp: 'clear', storeOp: 'store', clearValue: [0, 0, 0, 1],
      }],
    })
    render.setPipeline(pipelines.present)
    render.setBindGroup(0, output)
    render.draw(3)
    render.end()
    queue.submit([encoder.finish()])
    target.foreground.recycle()
  }

  function dispose() {
    ctx.unconfigure()
    target?.dispose()
    fixed.maps.dispose()
    fixed.fleet.dispose()
    carrier.dispose()
    for (const resource of [fixed.view, fixed.palette, fixed.hot, fixed.depths]) resource.destroy()
  }
  return { begin, carrier, backdrop, weapons, panel, scope, pane, barrier, visor, present, dispose, fleet: fixed.fleet, trails: fixed.trails, get healthy() { return driver.healthy } }
}
