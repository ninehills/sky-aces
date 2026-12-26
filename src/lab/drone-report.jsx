import { useMemo, useState } from 'react'
import { byType } from '../lib/aircraft.js'
import { PixelIcon } from '../components/pixel-icon.jsx'
import { levels, testTypes } from './tuning.js'

const metrics = {
  clear: '通关率', first: '首命通关率', deaths: '场均阵亡', evades: '场均闪避', droneShots: '无人机导弹',
}

function matchedCells(config, results) {
  const cells = []
  const byKey = new Map()
  const key = (type, level) => type + level
  for (const level of Object.keys(levels)) {
    if (config.level && level !== config.level) continue
    for (const type of testTypes) {
      if (config.type && type !== config.type) continue
      const cell = { level, type, off: [], on: [] }
      cells.push(cell)
      byKey.set(key(type, level), cell)
    }
  }
  for (const r of results) {
    const cell = byKey.get(key(r.type, r.level))
    const group = r.pair.variant === 'cannons' ? cell.off : cell.on
    group.push(r)
  }
  return cells.map(cell => {
    const n = Math.min(cell.off.length, cell.on.length)
    const totals = series => {
      const t = { clear: 0, first: 0, deaths: 0, evades: 0, droneShots: 0 }
      for (let i = 0; i < n; i++) {
        const r = series[i]
        t.clear += Number(r.cause === 'victory')
        t.first += Number(r.cause === 'victory' && !r.deaths)
        t.deaths += r.deaths
        t.evades += r.evades
        t.droneShots += r.droneShots
      }
      return t
    }
    return { level: cell.level, type: cell.type, n, off: totals(cell.off), on: totals(cell.on) }
  })
}

export function DroneReport({ config, results, selected, scheme, inspect }) {
  const [metric, setMetric] = useState('clear')
  const cells = useMemo(() => matchedCells(config, results), [config, results])
  const rate = metric === 'clear' || metric === 'first'
  const precision = rate ? 1 : 2
  const unit = rate ? ' 个百分点' : ' 次'
  const factor = rate ? 100 : 1
  const max = rate ? 1 : Math.max(1, ...cells.map(c => Math.max(c.off[metric], c.on[metric]) / (c.n || 1)))

  return <section className="lab-box drone-report">
    <header><h2><PixelIcon name="missiles"/>无人机火力</h2>
      <div className="tabs">{Object.entries(metrics).map(([key, label]) =>
        <button key={key} onClick={() => setMetric(key)} aria-pressed={metric === key}>{label}</button>)}</div>
    </header>
    <div className="match-grid">
      <div className="match-row headings"><span>难度 / 机型</span><span>仅机炮</span><span>机炮与导弹</span><span>开启后变化</span></div>
      {cells.map(({ type, level, off, on, n }) => {
        const delta = (on[metric] - off[metric]) * factor / n
        const picked = type === selected.type && level === selected.level
        return <div className="match-row" key={type + level}>
          <span><b data-level={level}>{levels[level]}</b>{byType[type].label}</span>
          {[off, on].map((r, i) => <button key={i} disabled={!n} aria-pressed={picked && scheme === i}
            aria-label={byType[type].label + ' · ' + levels[level] + (i ? ' · 机炮与导弹' : ' · 仅机炮')}
            onClick={() => {
              inspect(type, level, i)
              document.querySelector('.detail').scrollIntoView({ block: 'nearest' })
            }}>
            {!n ? '－' : <>
              <i style={{ width: (100 * r[metric] / n / max) + '%' }} />
              <strong>{(r[metric] * factor / n).toFixed(precision)}{rate ? '%' : ' 次'}</strong>
              <small>{rate ? r[metric] + ' / ' + n : n + ' 局'}</small>
            </>}
          </button>)}
          <span>{n ? (delta > 0 ? '+' : '') + delta.toFixed(precision) + unit : '－'}</span>
        </div>
      })}
    </div>
    <div className="explainer">仅统计两组都已完成的同种子对局。点击数值查看该组记录与回放。母舰防空导弹始终开启。</div>
  </section>
}
