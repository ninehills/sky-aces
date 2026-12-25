import { useEffect, useRef } from 'react'
import { NumberEntry } from './number-entry.jsx'
import { aircraftIcon } from '../lib/airframes.js'

const icons = new Map()

export function AircraftPreview({ type }) {
  const ref = useRef(null)
  useEffect(() => {
    if (!icons.has(type)) {
      const { data, width, height } = aircraftIcon(type)
      icons.set(type, new ImageData(data, width, height))
    }
    ref.current.getContext('2d').putImageData(icons.get(type), 0, 0)
  }, [type])
  return <canvas width="74" height="52" ref={ref} aria-hidden="true" />
}

export function AircraftCounter({ control, value, max, change }) {
  const { label, prop, type, detail } = control
  return (
    <div className="squad-row" data-inactive={!value}>
      <AircraftPreview type={type} />
      <label htmlFor={prop}>
        {label}
        <small>{detail}</small>
      </label>
      <div className="stepper">
        <button aria-label={'减少' + label} disabled={value === 0} onClick={() => change(value - 1)}>
          −
        </button>
        <NumberEntry id={prop} label={label + '数量'} min={0} max={max} step={1} value={value} change={change} />
        <button aria-label={'增加' + label} disabled={value >= max} onClick={() => change(value + 1)}>
          +
        </button>
      </div>
    </div>
  )
}
