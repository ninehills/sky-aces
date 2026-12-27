import { createRoot } from 'react-dom/client'
import { useCallback, useReducer, useRef, useState } from 'react'
import { PixelIcon } from '../components/pixel-icon.jsx'
import { lockTimes } from '../lib/aircraft.js'
import { trialRules } from './rules.js'
import { DroneReport } from './drone-report.jsx'
import { Detail, PairSelection, Results, TerrainSummary } from './results.jsx'
import { Setup } from './setup.jsx'
import { Replay } from './replay.jsx'
import { samePair, selectedPlan, modes, runCount, tactics, variants } from './series.js'
import { counts, stock, scenarios, trialTerrain } from './tuning.js'
import { download } from './export.js'
import Worker from './worker.js?worker&inline'
import samples from 'virtual:arena-sample'
import '../styles/foundation.css'
import './lab.css'
import './tuning.css'

function readSample({ config, keys, records }) {
  const results = JSON.parse(records).map(row => {
    const r = {}
    for (let i = 0; i < keys.length; i++) r[keys[i]] = row[i]
    r.pair = config.pairs[r.pair]
    return r
  })
  return { config, results }
}

const sampleId = c => c.scenario === 'zhulong' ? c.scenario : c.mode
const first = Math.max(0, samples.findIndex(s => sampleId(s.config) === location.hash.slice(1)))
const initial = samples.length ? readSample(samples[first]) : { config: { ...trialRules, seed: 20261226, rounds: 12, duration: 60, pairs: [lockTimes] }, results: [] }
const labels = { waiting: '等待试飞', sample: '随附实测', running: '试飞中', completed: '试飞完成', stopped: '已停止', error: '试飞中断' }

