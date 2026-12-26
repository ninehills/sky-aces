import { useState } from 'react'
import { aircraft, byType } from '../lib/aircraft.js'
import { AircraftPreview } from '../components/aircraft-counter.jsx'
import { PixelIcon } from '../components/pixel-icon.jsx'
import { levels, samePair, summarize, tactics, variants } from './series.js'
import { counts, stock } from './tuning.js'
import { causes, effects } from './export.js'

const stages = Object.keys(levels)
const fmt = n => n.toFixed(1)
const pct = n => Math.round(n * 1000) / 10 + '%'
function Plane({ type, values }) {
  const v = key => values[type + '_' + key]
  return <div className="plane"><AircraftPreview type={type}/><span>{byType[type].label}
    <small>{v('hp')} 格 · {values.autoRepair === 'on' ? v('repairInterval') + ' 秒/格' : '不回血'}</small>
    <small>基础翻滚 {v('roll')} 次</small>
  </span></div>
}
const display = (r, metric) => metric === 'survival' ? pct(r.survival) : fmt(r[metric]) + (metric === 'seconds' ? ' 秒' : '')

export function Results({ results, pair, selected, choose, duration }) {
  const battle = pair.scenario === 'carrier'
  const values = { ...stock, ...pair.changes }
  const metrics = { survival: battle ? '胜率' : '存活率', kills: '击落', seconds: '用时', rewards: '奖励', rolls: '手动翻滚', refused: '体力不足' }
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
      {aircraft.map(({ type, label }, row) =>
        <div key={type} className="matrix-row">
          <Plane type={type} values={values}/>
          {stages.map((level, i) => {
            const r = cells[row * 3 + i]
            return <button key={level} data-level={level} disabled={!r} aria-pressed={type === selected.type && level === selected.level}
              aria-label={label + ' · ' + levels[level] + (r ? ' · ' + metrics[metric] + ' ' + display(r, metric) : ' · 等待试飞')}
              onClick={() => choose({ type, level })}>
              <strong>{r ? display(r, metric) : '－'}</strong>
              <span className="bar"><i style={{ width: (r ? r[metric] / maximum * 100 : 0) + '%' }}/></span>
              <small>{!r ? '等待试飞' : metric === 'survival' ? r.survived + ' / ' + r.count + (battle ? ' 获胜' : ' 存活') : metrics.survival + ' ' + pct(r.survival)}</small>
            </button>
          })}
        </div>)}
    </div>
    <div className="explainer">{battle ? '胜率按限时内击沉母舰的局数计算。' : '存活率按时限结束时仍在飞行的局数计算。'}其余指标为每局平均值。</div>
  </section>
}

export function PairSelection({ results, pairs, index, onChange }) {
  if (pairs.length < 2) return null
  const varyTactics = pairs.some(p => p.ai !== pairs[0].ai)
  const rolled = pairs[0].variant === 'old'
  const variant = !!pairs[0].variant
  const title = pairs[0].variant === 'cannons' ? '无人机导弹对照' : rolled ? '翻滚次数对照' : variant ? '默认与自定' : varyTactics ? '战术对照' : '截击机锁定对照'
  const label = p => rolled ? counts({ ...stock, ...p.changes }) : variant ? variants[p.variant] :
    varyTactics ? tactics[p.ai ?? 'current'] : p.interceptor.toFixed(2) + ' 秒'
  return <section className="lab-box pair-list">
    <header><h2><PixelIcon name={variant ? 'stamina' : varyTactics ? 'training' : 'lock'} scale={1}/>{title}</h2>
      <small>所选机型的{pairs[0].scenario === 'carrier' ? '胜率' : '存活率'}</small></header>
    <div><b>{rolled ? '截 / 战 / 轰' : '方案'}</b>{stages.map(key => <b key={key} data-level={key}>{levels[key]}</b>)}</div>
    {pairs.map((pair, i) => <button key={i} aria-pressed={i === index} onClick={() => onChange(i)}>
      <span>{label(pair)}</span>
      {stages.map(level => {
        const r = summarize(results, pair, null, level)
        return <span key={level}>{r ? pct(r.survival) : '－'}</span>
      })}
    </button>)}
  </section>
}

const pageLength = 25
const success = r => r.cause === 'survived' || r.cause === 'victory'

