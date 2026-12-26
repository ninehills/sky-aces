import { rewards } from '../lib/rewards.js'
import { ranks } from '../lib/ai/ranks.js'
import { byType } from '../lib/aircraft.js'
import { SortieBreakdown, causes } from './sortie-breakdown.jsx'
import { PixelIcon } from './pixel-icon.jsx'

const duration = (effect) => effect.ally ? '至被击落' : effect.seconds ? effect.seconds + ' 秒' : '即时'

export function RewardCatalog() {
  return (
    <details
      className="reward-catalog"
      onToggle={(event) => {
        if (event.currentTarget.open) event.currentTarget.closest('li').scrollIntoView({ block: 'start' })
      }}
    >
      <summary>查看 {rewards.length} 种效果</summary>
      <p>直接击落敌机随机获得一种效果。同种限时效果刷新时间。每种友机最多一架，重复获得时满血重新入场。友机和奖励导弹的击落计入战绩，不再抽取奖励。</p>
      {rewards.map((effect) => (
        <div key={effect.id} data-group={effect.group}>
          <PixelIcon name={effect.id} className="reward-icon" />
          <div>
            <b>{effect.name}</b>
            <small>{effect.detail}</small>
          </div>
          <span>{duration(effect)}</span>
        </div>
      ))}
    </details>
  )
}

function Wings() {
  return (
    <svg className="victory-wing" width="56" height="32" viewBox="0 0 28 16" shapeRendering="crispEdges" aria-hidden="true">
      <path fill="#071123" d="M0 0h14v1h5v1h5v2h4v12h-9v-1h-4v-2h-4v-2H8V9H5V7H3V5H1V3H0z" />
      <path fill="currentColor" d="M2 1h11v1h6v1h4v2h4v3h-5V6H12V5H6V4H4V3H2zM8 7h10v1h3v2h6v2h-7v-1h-4v-1h-4V9h-2V8H8zM17 12h3v1h7v2h-7v-1h-3z" />
      <path fill="#fffee6" d="M2 1h11v1H2zM13 2h6v1h-6zM8 7h8v1H8zM17 12h3v1h-3z"/>
    </svg>
  )
}

function ScoreBanner({ banner, score }) {
  if (banner.id === 'debrief') return (
    <div className="debrief pixel-box" role="status">
      <div className="debrief-title">{byType[banner.type].label}　·　{causes[banner.cause]}</div>
      {banner.killer && <div className="debrief-enemy">击落者　{banner.killer.leader ? '长机 · ' + ranks[banner.killer.rank] : banner.killer.rank ? ranks[banner.killer.rank] : '敌机'} · {banner.killer.label || byType[banner.killer.type].label}</div>}
      <strong>击落 {banner.total} 架　{banner.points} 分</strong>
      <span>最高 {banner.best} 连杀　{banner.lives ? '剩余 ' + banner.lives + ' 条命' : '战机已耗尽'}</span>
      <SortieBreakdown report={banner} />
    </div>
  )
  return (
    <div className="score-banner" data-tier={banner.tier} data-call={banner.id} role="status">
      <Wings />
      <div className="score-title">
        <div>{banner.line}</div>
        <strong>{banner.title}</strong>
        <span>击落 {score.total} 架{score.chain > 1 && '　' + score.chain + ' 连杀'}　+{banner.gain} 分</span>
      </div>
      <Wings />
    </div>
  )
}

function RewardChip({ item, extra }) {
  const { effect, seconds, hp: health } = item
  const text = effect.ally ? health + '/' + byType[effect.ally].hp : seconds ? seconds + 's' : '即时'
  const hp = effect.id === 'shield' ? '+' + extra : ''
  const fraction = effect.ally ? health / byType[effect.ally].hp : seconds / effect.seconds
  return (
    <div className="reward-chip" role="listitem" data-group={effect.group} data-expiring={seconds > 0 && seconds <= 5}
      aria-label={[effect.name, text, hp].join(' ')} data-reward={effect.id}>
      <PixelIcon name={effect.id} className="reward-icon" />
      {hp && <b>{hp}</b>}
      <span>{text}</span>
      {(effect.ally || seconds > 0) && <i style={{ width: 100 * fraction + '%' }} />}
    </div>
  )
}

function RewardNotice({ notice }) {
  const { effect, refreshed } = notice
  const tag = effect.id === 'super' ? '隐藏奖励' : effect.ally && refreshed ? '满血重置' : (refreshed ? '刷新 ' : '') + duration(effect)
  return (
    <div className="reward-notice" data-group={effect.group} role="status" aria-live="polite">
      <div className="reward-medal">
        <PixelIcon name={effect.id} className="reward-icon" scale={2} />
      </div>
      <div>
        <div className="reward-title"><strong>{effect.name}</strong><span>{tag}</span></div>
        <p>{effect.detail}</p>
      </div>
    </div>
  )
}

export function RewardDisplay({ hud, score }) {
  const { notice, items, extra } = hud || {}
  return (
    <div className="reward-hud">
      {items?.length > 0 && (
        <div className="reward-rack" role="list" aria-label="击落奖励" data-dense={items.length > 5}>
          {items.map(item => <RewardChip key={item.key} item={item} extra={extra} />)}
        </div>
      )}
      <div className="battle-messages">
        {score.banner && <ScoreBanner key={score.banner.key} banner={score.banner} score={score} />}
        {notice && <RewardNotice key={'effect-' + notice.key} notice={notice} />}
      </div>
    </div>
  )
}
