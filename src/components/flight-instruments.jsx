import { useImperativeHandle, useRef, useState } from 'react'
import { optionLabels } from '../controls.js'
import { ranks } from '../lib/ai/ranks.js'
import { byType } from '../lib/aircraft.js'
import { DIAMETER } from '../lib/eject/radar.js'
import { weatherNames } from '../lib/weather/climate.js'
import { PixelIcon } from './pixel-icon.jsx'

const two = n => String(n).padStart(2, '0')

function conditions(scene) {
  const air = scene.weather
  if (air.tick - air.struck < 1.25) {
    if (air.strikeLoss) return ['thunder', '雷击 −' + air.strikeLoss, 'strike']
    return ['thunder', air.strikeGuard === 'immune' ? '雷击免伤' : '装甲抵扣', 'cover']
  }
  if (air.charge > 0.06) return ['thunder', '雷击风险', 'warning']
  if (air.obscured) return ['fog', '云中隐蔽', 'cover']
  if (air.mist >= 0.15) return ['cloudy', '云层边缘', 'mist']
  if (air.local > 0.24 && air.rainHere > 0.22) return ['rain', '强降雨区', 'warning']
  if (air.deck > 0.72 && scene.did.z > air.ceiling + 48) return ['cloudy', '云层上方', 'calm']
  if (air.blend > 0.23 && air.name !== air.next) return [air.next, '转' + weatherNames[air.next], 'change']
  if (air.name === 'clear' && (scene.hour < 5 || scene.hour > 19)) return ['moon', '晴夜', 'calm']
  return [air.name, weatherNames[air.name], 'calm']
}

export function FlightInstruments({ ref, touch, radar, combat }) {
  const canvas = useRef(null)
  const heading = useRef(null)
  const clock = useRef(null)
  const wind = useRef(null)
  const target = useRef(null)
  const terrain = useRef(null)
  const contacts = useRef(null)
  const [weather, setWeather] = useState(['cloudy', weatherNames.cloudy, 'calm'])
  useImperativeHandle(ref, () => {
    const ctx = canvas.current.getContext('2d')
    const image = ctx.createImageData(DIAMETER, DIAMETER)
    const pixels = new Uint32Array(image.data.buffer)
    let last = -Infinity, condition = '', speed = -1, bearing = -1, stamp = -1
    return (scene, now, force) => {
      if (!force && now - last < 75) return
      last = now
      const current = conditions(scene)
      if (current[1] !== condition) {
        condition = current[1]
        setWeather(current)
      }
      const mps = Math.round(scene.weather.wind)
      if (wind.current && mps !== speed) {
        speed = mps
        wind.current.textContent = mps + ' m/s'
      }
      if (target.current) {
        const f = scene.tracked
        const label = f ? (f.leader ? '长机 · ' + ranks[f.rank] + '  ' : f.rank ? ranks[f.rank] + '  ' : '') + (f.label || byType[f.type].label) + '  ' + f.hp + '/' + f.hpMax + '  距离 ' + f.range : ''
        if (target.current.textContent !== label) target.current.textContent = label
      }
      if (!radar) return
      const name = optionLabels[scene.region]
      if (terrain.current.textContent !== name) terrain.current.textContent = name
      const { yaw, count, nearest, sector, drones, beasts } = scene.paintRadar(pixels)
      const report = beasts != null ? '烛龙　导弹兽 ' + beasts : drones != null ? (sector >= 0 ? '节点 ' + (sector + 1) : '母舰') + '　无人机 ' + drones :
        count ? `敌机 ${count}  最近 ${nearest}` : '空域安全'
      if (contacts.current && contacts.current.textContent !== report) contacts.current.textContent = report
      const angle = (Math.round(yaw * 180 / Math.PI) % 360 + 360) % 360
      const minutes = Math.floor(scene.hour * 60) % 1440
      if (angle !== bearing) {
        heading.current.textContent = String(angle).padStart(3, '0') + '°'
        bearing = angle
      }
      if (minutes !== stamp) {
        clock.current.textContent = two(Math.floor(minutes / 60)) + ':' + two(minutes % 60)
        stamp = minutes
      }
      ctx.putImageData(image, 0, 0)
    }
  }, [radar, combat])
  const [icon, label, state] = weather
  return (
    <div className="radar pixel-box" data-touch={touch} data-map={radar}>
      {combat && <span className="target-status pixel-box" aria-label="锁定目标" ref={target} />}
      {combat && <section className="sky-status" data-weather={state} aria-label="当前天气">
        <PixelIcon name={'sky-' + icon} scale={1} />
        <span>{label}</span>
        <span className="wind" aria-label="风速" ref={wind} />
      </section>}
      <span className="radar-region" aria-label="当前地形" ref={terrain} />
      {radar && combat && <span className="radar-contacts" aria-label="敌机数量与最近距离" ref={contacts} />}
      <canvas ref={canvas} width={DIAMETER} height={DIAMETER} aria-label="战术雷达" role="img" />
      <div>
        <PixelIcon name="heading" scale={1} /><span ref={heading} aria-label="航向" />
        <PixelIcon name="clock" scale={1} /><span ref={clock} aria-label="当地时间" />
      </div>
    </div>
  )
}
