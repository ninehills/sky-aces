import { useState } from 'react'
import { aircraft, byType } from '../lib/aircraft.js'
import { AircraftPreview } from '../components/aircraft-counter.jsx'
import { PixelIcon } from '../components/pixel-icon.jsx'
import { terrains, optionLabels } from '../controls.js'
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

export function TerrainSummary({ results, pair, region, select }) {
  const flights = results.filter(r => samePair(r.pair, pair))
  return <div className="terrain-summary lab-box">
    <label>统计范围
      <select value={region} onChange={e => select(e.target.value)}>
        <option value="">全部地形</option>
        {terrains.map(id => <option key={id} value={id}>{optionLabels[id]}</option>)}
      </select>
    </label>
    <span>当前方案 · {flights.length} 局</span>
    {stages.map(level => {
      const group = flights.filter(r => r.level === level)
      const wins = group.filter(r => r.cause === 'victory').length
      return <span key={level}>{levels[level]}<b data-level={level}>{group.length ? pct(wins / group.length) : '－'}</b></span>
    })}
    <small>{region ? '导出保留全部地形' : '同轮共用地形和种子'}</small>
  </div>
}

export function Results({ results, pair, selected, choose, duration }) {
  const dragon = pair.scenario === 'zhulong'
  const battle = dragon || pair.scenario === 'carrier'
  const values = { ...stock, ...pair.changes }
  const metrics = dragon ? { survival: '胜率', deaths: '阵亡', seconds:'用时', nodes:'部件', beamEvades:'避开主炮', bombDamage:'轰炸伤害' } : { survival: battle ? '胜率' : '存活率', kills: '击落', seconds: '用时', rewards: '奖励', rolls: '手动翻滚', refused: '体力不足' }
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
    <div className="explainer">{dragon ? '胜率按时限内摧毁烛龙核心的局数计算，弹射后保留部件损伤。' : battle ? '胜率按限时内击沉母舰的局数计算。' : '存活率按时限结束时仍在飞行的局数计算。'}其余指标为每局平均值。</div>
  </section>
}

export function PairSelection({ results, pairs, type, index, onChange }) {
  if (pairs.length < 2) return null
  const varyTactics = pairs.some(p => p.ai !== pairs[0].ai)
  const rolled = pairs[0].variant === 'old'
  const variant = !!pairs[0].variant
  const title = pairs[0].variant === 'cannons' ? '无人机导弹对照' : rolled ? '翻滚次数对照' : variant ? '默认与自定' : varyTactics ? '战术对照' : '截击机锁定对照'
  const label = p => rolled ? counts({ ...stock, ...p.changes }) : variant ? variants[p.variant] :
    varyTactics ? tactics[p.ai ?? 'current'] : p.interceptor.toFixed(2) + ' 秒'
  return <section className="lab-box pair-list">
    <header><h2><PixelIcon name={variant ? 'stamina' : varyTactics ? 'training' : 'lock'} scale={1}/>{title}</h2>
      <small>{byType[type].label} · {pairs[0].scenario ? '胜率' : '存活率'}</small></header>
    <div><b>{rolled ? '截 / 战 / 轰' : '方案'}</b>{stages.map(key => <b key={key} data-level={key}>{levels[key]}</b>)}</div>
    {pairs.map((pair, i) => <button key={i} aria-pressed={i === index} onClick={() => onChange(i)}>
      <span>{label(pair)}</span>
      {stages.map(level => {
        const r = summarize(results, pair, type, level)
        return <span key={level}>{r ? pct(r.survival) : '－'}</span>
      })}
    </button>)}
  </section>
}

const pageLength = 25
const success = r => r.cause === 'survived' || r.cause === 'victory'

function FlightLog({ group, battle, onRound, round }) {
  const dragon = group[0].pair.scenario === 'zhulong'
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
    <div className="log-row log-head"><span>局次</span><span>用时</span><span>{dragon ? '核心' : '击落'}</span><span>{dragon ? '避开主炮' : '奖励'}</span><span>{battle ? '阵亡' : '等级'}</span><span>{dragon ? '部件' : battle ? '节点' : '经验'}</span><span>结局</span></div>
    <div className="log" key={page + '/' + failed}>
      {rows.slice(first, first + pageLength).map(r =>
        <button key={r.round} disabled={!onRound} className="log-row" onClick={() => onRound(r.round)} aria-pressed={round === r.round}>
          <span>{String(r.round).padStart(2, '0')}</span><span>{fmt(r.seconds)} 秒</span><span>{dragon ? Math.ceil(r.dragonHp) : r.kills}</span><span>{dragon ? r.beamEvades : r.rewards.length}</span><span>{battle ? r.deaths : r.rank}</span><span>{battle ? r.nodes : r.xp}</span>
          <span className={success(r) ? 'safe' : 'loss'}>{causes[r.cause]}</span>
        </button>)}
    </div>
  </>
}

function GroundDetail({ group, stats, onRound, round }) {
  const losses = group.flatMap(r => r.lost)
  const tally = {}
  for (const { cause } of losses) tally[cause] = (tally[cause] || 0) + 1
  const breakdown = Object.entries(tally).sort((a,b) => b[1]-a[1])
  const rows = [
    [[fmt(stats.seconds)+' 秒','用时'],[pct(stats.clean),'首命通关率'],[fmt(stats.deaths),'阵亡'],[fmt(stats.nodes),'摧毁部件']],
    [[fmt(stats.samShots),'防空导弹'],[fmt(stats.salvos),'齐射波次'],[fmt(stats.evades),'成功闪避'],[fmt(stats.refused),'体力不足']],
    [[fmt(stats.beamHits),'主炮受击'],[fmt(stats.sweepHits),'肩炮受击'],[fmt(stats.beamEvades),'避开主炮'],[fmt(stats.hpLeft),'核心剩余耐久']],
  ]
  if (group[0].type === 'bomber') rows.push([[fmt(stats.bombs),'投弹'],[fmt(stats.bombHits),'命中'],[fmt(stats.bombDamage),'轰炸伤害'],[fmt(stats.interruptions),'打断蓄力']])
  else rows.push([[fmt(stats.launched),'发射导弹'],[fmt(stats.beamShots),'主炮发射'],[fmt(stats.interruptions),'打断蓄力'],[fmt(stats.rolls),'手动翻滚']])
  return <>
    <div className="section-key">烛龙专项 · 每局平均</div>
    {rows.map(row => <div className="stats rates" key={row[0][1]}>
      {row.map(([v, label]) => <span key={label}>{label}<b>{v}</b></span>)}
    </div>)}
    <div className="section-key">阵亡原因 · 共 {losses.length} 次</div>
    <div className="distribution">
      {breakdown.map(([cause, n]) =>
        <span key={cause} style={{ '--pct': n / losses.length * 100 + '%' }}>{causes[cause]} {n}</span>)}
      {!losses.length && <small>无阵亡</small>}
    </div>
    <FlightLog group={group} battle onRound={onRound} round={round}/>
  </>
}

function Group({ group, stats, onRound, round }) {
  const dragon = group[0].pair.scenario === 'zhulong'
  const battle = dragon || group[0].pair.scenario === 'carrier'
  if (dragon) return <GroundDetail group={group} stats={stats} round={round} onRound={onRound}/>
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
      <small>{stats ? stats.survived + ' / ' + stats.count + (pair.scenario ? ' 获胜' : ' 存活') : '等待试飞'}</small>
    </header>
    {stats ? <Group key={type + level} group={group} stats={stats} round={round} onRound={onRound}/> :
      <p className="empty">当前机型和难度暂无试飞记录</p>}
  </section>
}
