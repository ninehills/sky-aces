import { useLayoutEffect, useRef } from 'react'
import { sections } from '../controls.js'
import { axisResponse } from '../lib/gamepad-flight.js'
import { PadKey, useControllerLayer, useInput } from './input.jsx'

const controls = new Map(sections.flatMap(group => group.controls.map(c => [c.prop, c])))
const palette = ['#545969', '#f0580e', '#1e8ca0', '#ffbf50', '#d4e3ef', '#2a394d', '#639541', '#812525']

function adjust(c, value, dir) {
  if (c.control === 'switch') return !value
  const values = c.control === 'color' ? palette : c.options
  if (values) return values[(values.indexOf(value) + dir + values.length) % values.length]
  const result = Number((value + dir * (c.step ?? 1)).toFixed(5))
  return Math.max(c.min ?? Number.MIN_SAFE_INTEGER, Math.min(result, c.max ?? Number.MAX_SAFE_INTEGER))
}

export function usePanelPad(settings, update, close, query) {
  const panel = useRef(null)
  const focus = useRef(null)
  const { pad, input } = useInput()
  function highlight(el) {
    if (focus.current) delete focus.current.dataset.padFocus
    focus.current = el
    input.calibrating = ['padCurve', 'padDeadZone'].includes(el?.dataset.prop)
    if (!el) return
    el.dataset.padFocus = 'true'
    el.scrollIntoView({ block: input.calibrating ? 'center' : 'nearest' })
  }
  useLayoutEffect(() => {
    const start = panel.current.querySelector('[data-prop]')
    highlight(pad ? start : null)
  }, [pad, query])
  useControllerLayer(frame => {
    if (frame.pressed(1) || frame.pressed(9)) return close()
    const items = [...panel.current.querySelectorAll('.section-title, [data-prop]')]
    if (!items.length) return
    let i = items.indexOf(focus.current)
    if (i < 0) i = Math.max(0, items.findIndex(el => el.dataset.prop))
    const active = items[i]
    const c = controls.get(active.dataset.prop)
    const dir = frame.direction
    if (frame.pressed(4) || frame.pressed(5)) {
      const groups = items.filter(el => !el.dataset.prop)
      const current = groups.indexOf(active.closest('section').querySelector('.section-title'))
      return highlight(groups[(current + (frame.pressed(5) ? 1 : -1) + groups.length) % groups.length])
    }
    if (dir === 'up' || dir === 'down') {
      return highlight(items[(i + (dir === 'down' ? 1 : -1) + items.length) % items.length])
    }
    if (dir !== 'left' && dir !== 'right' && !frame.pressed(0)) return
    if (!c) {
      if (frame.pressed(0) || (dir === 'right') !== (active.getAttribute('aria-expanded') === 'true')) active.click()
      return
    }
    const old = settings[c.prop]
    const value = c.control === 'switch' && dir ? dir === 'right' : adjust(c, old, dir === 'left' ? -1 : 1)
    update(c.prop, value)
  })
  return panel
}

export function PanelPadHelp() {
  const { pad } = useInput()
  if (!pad) return null
  return <div className="panel-pad">↑↓ 选择　←→ 调整 <PadKey index={4} /><PadKey index={5} /> 切组 <PadKey index={1} /> 返回</div>
}

export function StickPreview({ settings }) {
  const { input } = useInput()
  const dot = useRef(null)
  const reading = useRef(null)
  const { padDeadZone, padCurve } = settings
  useLayoutEffect(() => {
    let prior = ''
    return input.observe(pad => {
      const x = axisResponse(pad.axes[0], padDeadZone, padCurve)
      const y = axisResponse(pad.axes[1], padDeadZone, padCurve)
      const output = 'X ' + Math.round(x * 100) + '%　Y ' + Math.round(-y * 100) + '%'
      if (prior === output) return input.calibrating
      dot.current.style.translate = Math.round(x * 23) + 'px ' + Math.round(y * 23) + 'px'
      reading.current.textContent = prior = output
      return input.calibrating
    })
  }, [input, padDeadZone, padCurve])
  return (
    <div className="stick-preview">
      <div className="stick-grid"><i ref={dot} /></div>
      <div>左摇杆输出　<b ref={reading} /><br />曲线越大，摇杆中心附近转向越慢。<br />用方向键移动选项，摇杆可试转。</div>
    </div>
  )
}
