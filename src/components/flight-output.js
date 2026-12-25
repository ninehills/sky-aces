import { createFlameLayer } from '../lib/flame-layer.js'
import { prepareGraphics } from '../lib/gpu/device.js'
import { createRenderer } from '../lib/gpu/renderer.js'

export function createFlightOutput({ wrap, canvas, screen, fire, stats, scene, invalidate, disableFire }) {
  const context = canvas.getContext('2d', { alpha: false })
  let gpu
  let layer
  let broken = false
  let retired = false
  let image
  let options
  let pixelSize
  let start = 0
  let count = 0
  let active = false

  function loseFire(event) {
    event.preventDefault()
    layer = null
    disableFire()
  }
  fire?.addEventListener('webglcontextlost', loseFire)

  function fallback(error) {
    broken = true
    gpu?.dispose()
    gpu = null
    if (error) console.warn('已切换为软件渲染', error.message)
    layout()
  }

  function layout() {
    const { width: cw, height: ch } = wrap.getBoundingClientRect()
    if (!cw || !ch || retired || !options) return
    active = !!gpu && options.hardware && !broken
    const dpr = window.devicePixelRatio || 1
    const w = Math.round(cw * dpr), h = Math.round(ch * dpr)
    const auto = active ? Math.ceil(Math.sqrt(w * h / 250000)) : Math.round(Math.sqrt(w * h / 105000))
    const zoom = cw / Math.max(1, wrap.clientWidth)
    const step = pixelSize > 0 ? Math.max(1, Math.round(pixelSize * dpr * zoom)) : Math.max(2, auto)
    const lw = Math.ceil(w / step)
    const lh = Math.ceil(h / step)
    if (canvas.width !== lw || canvas.height !== lh || scene.width !== lw || scene.height !== lh) {
      canvas.width = lw
      canvas.height = lh
      scene.resize(lw, lh)
      image = null
    }
    screen.hidden = !active
    canvas.style.visibility = active ? 'hidden' : 'visible'
    const smooth = !!fire && options.flameStyle === 'realistic'
    if (fire) fire.hidden = !smooth
    for (const target of [fire, screen]) {
      if (!target) continue
      const visible = target === screen ? active : smooth
      const fw = visible ? w : 1, fh = visible ? h : 1
      if (target.width !== fw || target.height !== fh) {
        target.width = fw
        target.height = fh
      }
    }
    wrap.dataset.graphics = active ? 'webgpu' : 'software'
    start = count = 0
    invalidate()
  }

  const observer = new ResizeObserver(layout)
  observer.observe(wrap)
  window.addEventListener('resize', layout)
  prepareGraphics().then(driver => {
    if (retired || !driver?.healthy) return
    try {
      gpu = createRenderer(driver, screen)
      layout()
    } catch (e) {
      fallback(e)
    }
  })

  function render(now, paused) {
    if (active && !gpu.healthy) fallback()
    if (active) {
      try {
        scene.render(gpu)
      } catch (error) {
        fallback(error)
      }
    }
    if (!active) {
      const bytes = scene.render()
      if (!image) image = new ImageData(bytes, scene.width, scene.height)
      context.putImageData(image, 0, 0)
    }
    if (fire && !fire.hidden) {
      const flames = scene.flames
      if (flames.count && !layer) {
        layer = createFlameLayer(fire)
        if (!layer) disableFire()
      }
      layer?.draw(flames.count, flames.data, fire.width / scene.width, now / 1000)
    }
    if (paused || !stats || stats.hidden) {
      start = count = 0
      return
    }
    if (!start) start = now
    if (now - start >= 500) {
      const fps = Math.round(count * 1000 / (now - start))
      const mode = active ? 'GPU ' + screen.width + '×' + screen.height : 'CPU'
      stats.textContent = fps + ' FPS  ·  ' + mode + '  ·  ' + scene.width + '×' + scene.height
      start = now
      count = 0
    }
    count++
  }

  function configure(values, pixels) {
    options = values
    pixelSize = pixels
    layout()
  }

  function dispose() {
    retired = true
    window.removeEventListener('resize', layout)
    observer.disconnect()
    fire?.removeEventListener('webglcontextlost', loseFire)
    layer?.dispose()
    gpu?.dispose()
  }

  return { render, configure, dispose }
}
