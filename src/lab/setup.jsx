import pkg from '../../package.json'
import { useState } from 'react'
import { byType, lockTimes } from '../lib/aircraft.js'
import { PixelIcon } from '../components/pixel-icon.jsx'
import { experiments, modes, levels, runCount } from './series.js'
import { fieldSpecs, stock, stockFor, scenarios, testTypes, invalid, counts, oldCapacity, lists, visibleField } from './tuning.js'
import { Select, Numeric, Parameters } from './parameter-fields.jsx'

const aircraftOptions = { '': '全部机型', ...Object.fromEntries(testTypes.map(type => [type, byType[type].label])) }
const previousRolls = testTypes.map(type => oldCapacity[type]).join(' / ')
const levelsOptions = { '': '全部难度', ...levels }
const comparison = {
  drones: '仅切换无人机导弹，母舰防空导弹和双方机炮均保留。',
  compare: '截击机锁定时间 0.45 / 0.50 / 0.55 / 0.60 秒，战斗机固定 0.80 秒。',
  tactics: '分别测试原有战术、追击调整、开火调整与两项同时调整。',
  custom: '使用相同试飞种子，对照默认设置与当前设置。',
  roll: '仅比较初始翻滚次数。截击机 / 战斗机 / 轰炸机',
}

export function Setup({ defaults, start, stop, running }) {
  const [mode, setMode] = useState(defaults.mode ?? 'solo')
  const [scenario, setScenario] = useState(defaults.scenario ?? 'patrol')
  const baseline = stockFor(scenario)
  const [values, edit] = useState(() => defaults.pairs.length === 1 ? { ...stock, ...defaults.pairs[0].changes } : baseline)
  const [run, update] = useState({
    rounds: defaults.rounds, duration: defaults.duration, seed: defaults.seed,
    interceptor: lockTimes.interceptor, type: '', level: '',
  })
  const battle = scenario !== 'patrol'
  const pairs = experiments(mode, run.interceptor, values, scenario)
  const config = { version: pkg.version, mode, seed: run.seed, rounds: run.rounds, duration: run.duration, pairs, type: run.type, level: run.level, scenario }
  const warning = invalid(values, scenario)
  const changed = Object.keys(baseline).some(key => visibleField(key, scenario) && values[key] !== baseline[key])
  const same = (mode === 'custom' && !changed && run.interceptor === lockTimes.interceptor)
    || (mode === 'roll' && counts(values) === previousRolls)
  const alert = warning || (same ? '两组参数相同，请先调整。' : '')
  const change = key => value => update({ ...run, [key]: value })
  function restore() {
    edit(baseline)
    setMode('solo')
    update({ ...run, interceptor: lockTimes.interceptor })
  }
  function selectScenario(value) {
    if (value !== 'patrol' && (mode === 'compare' || mode === 'tactics')) setMode('solo')
    if (value !== 'carrier' && mode === 'drones') setMode('solo')
    if (lists.map.every(key => values[key] === baseline[key])) {
      const next = stockFor(value)
      edit({ ...values, ...Object.fromEntries(lists.map.map(key => [key, next[key]])) })
    }
    update(current => ({ ...current, duration: value === 'patrol' ? 60 : 600 }))
    setScenario(value)
  }
  function submit(event) {
    event.preventDefault()
    if (!running && !alert) start(config)
  }

  return <form className="lab-box setup" onSubmit={submit}>
    <header><h2><PixelIcon name="panel"/>试飞参数</h2>
      <div className="tabs">
        {Object.entries(modes).filter(([key]) => key === 'drones' ? scenario === 'carrier' : !battle || !['compare','tactics'].includes(key)).map(([key, label]) =>
          <button key={key} type="button" disabled={running} aria-pressed={mode === key}
            onClick={() => setMode(key)}>{label}</button>)}
      </div>
    </header>
    <fieldset className="test-grid" disabled={running}>
      <Select label="场景" value={scenario} options={scenarios} change={selectScenario}/>
      <Select label="玩家机型" value={run.type} options={aircraftOptions} change={change('type')}/>
      <Select label="敌军难度" value={run.level} options={levelsOptions} change={change('level')}/>
      <Numeric label="试飞种子" min={0} max={4294967295} step={1} value={run.seed} change={change('seed')}/>
      <Numeric label="每格局数" min={1} max={1000} step={1} value={run.rounds} change={change('rounds')}/>
      <Numeric label="每局时限（秒）" min={10} max={600} step={1} value={run.duration} change={change('duration')}/>
      {mode === 'compare' || mode === 'tactics' ? <label>截击机锁定（秒）<input readOnly value={mode === 'compare' ? '四组对照' : '0.50'}/></label> :
        <Numeric label="截击机锁定（秒）" min={0.05} max={lockTimes.fighter - 0.01} step={0.01} value={run.interceptor} change={change('interceptor')}/>}
    </fieldset>
    <Parameters values={values} edit={edit} running={running} scenario={scenario} compareMissiles={mode === 'drones'}/>
    <div className="notes run-actions">
      {alert ? <strong role="alert">{alert}</strong> : <span>{comparison[mode] ??
        [fieldSpecs.terrain[2][values.terrain], fieldSpecs.weather[2][values.weather], battle ? '上将 · ' + fieldSpecs.attempts[2][values.attempts] : '初始敌机 ' + (values.interceptors + values.enemies + values.bombers) + ' 架',
          values.autoRepair === 'on' ? '自动回血' : '关闭回血', scenario === 'zhulong' ? '对地攻击' : values.killRewards === 'on' ? '随机奖励' : '关闭奖励', '战斗机锁定 0.80 秒'].join(' · ')}
        {mode === 'roll' && <b>　{previousRolls} → {counts(values)}</b>}
      </span>}
      <button type="button" disabled={running} onClick={restore}>恢复默认</button>
      {running ? <button key="stop" type="button" className="stop" onClick={stop}><PixelIcon name="pause"/>停止试飞</button> :
        <button key="start" type="submit" className="primary" disabled={!!alert}><PixelIcon name="play"/>开始 {Math.max(0, runCount(config))} 局</button>}
    </div>
  </form>
}
