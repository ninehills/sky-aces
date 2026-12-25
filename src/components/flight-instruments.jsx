import { useImperativeHandle, useRef } from 'react'
import { DIAMETER } from '../lib/eject/radar.js'
import { PixelIcon } from './pixel-icon.jsx'

const two = n => String(n).padStart(2, '0')

export function FlightInstruments({ ref, touch }) {
  const canvas = useRef(null)
  const heading = useRef(null)
  const clock = useRef(null)
  useImperativeHandle(ref, () => {
    const ctx = canvas.current.getContext('2d')
    const image = ctx.createImageData(DIAMETER, DIAMETER)
    const pixels = new Uint32Array(image.data.buffer)
    let last = -Infinity
    return (scene, now, force) => {
      if (!force && now - last < 75) return
      last = now
      const yaw = scene.paintRadar(pixels)
      const angle = (Math.round(yaw * 180 / Math.PI) % 360 + 360) % 360
      const minutes = Math.floor(scene.hour * 60) % 1440
      heading.current.textContent = String(angle).padStart(3, '0') + '°'
      clock.current.textContent = two(Math.floor(minutes / 60)) + ':' + two(minutes % 60)
      ctx.putImageData(image, 0, 0)
    }
  }, [])
  return (
    <div className="radar pixel-box" data-touch={touch}>
      <canvas ref={canvas} width={DIAMETER} height={DIAMETER} aria-label="战术雷达" role="img" />
      <div>
        <PixelIcon name="heading" scale={1} /><span ref={heading} aria-label="航向" />
        <PixelIcon name="clock" scale={1} /><span ref={clock} aria-label="当地时间" />
      </div>
    </div>
  )
}