function App() {
  const [data, setData] = useState(initial)
  const [state, setState] = useState(samples.length ? 'sample' : 'waiting')
  const [batch, setBatch] = useState(first)
  const [version, resetSetup] = useReducer(n => n + 1, 0)
  const [issue, setIssue] = useState('')
  const [selected, setSelected] = useState({ type: 'fighter', level: 'medium' })
  const [scheme, setScheme] = useState(() => selectedPlan(initial.config.pairs))
  const [replay, setReplay] = useState(null)
  const [region, setRegion] = useState('')
  const ref = useRef(null)
  const { config, results } = data
  const pair = config.pairs[scheme]
  const total = runCount(config)
  const active = { ...stock, ...pair.changes }
  const running = state === 'running'
  const rotating = pair.scenario === 'zhulong' && config.pairs.every(p => p.changes?.terrain === 'rotate')
  const visible = rotating && region ? results.filter(r => trialTerrain(active.terrain, r.round) === region) : results

  const connect = useCallback(onData => {
    const driver = ref.current ??= new Worker()
    driver.onmessage = event => onData(event.data)
    driver.onerror = event => {
      setIssue(event.message || '无法创建模拟线程，请重新加载页面。')
      setState('error')
      setReplay(null)
      driver.terminate()
      ref.current = null
    }
    return driver
  }, [])

  function start(config) {
    setState('running')
    setRegion('')
    setData({ config, results: [] })
    setIssue('')
    setScheme(selectedPlan(config.pairs))
    setSelected(s => ({ type: config.type || s.type, level: config.level || s.level }))
    const driver = connect(message => {
      if (message.kind === 'complete') setState('completed')
      if (message.kind === 'results') setData(d => ({ config, results: d.results.concat(message.results) }))
    })
    driver.postMessage({ kind: 'run', config })
  }

  function restore(index) {
    const source = index === first ? initial : readSample(samples[index])
    setRegion('')
    setData(source)
    setBatch(index)
    resetSetup()
    setScheme(selectedPlan(source.config.pairs))
    setState(samples.length ? 'sample' : 'waiting')
    setIssue('')
  }

  function stop() {
    ref.current.onmessage = null
    ref.current.terminate()
    ref.current = null
    setState('stopped')
  }

  function open(round) {
    setReplay(results.find(r => r.round === round && r.type === selected.type && r.level === selected.level && samePair(r.pair, pair)))
  }

  return <main className="laboratory">
    <div className="mast">
      <div className="brand"><div className="wing"><PixelIcon name="training" scale={4}/></div>
        <div><span>长空王牌 / SKY ACES {trialRules.version}</span><h1>难度测试场</h1></div>
      </div>
      <div className="tools">{['csv','json'].map(fmt =>
        <button key={fmt} disabled={!results.length} onClick={() => download(data, fmt)}>导出 {fmt.toUpperCase()}</button>)}</div>
    </div>
    {samples.length > 1 && <div className="batches tabs" aria-label="随附试飞数据">
      <span>版本实测</span>
      {samples.map(({ config: c, count }, index) =>
        <button type="button" key={sampleId(c)} disabled={running} aria-pressed={state === 'sample' && batch === index}
          onClick={() => restore(index)}>{c.scenario === 'zhulong' ? '烛龙专项' : c.mode === 'solo' ? '默认配置' : modes[c.mode]} · {count} 局</button>)}
    </div>}
    <Setup key={version} defaults={(samples[batch] ?? initial).config} start={start} running={running} stop={stop}/>
    <div className="run-line">
      <span role="status" data-state={state}>{labels[state]}　{results.length} / {total} 局</span>
      <span className="bar"><i style={{width: (results.length / total * 100) + '%'}}/></span>
      <span>{scenarios[pair.scenario ?? 'patrol']} · {variants[pair.variant] ?? tactics[pair.ai ?? 'current']}　种子 {config.seed}　时限 {config.duration} 秒　翻滚 {counts(active)}　锁定 {pair.fighter.toFixed(2)} / {pair.interceptor.toFixed(2)} 秒</span>
    </div>
    {issue && <p className="failure" role="alert">{issue}</p>}
    {rotating && <TerrainSummary results={visible} pair={pair} region={region} select={setRegion}/>}
    {config.mode === 'drones' && <DroneReport config={config} results={results} scheme={scheme}
      selected={selected} inspect={(type, level, group) => { setSelected({ type, level }); setScheme(group) }}/>}
    <div className="columns">
      <div>
        <Results key={pair.scenario} results={visible} pair={pair} selected={selected} choose={setSelected} duration={config.duration}/>
        <PairSelection pairs={config.pairs} results={visible} type={selected.type} index={scheme} onChange={setScheme}/>
        <details className="lab-box method"><summary>试飞规则与统计方法</summary>
          <p>常规空战按单条命测试，两项 BOSS 专项均可选择五条命或单条命。自动驾驶员使用玩家的操纵、瞄准、加力、翻滚和武器接口，保留机型属性、受损操控、自动回血、击落奖励和晋升规则。轰炸机以对地炸弹攻击导弹兽和烛龙核心。</p>
          <p>常规空战按种子抽取三张晋升卡，体力优先路线在抽到翻滚体力时优先选择。BOSS 专项按预设路线直接升至上将。体力上限三级分别增加 30%、60%、90%。每次消耗与每秒恢复量固定。基础回满时间不含恢复等待和翻滚动作时间。</p>
          <p>常规空战从学员开始，晋升后满血补弹并无敌 {trialRules.effectSeconds.promotion} 秒，前九次晋升各增加一架敌机。一名敌方长机升至上将后由下一架继续晋升。BOSS 专项从上将开始，过场不占模拟时间。无人机导弹对照只切换无人机挂弹，母舰的防空导弹和所有机炮照常工作。</p>
          <p>同一轮使用相同的试飞种子，机型、入场方向、操纵、交战和奖励均由模拟推进。每秒 120 步。常规统计到达时限的存活比例，BOSS 专项统计时限内通关的比例。烛龙专项驾驶员会根据雷达选择目标、俯冲开火，在光圈变绿后投弹，主炮锁向后可横向机动。避开主炮按整束发射期间未触及机体的次数统计。</p>
          <p>翻滚对照只替换三种飞机的连续翻滚次数。默认与自定对照使用同一试飞种子。锁定对照保留原有战术，战术对照固定截击机锁定时间为 0.50 秒。战斗机固定为 0.80 秒。</p>
        </details>
      </div>
      <Detail key={batch + '/' + scheme + '/' + region} pair={pair} selected={selected} results={visible} round={replay?.round} onRound={running ? null : open}/>
    </div>
    {replay && <Replay trial={replay} close={() => setReplay(null)} connect={connect}/>}
  </main>
}

createRoot(document.getElementById('lab')).render(<App/>)
