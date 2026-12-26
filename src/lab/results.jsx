import { useState } from 'react'
import { aircraft, byType } from '../lib/aircraft.js'
import { AircraftPreview } from '../components/aircraft-counter.jsx'
import { PixelIcon } from '../components/pixel-icon.jsx'
import { levels, samePair, summarize, tactics } from './series.js'
import { causes, effects } from './export.js'

const stages = Object.keys(levels)
const fmt = n => n.toFixed(1)
const pct = n => Math.round(n * 100) + '%'
const metrics = { survival: '存活率', kills: '场均击落', seconds: '存活时间', rewards: '场均奖励' }
const display = (r, metric) => metric === 'survival' ? pct(r.survival) : fmt(r[metric]) + (metric === 'seconds' ? ' 秒' : '')

export function Results({ results, pair, selected, choose, duration }) {
  const [metric, setMetric] = useState('survival')
  const cells = aircraft.flatMap(({ type }) => stages.map(level => summarize(results, pair, type, level)))
  const maximum = metric === 'survival' ? 1 : metric === 'seconds' ? duration : Math.max(1, ...cells.map(r => r?.[metric] ?? 0))

  return <section className="lab-box comparisons">
    <header><h2><PixelIcon name="kills"/>机型表现</h2>
      <div className="tabs">{Object.entries(metrics).map(([key, name]) =>
        <button key={key} aria-pressed={metric === key} onClick={() => setMetric(key)}>{name}</button>)}</div>
    </header>
    <div className="matrix">
      <span className="row-key">机型 / 敌军难度</span>
      {stages.map((level, i) => <b key={level} data-level={level}><i>{'▰'.repeat(i + 1)}</i>{levels[level]}</b>)}
      {aircraft.map(({ type, label, hp, repairInterval }, row) =>
        <div key={type} className="matrix-row">
          <div className="plane"><AircraftPreview type={type}/><span>{label}<small>{hp} 格 · {repairInterval} 秒/格</small></span></div>
          {stages.map((level, i) => {
            const r = cells[row * 3 + i]
            return <button key={level} data-level={level} disabled={!r} aria-pressed={type === selected.type && level === selected.level}
              aria-label={label + ' · ' + levels[level] + (r ? ' · ' + metrics[metric] + ' ' + display(r, metric) : ' · 等待试飞')}
              onClick={() => choose({ type, level })}>
              <strong>{r ? display(r, metric) : '－'}</strong>
              <span className="bar"><i style={{ width: (r ? r[metric] / maximum * 100 : 0) + '%' }}/></span>
              <small>{!r ? '等待试飞' : metric === 'survival' ? r.survived + ' / ' + r.count + ' 存活' : '存活率 ' + pct(r.survival)}</small>
            </button>
          })}
        </div>)}
    </div>
    <div className="explainer">选择任一格查看试飞记录。存活率按时限结束时仍在飞行的架次计算。</div>
  </section>
}

export function PairSelection({ results, pairs, index, onChange }) {
  if (pairs.length < 2) return null
  const varyTactics = pairs.some(p => p.ai !== pairs[0].ai)
  return <section className="lab-box pair-list">
    <header><h2><PixelIcon name={varyTactics ? 'training' : 'lock'} scale={1}/>{varyTactics ? '战术对照' : '截击机锁定对照'}</h2><small>全部机型的存活率</small></header>
    <div><b>{varyTactics ? '战术方案' : '截击机锁定'}</b>{stages.map(key => <b key={key} data-level={key}>{levels[key]}</b>)}</div>
    {pairs.map((pair, i) => <button key={i} aria-pressed={i === index} onClick={() => onChange(i)}>
      <span>{varyTactics ? tactics[pair.ai ?? 'current'] : pair.interceptor.toFixed(2) + ' 秒'}</span>
      {stages.map(level => {
        const r = summarize(results, pair, null, level)
        return <span key={level}>{r ? pct(r.survival) : '－'}</span>
      })}
    </button>)}
  </section>
}

function Group({ group, stats, onRound, round }) {
  const totals = new Map()
  for (const r of group) for (const a of r.rewards) totals.set(a.id, (totals.get(a.id) ?? 0) + 1)
  const top = [...totals].sort((a, b) => b[1] - a[1]).slice(0, 4)
  return <>
    <div className="stats">
      {[[fmt(stats.seconds) + ' 秒','平均存活'],[fmt(stats.kills),'场均击落'],[fmt(stats.rewards),'场均奖励'],[fmt(stats.evades),'场均闪避']].map(([v, label]) =>
        <span key={label}>{label}<b>{v}</b></span>)}
    </div>
    {stats.fireRate != null && <div className="stats rates">
      {[[stats.fireRate, '敌方导弹'], [stats.incomingRate, '瞄准本机'], [stats.gunRate, '敌方炮弹'], [stats.damageRate, '损失生命']].map(([v, label]) =>
        <span key={label}>{label}<b>{fmt(v)} / 分</b></span>)}
    </div>}
    <div className="section-key">击落来源 · 每局平均</div>
    <div className="distribution">
      {[[stats.cannonKills,'机炮'], [stats.missileKills,'导弹'], [stats.allyKills,'友军'], [stats.bonusKills,'奖励']].map(([v, label]) =>
        <span key={label} style={{ '--pct': (stats.kills ? v / stats.kills * 100 : 0) + '%' }}>{label} {fmt(v)}</span>)}
    </div>
    <div className="section-key">常见奖励 · 共 {group.length} 局</div>
    <div className="awards">
      {top.map(([id, count]) => <span key={id}><PixelIcon name={id} scale={1}/>{effects[id].name} × {count}</span>)}
      {!top.length && <small>本组尚未获得奖励</small>}
    </div>
    <div className="section-key">逐局记录 · {onRound ? '选择一行回放' : '停止或完成试飞后可回放'}</div>
    <div className="log-row log-head"><span>局次</span><span>存活</span><span>击落</span><span>奖励</span><span>等级</span><span>经验</span><span>结局</span></div>
    <div className="log">
      {group.map(r =>
        <button key={r.round} disabled={!onRound} className="log-row" onClick={() => onRound(r.round)} aria-pressed={round === r.round}>
          <span>{String(r.round).padStart(2, '0')}</span><span>{fmt(r.seconds)} 秒</span><span>{r.kills}</span><span>{r.rewards.length}</span><span>{r.rank}</span><span>{r.xp}</span>
          <span className={r.cause === 'survived' ? 'safe' : 'loss'}>{causes[r.cause]}</span>
        </button>)}
    </div>
  </>
}

export function Detail({ pair, selected, results, round, onRound }) {
  const { type, level } = selected
  const group = results.filter(r => r.type === type && r.level === level && samePair(r.pair, pair))
  const stats = summarize(group, pair, type, level)
  return <section className="lab-box detail">
    <header><h2><PixelIcon name="medal"/>{byType[type].label} <b data-level={level}>{levels[level]}</b></h2>
      <small>{stats ? stats.survived + ' / ' + stats.count + ' 存活' : '等待试飞'}</small>
    </header>
    {stats ? <Group group={group} stats={stats} round={round} onRound={onRound}/> :
      <p className="empty">完成试飞后显示击落来源、随机奖励和逐局记录</p>}
  </section>
}
