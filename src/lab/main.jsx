import { createRoot } from 'react-dom/client'
import { useCallback, useReducer, useRef, useState } from 'react'
import { PixelIcon } from '../components/pixel-icon.jsx'
import { lockTimes } from '../lib/aircraft.js'
import { Detail, PairSelection, Results } from './results.jsx'
import { Setup } from './setup.jsx'
import { Replay } from './replay.jsx'
import { samePair, selectedPlan, tactics } from './series.js'
import { download } from './export.js'
import Worker from './worker.js?worker&inline'
import samples from 'virtual:arena-sample'
import '../styles/foundation.css'
import './lab.css'

const initial = samples[0] ?? { config: { seed: 20261226, rounds: 12, duration: 60, pairs: [lockTimes] }, results: [] }
const labels = { waiting: '等待试飞', sample: '随附实测', running: '试飞中', completed: '试飞完成', stopped: '已停止', error: '试飞中断' }

function App() {
  const [data, setData] = useState(initial)
  const [state, setState] = useState(samples.length ? 'sample' : 'waiting')
  const [batch, setBatch] = useState(0)
  const [version, resetSetup] = useReducer(n => n + 1, 0)
  const [issue, setIssue] = useState('')
  const [selected, setSelected] = useState({ type: 'fighter', level: 'medium' })
  const [scheme, setScheme] = useState(() => selectedPlan(initial.config.pairs))
  const [replay, setReplay] = useState(null)
  const ref = useRef(null)
  const { config, results } = data
  const pair = config.pairs[scheme]
  const total = config.rounds * 9 * config.pairs.length
  const running = state === 'running'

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
    setData({ config, results: [] })
    setIssue('')
    setScheme(0)
    const driver = connect(message => {
      if (message.kind === 'complete') setState('completed')
      if (message.kind === 'result') setData(d => ({ config, results: [...d.results, message.result] }))
    })
    driver.postMessage({ kind: 'run', config })
  }

  function restore(index) {
    const source = samples[index] ?? initial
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
        <div><span>长空王牌 / SKY ACES</span><h1>难度测试场</h1></div>
      </div>
      <div className="tools">{['csv','json'].map(fmt =>
        <button key={fmt} disabled={!results.length} onClick={() => download(data, fmt)}>导出 {fmt.toUpperCase()}</button>)}</div>
    </div>
    {samples.length > 1 && <div className="batches tabs" aria-label="随附试飞数据">
      <span>版本实测</span>
      {samples.map(({ config: c, results }, index) =>
        <button type="button" key={c.mode} disabled={running} aria-pressed={state === 'sample' && batch === index}
          onClick={() => restore(index)}>{{ solo: '默认配置', compare: '锁定对照', tactics: '战术对照' }[c.mode]} · {results.length} 局</button>)}
    </div>}
    <Setup key={version} defaults={(samples[batch] ?? initial).config} start={start} running={running} stop={stop} restore={() => restore(0)}/>
    <div className="run-line">
      <span role="status" data-state={state}>{labels[state]}　{results.length} / {total} 局</span>
      <span className="bar"><i style={{width: (results.length / total * 100) + '%'}}/></span>
      <span>{tactics[pair.ai ?? 'current']}　种子 {config.seed}　时限 {config.duration} 秒　锁定 {pair.fighter.toFixed(2)} / {pair.interceptor.toFixed(2)} 秒</span>
    </div>
    {issue && <p className="failure" role="alert">{issue}</p>}
    <div className="columns">
      <div>
        <Results results={results} pair={pair} selected={selected} choose={setSelected} duration={config.duration}/>
        <PairSelection pairs={config.pairs} results={results} index={scheme} onChange={setScheme}/>
        <details className="lab-box method"><summary>试飞规则与统计方法</summary>
          <p>每局只飞一条生命。自动驾驶员使用玩家的操纵、瞄准、加力、翻滚和武器接口，保留机型属性、受损操控、自动回血、击落奖励和晋升规则。轰炸机没有导弹。</p>
          <p>晋升按固定顺序选择被动，前三级依次为机炮射速、灵活转向和装填时间。选择不消耗战斗时间。每次晋升满血补弹、无敌 10 秒，增援一架敌机，最多 13 架。敌方共用战绩，仅长机升级。</p>
          <p>同一轮各组共享入场方向、操作反应、瞄准误差和抽奖随机序列。奖励按击落时的可用列表抽取，机型和战况会影响结果。直接击落获得奖励，友军与奖励造成的击落计入战绩。</p>
          <p>战斗机锁定固定为 0.8 秒。锁定对照保持原有战术，只改截击机锁定时间。战术对照固定截击机 0.5 秒，分别改变双方的追击预判与开火节奏。友军难度始终为中等。机体生命、武器伤害与弹药不随难度变化。</p>
          <p>存活率按一局内坚持到时限的比例计算。两组对照的种子相同，默认设置和对照中的相同配置会复用记录。逐局记录与回放使用相同的晋升和随机奖励规则。</p>
        </details>
      </div>
      <Detail pair={pair} selected={selected} results={results} round={replay?.round} onRound={running ? null : open}/>
    </div>
    {replay && <Replay trial={replay} close={() => setReplay(null)} connect={connect}/>}
  </main>
}

createRoot(document.getElementById('lab')).render(<App/>)
