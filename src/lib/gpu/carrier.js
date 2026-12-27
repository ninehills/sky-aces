import { paint } from '../carrier/mesh.js'
import { coating } from '../carrier/cinema.js'
import { shieldBands } from '../carrier/layout.js'

const STRIDE = 16

export function carrierPipeline(device, module) {
  return device.createRenderPipelineAsync({
    label: '航母与无人机', layout: 'auto',
    vertex: {
      module, entryPoint: 'hullVertex',
      buffers: [
        { arrayStride: 16, attributes: [
          { shaderLocation: 0, format: 'float32x3', offset: 0 },
          { shaderLocation: 1, format: 'unorm8x4', offset: 12 },
        ] },
        { arrayStride: STRIDE * 4, stepMode: 'instance', attributes: [0, 1, 2, 3].map(i => ({
          shaderLocation: i + 2, format: 'float32x4', offset: i * 16,
        })) },
      ],
    },
    fragment: { module, entryPoint: 'hullSurface', targets: [{ format: 'rg32uint' }] },
    depthStencil: { format: 'depth24plus', depthWriteEnabled: true, depthCompare: 'less' },
  })
}

export function hullSurface(device, width, height) {
  const size = [width, height]
  const image = device.createTexture({
    label: '母舰外壳与视距', size, format: 'rg32uint',
    usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.TEXTURE_BINDING,
  })
  const texture = image.createView()
  const depth = width > 1 && device.createTexture({
    label: '母舰深度', size, format: 'depth24plus', usage: GPUTextureUsage.RENDER_ATTACHMENT,
  })
  const pass = width > 1 && {
    colorAttachments: [{ view: texture, loadOp: 'clear', storeOp: 'store', clearValue: [0, 0, 0, 0] }],
    depthStencilAttachment: { view: depth.createView(), depthClearValue: 1, depthLoadOp: 'clear', depthStoreOp: 'discard' },
  }
  return { texture, pass, destroy() { image.destroy(); if (depth) depth.destroy() } }
}

function uploadMesh(device, mesh) {
  const count = mesh.indices.length
  const buffer = device.createBuffer({
    label: '母舰部件', size: count * 16, mappedAtCreation: true, usage: GPUBufferUsage.VERTEX,
  })
  const data = new Float32Array(buffer.getMappedRange())
  const packed = new Uint32Array(data.buffer)
  for (let i = 0; i < count; i++) {
    const src = mesh.indices[i] * 3, k = mesh.colors[Math.floor(i / 3)]
    data[i * 4] = mesh.vertices[src]
    data[i * 4 + 1] = mesh.vertices[src + 1]
    data[i * 4 + 2] = mesh.vertices[src + 2]
    packed[i * 4 + 3] = paint[k] | (k >= 16 ? 0xff000000 : 0)
  }
  buffer.unmap()
  return { buffer, count, instances: 0, transforms: new Float32Array(STRIDE * 8) }
}

export function createCarrierBatch(driver, uniform, view) {
  const { device, pipelines } = driver
  const pipeline = pipelines.carrier
  const group = device.createBindGroup({
    layout: pipeline.getBindGroupLayout(0), entries: [{ binding: 0, resource: { buffer: uniform } }],
  })
  const meshes = new Map()
  let cam, instances, staging, playerDepth
  let count = 0

  function reset() {
    view[191] = 0
    if (!count) return
    count = 0
    for (const part of meshes.values()) part.instances = 0
  }

  function begin(frame) {
    cam = frame.cam
    playerDepth = frame.playerDepth ?? -1e9
  }

  function model(mesh, j, ax, scale, dim, shielded) {
    let part = meshes.get(mesh)
    if (!part) {
      part = uploadMesh(device, mesh)
      meshes.set(mesh, part)
    }
    const i = part.instances++ * STRIDE
    if (i === part.transforms.length) {
      const next = new Float32Array(i * 2)
      next.set(part.transforms)
      part.transforms = next
    }
    const t = part.transforms
    t[i] = j.x - cam.x
    t[i + 1] = j.y - cam.y
    t[i + 2] = j.z - cam.alt
    t[i + 3] = scale
    t[i + 4] = ax.rx
    t[i + 5] = ax.ry
    t[i + 6] = ax.rz
    t[i + 7] = Number(dim)
    t[i + 8] = ax.fx
    t[i + 9] = ax.fy
    t[i + 10] = ax.fz
    t[i + 11] = mesh.laser ? -ax.fadeDiameter : Number(shielded)
    t[i + 12] = ax.ux
    t[i + 13] = ax.uy
    t[i + 14] = ax.uz
    count++
  }

  function flush(carrier, clock) {
    if (!count) return
    const { j } = carrier.body
    const mask = coating(carrier)
    view.set([j.x - cam.x, j.y - cam.y, j.z - cam.alt, mask + 1,
      Math.cos(j.yaw), Math.sin(j.yaw), clock * 73 % 380, carrier.clock - carrier.ripple,
      carrier.rippleX, shieldBands.inner, shieldBands.outer, playerDepth], 188)
  }

  function draw(encoder, surface) {
    if (!count) return
    if (!instances || staging.length < STRIDE * count) {
      instances?.destroy()
      staging = new Float32Array(STRIDE * Math.max(64, count * 2))
      instances = device.createBuffer({
        label: '母舰部件姿态', size: staging.byteLength, usage: GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST,
      })
    }
    const pass = encoder.beginRenderPass(surface.pass)
    pass.setPipeline(pipeline)
    pass.setBindGroup(0, group)
    pass.setViewport(0, 0, view[2], view[3], 0, 1)
    pass.setVertexBuffer(1, instances)
    let start = 0
    for (const part of meshes.values()) {
      if (!part.instances) continue
      staging.set(part.transforms.subarray(0, part.instances * STRIDE), start * STRIDE)
      pass.setVertexBuffer(0, part.buffer)
      pass.draw(part.count, part.instances, 0, start)
      start += part.instances
    }
    pass.end()
    device.queue.writeBuffer(instances, 0, staging, 0, start * STRIDE)
  }

  function dispose() {
    for (const part of meshes.values()) part.buffer.destroy()
    instances?.destroy()
    meshes.clear()
  }

  return { begin, model, flush, reset, draw, dispose, get active() { return count > 0 } }
}
