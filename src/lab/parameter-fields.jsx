import { useState } from 'react'
import { byType } from '../lib/aircraft.js'
import { fieldSpecs, groups, lists, planeFields, stock, testTypes } from './tuning.js'

export function Select({ label, options, value, change }) {
  return <label>{label}
    <select value={value} onChange={event => change(event.target.value)}>
      {Object.entries(options).map(([id, name]) => <option key={id} value={id}>{name}</option>)}
    </select>
  </label>
}

export function Numeric({ label, min, max, step, value, change }) {
  return <label>{label}
    <input type="number" inputMode={step === 1 ? 'numeric' : 'decimal'} min={min} max={max} step={step} required
      value={value} onChange={event => change(event.target.value === '' ? '' : event.target.valueAsNumber)}/>
  </label>
}

export function Parameters({ values, edit, battle, compareMissiles, running }) {
  const [section, show] = useState('')
  const active = section === (battle ? 'enemies' : 'carrier') ? '' : section
  const tabs = ['plane', 'gun', 'training', battle ? 'carrier' : 'enemies', 'map']
  const keys = id => lists[id].filter(k => !compareMissiles || k !== 'droneMissiles')
  const changed = id => keys(id).filter(k => values[k] !== stock[k]).length
  function field(key) {
    const [label, , min, max, step] = fieldSpecs[key]
    const value = values[key]
    const change = n => {
      const delta = { [key]: n }
      if (key === 'weather' && n !== 'clear' && !values.clouds) delta.clouds = 45
      edit({ ...values, ...delta })
    }
    return typeof min === 'object'
      ? <Select key={key} label={label} options={min} value={value} change={change} />
      : <Numeric key={key} label={label} min={min} max={max} step={step} value={value} change={change} />
  }
  function reset(id) {
    const update = { ...values }
    for (const key of lists[id]) update[key] = stock[key]
    edit(update)
  }
  return <div className="parameters">
    <fieldset disabled={running} className="roll-grid">
      <div><b>翻滚体力</b><small>满体力连续次数</small></div>
      {lists.agility.map(field)}
    </fieldset>
    <div className="group-tabs">
      {tabs.map(id => <button key={id} type="button" onClick={() => show(active === id ? '' : id)}
        aria-expanded={active === id}><span aria-hidden="true">{active === id ? '− ' : '＋ '}</span>{groups[id]}
        {changed(id) > 0 && <b>{changed(id)}</b>}</button>)}
    </div>
    {active && <fieldset disabled={running} className="parameter-view">
      {active === 'plane' ? testTypes.map(type =>
        <div key={type} className="plane-grid" role="group" aria-label={byType[type].label}>
          <b>{byType[type].label}</b>
          {Object.keys(planeFields).map(k => {
            const key = type + '_' + k
            return fieldSpecs[key] ? field(key) : <small key={key}>无导弹</small>
          })}
        </div>) : <div className="setting-grid">{keys(active).map(field)}</div>}
      <div className="notes">
        <span>{{
          plane: '仅作用于模拟驾驶的玩家飞机。轰炸机每轮消耗 3 发。',
          gun: '加力续航填 0 可无限加力。辅助瞄准只对玩家生效。',
          training: '100% 表示标准值。选择体力优先时，只要抽到翻滚体力就会选取。',
          enemies: '初始合计 ' + (+values.interceptors + +values.enemies + +values.bombers) + ' / 10 架。频率按各难度的基准值计算。',
          carrier: '五个节点按顺序开放。无人机同时在空最多 10 架，总计 80 架。',
          map: '地图种子控制地形，试飞种子控制交战、奖励与晋升卡片。云量设为 0 可关闭云团。',
        }[active]}</span>
        <button type="button" onClick={() => reset(active)}>重置本组</button>
      </div>
    </fieldset>}
  </div>
}
