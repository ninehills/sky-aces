import { useEffect, useRef } from 'react'
import { createScene } from '../lib/eject/scene.js'
import { createFlightOutput } from './flight-output.js'
import { createFrameClock, simulate } from '../lib/frame-clock.js'

function previewSettings(values, width, height) {
  const type = values.playerType === 'random' ? 'fighter' : values.playerType
  const size = Math.min(0.4, Math.max(0.21, 0.47 * height / width))
  return {
    ...values, showcase: true, intro: false, view: 'chase', weapons: false,
    enemies: 0, interceptors: 0, bombers: 0, playerType: type, wingmen: 0,
    weather: values.weather === 'auto' ? values.initialWeather : values.weather,
    altitude: 124, speed: 63, spread: 1, stunts: false, crash: false,
    chaseAngle: 7, chaseSize: size * (type === 'bomber' ? 0.72 : 1),
    flameStyle: 'pixel', jetScale: 0.75, followPointer: false,
  }
}

export function Showcase({ settings, map }) {
  const ref = useRef(null)
  const screen = useRef(null)
  const update = useRef(null)
  const latest = useRef({ settings, map })
  latest.current = { settings, map }
  useEffect(() => {
    const canvas = ref.current
    const view = canvas.parentElement
    const reduced = matchMedia('(prefers-reduced-motion: reduce)')
    const scene = createScene(previewSettings(settings, view.clientWidth, view.clientHeight), undefined, undefined, map)
    const clock = createFrameClock()
    let dirty = true
    let elapsed = 0
    let raf = 0
    const output = createFlightOutput({
      wrap: view, canvas, screen: screen.current, fire: null, stats: null, scene, disableFire: null,
      invalidate() {
        dirty = true
        scene.setParams(previewSettings(latest.current.settings, view.clientWidth, view.clientHeight), latest.current.map)
      },
    })
    const frame = now => {
      raf = requestAnimationFrame(frame)
      if (document.hidden || (reduced.matches && !dirty)) {
        clock.reset()
        return
      }
      const opts = latest.current.settings
      const limit = view.dataset.graphics === 'webgpu' ? (opts.syncDisplay ? 0 : opts.frameLimit) : 30
      const dt = clock.frame(now, limit, dirty) * 0.49
      if (dt < 0 || !scene.width) return
      dirty = false
      elapsed += dt
      scene.setKeys(0.025 * Math.sin(elapsed * 0.45), 0, false)
      simulate(scene, dt)
      scene.takeSounds()
      output.render(now, false)
    }
    update.current = () => output.configure(latest.current.settings, 0)
    raf = requestAnimationFrame(frame)
    return () => {
      cancelAnimationFrame(raf)
      output.dispose()
      update.current = null
    }
  }, [])
  useEffect(() => update.current?.(), [settings, map])
  return (
    <>
      <canvas ref={ref} className="showcase" aria-hidden="true" />
      <canvas ref={screen} className="showcase" aria-hidden="true" hidden />
    </>
  )
}
