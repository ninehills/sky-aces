import { ranks, MAX_RANK } from '../lib/career.js'
import { perkIcon, perkName, tiers } from '../lib/perks.js'
import { Insignia } from './insignia.jsx'
import { PixelIcon } from './pixel-icon.jsx'

function Cooldown({ id, seconds }) {
  return (
    <span className="passive-time" data-ready={!seconds} aria-label={perkName(id) + (seconds ? '冷却 ' + seconds + ' 秒' : '就绪')}>
      <PixelIcon name={perkIcon(id)} scale={1} />{seconds ? seconds + 's' : '就绪'}
    </span>
  )
}

export function MatchReadout({ score }) {
  return (
    <div className="match-readout pixel-box" data-last={score.lives === 1}>
      <span aria-label={`剩余 ${score.lives} 条命`} title="剩余命数">
        <PixelIcon name="life" scale={1} />×{score.lives}
      </span>
      <b aria-label={`本局积分 ${score.points}`} title="本局积分">
        <PixelIcon name="trophy" scale={1} />{score.points}
      </b>
    </div>
  )
}

export function RankMeter({ career }) {
  const { rank, xp, levels, current, next, roll, heal } = career
  const progress = Math.min(xp - current, next - current), goal = next - current
  return (
    <div className="rank-meter pixel-box">
      <Insignia rank={rank} />
      <b>{ranks[rank]}</b>
      {rank < MAX_RANK ? (
        <>
          <span className="xp-track" role="progressbar" aria-label="晋升经验" aria-valuemin="0" aria-valuemax={goal} aria-valuenow={progress}>
            <i key={xp} style={{ width: progress * 100 / goal + '%' }} />
          </span>
          <span>{progress}/{goal} XP</span>
        </>
      ) : <span>最高军衔</span>}
      {!!levels.roll && <Cooldown id="roll" seconds={roll} />}
      {!!levels.recovery && <Cooldown id="recovery" seconds={heal} />}
    </div>
  )
}

export function PromotionNotice({ career, type }) {
  const key = career.last
  return (
    <div className="promotion-notice pixel-box" role="status">
      <Insignia rank={career.rank} /> {ranks[career.rank]}
      <span><PixelIcon name={perkIcon(key, type)} scale={1} />{perkName(key, type)} {key === 'life' ? '+1 条命' : tiers[career.levels[key]]}</span>
    </div>
  )
}

export function CareerSummary({ career, command, model, match }) {
  const { rank, levels, xp, next } = career
  return (
    <section className="career-summary" aria-label="军衔与被动">
      <div>
        <Insignia rank={rank} />{ranks[rank]}
        <span>{xp} / {next} XP</span>
      </div>
      <div className="round-totals">
        剩余 {match.lives} 条命<span>本局 {match.total} 架　{match.points} 分</span>
      </div>
      {match.finale && match.boss === 'zhulong' && <p>最终战 · 烛龙<span>已摧毁 {match.nodes} / 6 个部件</span></p>}
      {match.finale && match.boss !== 'zhulong' && <p>最终战 · 空中母舰<span>已摧毁 {match.nodes} / 5 个节点</span></p>}
      {!match.finale && command.type && <p>长机 · {ranks[command.rank]}　{command.xp}/{command.next} XP<span>上将 {command.generals}/{command.count}</span></p>}
      {Object.keys(levels).length > 0 && (
        <ul>{Object.entries(levels).map(([key, tier]) => (
          <li key={key}><PixelIcon name={perkIcon(key, model)} scale={1} />{perkName(key, model)} <b>{tiers[tier]}</b></li>
        ))}</ul>
      )}
    </section>
  )
}
