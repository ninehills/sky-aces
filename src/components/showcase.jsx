import { useEffect, useRef } from 'react'
import { createScene } from '../lib/eject/scene.js'

function previewSettings(values, width, height) {
  const type = values.playerType === 'random' ? 'fighter' : values.playerType
  const size = Math.min(0.4, Math.max(0.21, 0.47 * height / width))
  return {
    ...values, showcase: true, intro: false, view: 'chase', weapons: false,
    enemies: 0, interceptors: 0, bombers: 0, playerType: type, wingmen: 0,
    timeOfDay: values.timeOfDay === 'auto' ? 'sunset' : values.timeOfDay,
    altitude: 124, speed: 63, spread: 1, stunts: false, crash: false,
    chaseAngle: 7, chaseSize: size * (type === 'bomber' ? 0.72 : 1),
    flameStyle: 'pixel', jetScale: 0.75, followPointer: false,
  }
}

export function Showcase({ settings, map }) {
  const ref = useRef(null)
  const update = useRef(null)
  const latest = useRef({ settings, map })
  latest.current = { settings, map }
  useEffect(() => {
    const canvas = ref.current
    const view = canvas.parentElement
    const reduced = matchMedia('(prefers-reduced-motion: reduce)')
    const ctx = canvas.getContext('2d', { alpha: false })
    const scene = createScene(previewSettings(settings, view.clientWidth, view.clientHeight), undefined, undefined, map)
    let image
    let elapsed = 0
    let last = 0
    let raf = 0
    function paint() {
      const data = scene.render()
      if (!image) image = new ImageData(data, scene.width, scene.height)
      ctx.putImageData(image, 0, 0)
    }
    function layout() {
      const w = view.clientWidth
      const h = view.clientHeight
      if (!w || !h) return
      const px = Math.max(2, Math.ceil(Math.sqrt(w * h / 180000)))
      const width = Math.ceil(w / px)
      const height = Math.ceil(h / px)
      if (canvas.width !== width || canvas.height !== height || !image) {
        canvas.width = width
        canvas.height = height
        scene.resize(width, height)
        image = null
      }
      scene.setParams(previewSettings(latest.current.settings, w, h), latest.current.map)
      paint()
    }
    const frame = now => {
      raf = requestAnimationFrame(frame)
      const delta = now - last
      if (delta < 1000 / 30 - 1 || document.hidden || reduced.matches || !image) return
      last = now
      const dt = Math.min(delta, 55) * 0.00049
      elapsed += dt
      scene.setKeys(0.025 * Math.sin(elapsed * 0.45), 0, false)
      scene.step(dt)
      scene.takeSounds()
      paint()
    }
    update.current = layout
    const observer = new ResizeObserver(layout)
    observer.observe(view)
    layout()
    raf = requestAnimationFrame(frame)
    return () => {
      cancelAnimationFrame(raf)
      observer.disconnect()
      update.current = null
    }
  }, [])
  useEffect(() => update.current?.(), [settings, map])
  return <canvas ref={ref} className="showcase" aria-hidden="true" />
}