function FlightLog({ group, battle, onRound, round }) {
  const [page, setPage] = useState(0)
  const [failed, setFailed] = useState(false)
  const failures = group.filter(r => !success(r))
  const rows = failed ? failures : group
  const pages = Math.ceil(rows.length / pageLength)
  const first = page * pageLength
  return <>
    <div className="section-key">逐局记录 · {onRound ? '选择一行回放' : '停止或完成试飞后可回放'}</div>
    <div className="tabs log-controls">
      <button aria-pressed={failed} disabled={!failures.length} onClick={() => {
        setFailed(!failed)
        setPage(0)
      }}>{battle ? '未通关' : '未存活'} {failures.length} 局</button>
      <button disabled={!page} onClick={() => setPage(page - 1)}>上一页</button>
      <span>{page + 1} / {pages}</span>
      <button disabled={page + 1 >= pages} onClick={() => setPage(page + 1)}>下一页</button>
    </div>
    <div className="log-row log-head"><span>局次</span><span>用时</span><span>击落</span><span>奖励</span><span>{battle ? '阵亡' : '等级'}</span><span>{battle ? '节点' : '经验'}</span><span>结局</span></div>
    <div className="log" key={page + '/' + failed}>
      {rows.slice(first, first + pageLength).map(r =>
        <button key={r.round} disabled={!onRound} className="log-row" onClick={() => onRound(r.round)} aria-pressed={round === r.round}>
          <span>{String(r.round).padStart(2, '0')}</span><span>{fmt(r.seconds)} 秒</span><span>{r.kills}</span><span>{r.rewards.length}</span><span>{battle ? r.deaths : r.rank}</span><span>{battle ? r.nodes : r.xp}</span>
          <span className={success(r) ? 'safe' : 'loss'}>{causes[r.cause]}</span>
        </button>)}
    </div>
  </>
}

function Group({ group, stats, onRound, round }) {
  const battle = group[0].pair.scenario === 'carrier'
  const totals = new Map()
  for (const r of group) for (const a of r.rewards) totals.set(a.id, (totals.get(a.id) ?? 0) + 1)
  const top = [...totals].sort((a, b) => b[1] - a[1]).slice(0, 4)
  return <>
    <div className="stats">
      {[[fmt(stats.seconds) + ' 秒','平均用时'],[fmt(stats.kills),'场均击落'],[fmt(stats.rewards),'场均奖励'],[fmt(stats.evades),'场均闪避']].map(([v, label]) =>
        <span key={label}>{label}<b>{v}</b></span>)}
    </div>
    {stats.fireRate != null && <div className="stats rates">
      {[[stats.fireRate, '敌方导弹'], [stats.incomingRate, '瞄准本机'], [stats.gunRate, '敌方炮弹'], [stats.damageRate, '损失生命']].map(([v, label]) =>
        <span key={label}>{label}<b>{fmt(v)} / 分</b></span>)}
    </div>}
    <div className="stats rates">
      {[[stats.rolls, '手动翻滚'], [stats.autoRolls, '自动翻滚'], [stats.refused, '体力不足'],
        battle ? [stats.nodes, '摧毁节点'] : [stats.launched, '发射导弹']].map(([v, label]) =>
        <span key={label}>{label}<b>{fmt(v)} / 局</b></span>)}
    </div>
    {battle && <div className="stats rates">
      {[[pct(stats.clean), '首命通关率'], [fmt(stats.deaths), '场均阵亡'], [fmt(stats.droneShots), '无人机导弹'],
        [fmt(stats.samShots), '防空导弹']].map(([v, label]) =>
        <span key={label}>{label}<b>{v}</b></span>)}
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
    <FlightLog group={group} battle={battle} onRound={onRound} round={round}/>
  </>
}

export function Detail({ pair, selected, results, round, onRound }) {
  const { type, level } = selected
  const group = results.filter(r => r.type === type && r.level === level && samePair(r.pair, pair))
  const stats = summarize(group, pair, type, level)
  return <section className="lab-box detail">
    <header><h2><PixelIcon name="medal"/>{byType[type].label} <b data-level={level}>{levels[level]}</b></h2>
      <small>{stats ? stats.survived + ' / ' + stats.count + (pair.scenario === 'carrier' ? ' 获胜' : ' 存活') : '等待试飞'}</small>
    </header>
    {stats ? <Group key={type + level} group={group} stats={stats} round={round} onRound={onRound}/> :
      <p className="empty">完成试飞后显示击落来源、随机奖励和逐局记录</p>}
  </section>
}
