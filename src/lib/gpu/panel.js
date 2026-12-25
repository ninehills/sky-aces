import { padding } from '../cockpit-art.js'

export function createPanel(device, w, h) {
  const aw = w + 2 * padding(h), ah = h + 2 * padding(h)
  const texture = device.createTexture({
    label: '座舱框架、仪表板与舷窗', size: [aw, ah, 5], format: 'rgba8unorm',
    usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST,
  })
  let cached
  const image = texture.createView({ dimension: '2d-array' })

  function upload(art) {
    if (art === cached) return
    cached = art
    let layer = 0
    for (const part of [art.canopy, art.panel, art.deck, art.rear]) {
      device.queue.writeTexture({ texture, origin: [0, 0, layer++] }, part.pixels, { bytesPerRow: aw * 4 }, [aw, ah])
    }
  }

  function paint(view, fb, art, positions, light, clear) {
    upload(art)
    let cursor = 124
    for (const o of positions) {
      view[cursor++] = art.pad - o.x
      view[cursor++] = art.pad - o.y
      view[cursor++] = o.f
      view[cursor++] = 0
    }
    if (light) {
      view.set([light.x, light.slope, light.half, light.k / 256], 140)
      const c = light.col
      view.set([(c & 255) / 255, ((c >> 8) & 255) / 255, ((c >> 16) & 255) / 255, Number(!!light.discharge)], 144)
    } else view[143] = 0
    const span = clear ? Math.ceil(96 * art.s) + art.pad : w
    const start = Math.max(0, art.cx - span)
    const stop = Math.min(w, art.cx + span)
    const end = clear ? Math.min(h, Math.ceil(173 * art.s) + art.pad) : h
    view.set([start, stop, end, art.panelTop], 56)
    device.queue.writeTexture({ texture, origin: [start, 0, 4] }, fb,
      { offset: start * 4, bytesPerRow: w * 4 }, [stop - start, end])
    fb.fill(0)
  }
  return { texture, image, paint }
}
