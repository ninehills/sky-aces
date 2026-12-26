import { useState } from 'react'
import { lockTimes } from '../lib/aircraft.js'
import { PixelIcon } from '../components/pixel-icon.jsx'
import { hz, experiments, modes, selectedPlan, tactics } from './series.js'

export function Setup({ defaults, start, stop, running, restore }) {
  const [mode, setMode] = useState(defaults.mode ?? 'solo')
  const [values, setValues] = useState({
    seed: defaults.seed, rounds: defaults.rounds, duration: defaults.duration, interceptor: lockTimes.interceptor,
  })
  const pairs = experiments(mode, +values.interceptor)

  function field(key, label, min, max, step) {
    return <label>{label}
      <input type="number" inputMode={step === 1 ? 'numeric' : 'decimal'} min={min} max={max} step={step} required
        value={values[key]} onChange={e => setValues({ ...values, [key]: e.target.value })}/>
    </label>
  }

  function submit(event) {
    event.preventDefault()
    if (running) return
    start({ mode, rounds: +values.rounds, duration: +values.duration, seed: +values.seed, pairs })
  }

  return <form className="lab-box setup" onSubmit={submit}>
    <header><h2><PixelIcon name="panel"/>试飞参数</h2>
      <div className="tabs">
        {Object.entries(modes).map(([key, label]) => <button key={key} type="button" disabled={running}
          aria-pressed={mode === key} onClick={() => setMode(key)}>{label}</button>)}
      </div>
    </header>
    <div className="fields">
      <fieldset disabled={running}>
        {field('seed', '随机种子', 0, 4294967295, 1)}
        {field('rounds', '每格局数', 1, 200, 1)}
        {field('duration', '每局时限（秒）', 10, 240, 1)}
        {mode === 'solo' ? <>
          <label>战斗机锁定（固定）<input readOnly value={lockTimes.fighter.toFixed(2) + ' 秒'}/></label>
          {field('interceptor', '截击机锁定（秒）', 0.05, lockTimes.fighter - 0.01, 0.01)}
        </> : <div className="scheme-key">
          {mode === 'compare' ? '截击机锁定 · 战斗机固定 ' + lockTimes.fighter.toFixed(2) + ' 秒' : '战术对照 · 锁定时间固定'}
          <div>{pairs.map((s, i) => <span key={i} className={i === selectedPlan(pairs) ? 'current' : ''}>
            {mode === 'tactics' ? tactics[s.ai ?? 'current'] : s.interceptor.toFixed(2) + ' 秒'}
          </span>)}</div>
        </div>}
      </fieldset>
      {running ? <button key="stop" type="button" className="stop" onClick={stop}><PixelIcon name="pause"/>停止试飞</button> :
        <button key="start" type="submit" className="primary"><PixelIcon name="play"/>开始 {Math.max(0, Math.min(+values.rounds, 200)) * 9 * pairs.length} 局</button>}
    </div>
    <div className="notes">
      <span>晴天 · 海洋 · 每局 3 架敌机起步 · 友军中等 · 击落随机奖励 · 每秒模拟 {hz} 步</span>
      <button type="button" disabled={running} onClick={restore}>恢复版本默认值</button>
    </div>
  </form>
}
