import { useLayoutEffect, useRef, useState } from 'react'
import { defaults, optionLabels, terrains } from '../controls.js'
import { fixedHours } from '../lib/eject/daylight.js'
import { MapChart } from './map-chart.jsx'
import { weatherNames } from '../lib/weather/climate.js'
import { useControllerLayer, PadKey, useInput } from './input.jsx'
import { PixelIcon } from './pixel-icon.jsx'
import { NumberEntry } from './number-entry.jsx'

const labels = ['起飞地形', '起飞时间', '初始天气']
const zones = ['shuffle', ...terrains]
const climates = Object.keys(weatherNames)
const buttons = [4, 11, 5]
const presets = [[6, '清晨'], [12, '正午'], [18, '黄昏'], [23, '夜晚']]
const clock = h => String(Math.floor(h)).padStart(2, '0') + ':' + String(Math.round(h * 60) % 60).padStart(2, '0')

function Choices({ options, value, select, weather }) {
  return (
    <div className="launch-choices">
      {options.map(name => (
        <button type="button" key={name} aria-pressed={name === value} onClick={() => select(name)}>
          {weather && <PixelIcon name={'sky-' + name} scale={1} />}
          {optionLabels[name]}
        </button>
      ))}
    </div>
  )
}

function Conditions({ map, settings, loading, update, hour, weather, focus, close }) {
  const { terrain } = settings
  const dialog = useRef(null)
  const { pad } = useInput()
  const [row, setRow] = useState(focus)
  const navigating = useRef(true)
  const chooseHour = startHour => {
    update('startHour', startHour)
    update('timeOfDay', 'auto')
  }
  const chooseWeather = initial => {
    update('initialWeather', initial)
    update('weather', 'auto')
    if (!settings.clouds) update('clouds', defaults.clouds)
  }
  const reseed = () => update('seed', Math.floor(Math.random() * 1000000))
  const shift = (index, dir) => {
    if (index === 1) return chooseHour((Math.floor(hour) + dir + 24) % 24)
    const options = index === 0 ? zones : climates
    const current = index === 0 ? terrain : weather
    const next = options[(options.indexOf(current) + dir + options.length) % options.length]
    if (index === 0) update('terrain', next)
    else chooseWeather(next)
  }
  const move = direction => {
    navigating.current = true
    if (direction === 'up') setRow((row + 2) % 3)
    if (direction === 'down') setRow((row + 1) % 3)
    if (direction === 'left' || direction === 'right') shift(row, direction === 'left' ? -1 : 1)
  }
  useControllerLayer(frame => {
    if (frame.pressed(0) || frame.pressed(1) || frame.pressed(9)) return close()
    if (frame.pressed(2)) return reseed()
    if (frame.direction) move(frame.direction)
  })
  useLayoutEffect(() => {
    const node = dialog.current
    node.showModal()
    return () => node.close()
  }, [])
  useLayoutEffect(() => {
    if (!navigating.current) return
    navigating.current = false
    const group = dialog.current.querySelectorAll('fieldset')[row]
    group.querySelector('[aria-pressed=true], input')?.focus({ preventScroll: true })
    group.scrollIntoView({ block: 'nearest' })
  }, [row, terrain, hour, weather])
  const keys = e => {
    e.stopPropagation()
    if (!e.target.closest('fieldset') || !e.code.startsWith('Arrow')) return
    e.preventDefault()
    move(e.code.slice(5).toLowerCase())
  }
  return (
    <dialog ref={dialog} aria-label="起飞设置" className="launch-dialog pixel-box" onKeyDown={keys}
      onCancel={close} onClick={e => { if (e.target === dialog.current) close() }}>
      <div className="launch-body">
        <header>
          <PixelIcon name="map" />起飞设置
          <button type="button" aria-label="关闭起飞设置" onClick={close}><PixelIcon name="close" /></button>
        </header>
        <section className="chart-column">
          <MapChart map={map} loading={loading} />
          <div className="seed-row">
            <label htmlFor="launch-seed">地图种子</label>
            <NumberEntry id="launch-seed" label="地图种子" step={1} value={settings.seed} change={v => update('seed', v)} />
            <button type="button" aria-label="随机地图种子" title="随机地图种子" onClick={reseed}>
              <PixelIcon name="restart" /><PadKey index={2} />
            </button>
          </div>
          <p>沿航线飞行可跨越不同地形。种子和陆地密度决定整张地图。</p>
        </section>
        <section className="departure-fields">
          <fieldset data-current={row === 0} onFocus={() => setRow(0)}>
            <legend>起飞地形<span>{optionLabels[map?.settings.terrain]}</span></legend>
            <Choices options={zones} value={terrain} select={v => update('terrain', v)} />
          </fieldset>
          <fieldset data-current={row === 1} onFocus={() => setRow(1)}>
            <legend>起飞时间<span>{clock(hour)} · {settings.timeOfDay === 'auto' ? '昼夜流转' : '固定时段'}</span></legend>
            <input aria-label="起飞小时" type="range" min="0" max="23" value={Math.floor(hour)}
              onChange={e => chooseHour(e.currentTarget.valueAsNumber)} />
            <div className="launch-choices">
              {presets.map(([h, label]) => <button type="button" key={h} aria-pressed={h === hour} onClick={() => chooseHour(h)}>{label}</button>)}
            </div>
          </fieldset>
          <fieldset data-current={row === 2} onFocus={() => setRow(2)}>
            <legend>初始天气<span>{settings.weather === 'auto' ? '自然演变' : '固定天气'}</span></legend>
            <Choices options={climates} value={weather} select={chooseWeather} weather />
          </fieldset>
        </section>
        <footer>
          {pad ? '上下选择项目，左右切换' : '选择后，昼夜和天气随飞行时间变化。'}
          <button type="button" onClick={close}>完成<PadKey index={0} /></button>
        </footer>
      </div>
    </dialog>
  )
}

export function LaunchConditions({ settings, map, loading, update, focus, open }) {
  const hour = fixedHours[settings.timeOfDay] ?? settings.startHour
  const weather = !settings.clouds ? 'clear' : settings.weather === 'auto' ? settings.initialWeather : settings.weather
  const icons = ['map', hour >= 19 || hour < 6 ? 'sky-moon' : 'clock', 'sky-' + weather]
  const values = [optionLabels[settings.terrain], clock(hour), optionLabels[weather]]
  return (
    <>
      {labels.map((label, i) => (
        <button type="button" key={label} className="launch-setting pixel-box" onClick={() => open(i)}
          aria-label={label + ' ' + values[i]} aria-haspopup="dialog">
          <PixelIcon name={icons[i]} />
          <span><small>{label}</small>{values[i]}</span>
          <PadKey index={buttons[i]} />
        </button>
      ))}
      {focus >= 0 && <Conditions {...{ settings, map, loading, update, hour, weather, focus }} close={() => open(-1)} />}
    </>
  )
}
