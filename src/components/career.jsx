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
      <span><PixelIcon name={perkIcon(key, type)} scale={1} />{perkName(key, type)} {tiers[career.levels[key]]}</span>
    </div>
  )
}

export function CareerSummary({ career, command, model }) {
  const { rank, levels, xp, next } = career
  return (
    <section className="career-summary" aria-label="军衔与被动">
      <div>
        <Insignia rank={rank} />{ranks[rank]}
        <span>{xp} / {next} XP</span>
      </div>
      {command.type && <p>敌方长机 · {ranks[command.rank]}<span>{command.xp} / {command.next} XP</span></p>}
      {rank > 0 && (
        <ul>{Object.entries(levels).map(([key, tier]) => (
          <li key={key}><PixelIcon name={perkIcon(key, model)} scale={1} />{perkName(key, model)} <b>{tiers[tier]}</b></li>
        ))}</ul>
      )}
    </section>
  )
}
