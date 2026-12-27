import { useEffect, useRef, useState } from 'react'
import { ranks } from '../lib/career.js'
import { perkIcon, perkName } from '../lib/perks.js'
import { byType } from '../lib/aircraft.js'
import { PixelIcon } from '../components/pixel-icon.jsx'
import { causes, effects } from './export.js'
import { hz, levels } from './series.js'
import { fieldSpecs, stock, trialTerrain } from './tuning.js'

const actions = { rest:'装甲', track:'跟踪', lock:'锁向', beam:'主炮', vent:'核心暴露', down:'已摧毁' }
const fields = [
  'frame', 'kills', 'cause', 'rank', 'xp', 'commander', 'rolls', 'refused', 'nodes', 'deaths', 'droneShots', 'counters',
  'bombs', 'bombHits', 'bombDamage', 'dragonHp', 'salvos', 'beams', 'beamHits', 'waveHits', 'sweepHits', 'interceptions', 'interruptions',
]

function outcome(trial, result) {
  if (fields.some(key => trial[key] != null && trial[key] !== result[key])) return '本次重放与样本有差异'
  const detail = trial.dragonHp != null ? '阵亡 ' + trial.deaths + ' 次' : '击落 ' + trial.kills + ' 架'
  return '回放结束 · ' + causes[trial.cause] + ' · ' + detail
}

export function Replay({ trial, close, connect }) {
  const terrain = trialTerrain(trial.pair.changes?.terrain ?? stock.terrain, trial.round)
  const dialog = useRef(null)
  const screen = useRef(null)
  const [status, setStatus] = useState('loading')
  const [state, setState] = useState({})
  const [speed, setSpeed] = useState(1)
  const worker = useRef(null)
  const time = (frame) => (frame / hz).toFixed(1) + ' 秒'

  useEffect(() => {
    const context = screen.current.getContext('2d', { alpha: false })
    dialog.current.showModal()
    const driver = connect(data => {
      if (data.kind !== 'image') return
      const { pixels, ...values } = data
      context.putImageData(new ImageData(new Uint8ClampedArray(pixels.buffer), 320, 180), 0, 0)
      setState(values)
      if (data.finished) setStatus('ended')
      else setStatus(prev => prev === 'loading' ? 'playing' : prev)
    })
    worker.current = driver
    driver.postMessage({ kind: 'open', trial, play: true, speed: 1 })
    return () => {
      driver.postMessage({ kind: 'pause' })
      driver.onmessage = null
    }
  }, [trial, connect])

  function toggle() {
    if (status === 'ended') {
      setStatus('loading')
      worker.current.postMessage({ kind: 'open', trial, play: true, speed })
    } else {
      worker.current.postMessage({ kind: status === 'playing' ? 'pause' : 'play' })
      setStatus(status === 'playing' ? 'paused' : 'playing')
    }
  }

  const head = state.frame ?? 0
  const ended = state.finished
  const ground = state.ground
  return <dialog className="replay lab-box" aria-label="试飞回放" ref={dialog} onCancel={close}>
    <header><h2><PixelIcon name="view"/>{byType[trial.type].label} · {levels[trial.level]} · {fieldSpecs.terrain[2][terrain]} · 第 {trial.round} 局</h2>
      <button className="icon-button" aria-label="关闭回放" onClick={close}><PixelIcon name="close"/></button>
    </header>
    <div className="replay-screen">
      <canvas ref={screen} width="320" height="180"/>
      {status === 'loading' ? <b>准备飞行场景…</b> :
        <div className="telemetry"><span>生命 {state.hp}</span>{ground ? <span>烛龙 {ground.hp} · {actions[ground.action]}</span> : <>
            <span>击落 {state.kills}</span><span>{ranks[state.rank]} · {state.xp} XP</span>
          </>}
          <span>体力 {state.stamina}/{state.staminaMax} · 可翻滚 {state.rolls} 次</span>
          {ground ? <span>阵亡 {state.losses} · 剩余部件 {state.nodes}</span> : state.nodes == null ? <span>长机 · {ranks[state.commander]}</span> : <span>剩余节点 {state.nodes} · 阵亡 {state.losses}</span>}
          {state.refused > 0 && <span>体力不足 {state.refused} 次</span>}
          {state.award && <span>{effects[state.award]?.name ?? '超级全特效'}</span>}
        </div>}
      {ended && <b>{outcome(trial, state.report)}</b>}
    </div>
    <div className="playback">
      <button onClick={toggle} disabled={status === 'loading'}>
        <PixelIcon name={ended ? 'restart' : status === 'playing' ? 'pause' : 'play'}/>
        {ended ? '重播' : status === 'playing' ? '暂停' : '继续'}
      </button>
      <span className="bar"><i style={{width: Math.min(100, head / trial.frame * 100) + '%'}}/></span>
      <span>{time(head)} / {time(trial.frame)}</span>
      <div className="tabs">{[1, 2, 4, 8].map(v => <button key={v} aria-pressed={speed === v}
        onClick={() => { setSpeed(v); worker.current.postMessage({ kind: 'speed', speed: v }) }}>{v}×</button>)}</div>
    </div>
    {!!trial.promotions?.length && <div className="history"><span>晋升记录</span>
      {trial.promotions.map(({ frame, id }, i) => <span key={i} data-received={head >= frame}>
        <PixelIcon name={perkIcon(id, trial.type)} scale={1}/>{time(frame)} {ranks[i + 1]} · {perkName(id, trial.type)}
      </span>)}
    </div>}
    {trial.dragonHp != null ? <div className="history">
      <span>对地作战</span>
      {ground && <>
        <span>主炮 {ground.beam}　挡炮 {ground.cover}　打断 {ground.breaks}</span>
        {trial.type === 'bomber' && <span>炸弹命中 {ground.hits} / {ground.bombs}　伤害 {ground.damage}</span>}
      </>}
      {trial.lost.map(({ frame, cause }) => <span key={frame} data-received={head >= frame}>{time(frame)} {causes[cause]}阵亡</span>)}
    </div> : <div className="history"><span>奖励顺序</span>
      {trial.rewards.map(({ frame, id }, i) => <span key={i} data-received={head >= frame} title={effects[id].detail}>
        <PixelIcon name={id} scale={1}/>{time(frame)} {effects[id].name}
      </span>)}
      {!trial.rewards.length && <small>本局无奖励</small>}
    </div>}
  </dialog>
}
