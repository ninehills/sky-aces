import { rewards } from '../lib/rewards.js'
import { byType } from '../lib/aircraft.js'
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
      <p>直接击落敌机随机获得一种效果。同种限时效果刷新时间。每种友机最多一架，重复获得时满血重新入场。友机、清屏和奖励导弹的击落只计入战绩。</p>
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

export function RewardDisplay({ hud }) {
  const { notice, items, extra } = hud
  return (
    <div className="reward-hud">
      <div className="reward-rack" role="list" aria-label="击落奖励">
        {items.map(({ effect, key, seconds, hp: health }) => {
          const text = effect.ally ? health + '/' + byType[effect.ally].hp : seconds ? seconds + 's' : '即时'
          const hp = effect.id === 'shield' ? '+' + extra : ''
          return (
            <div
              className="reward-chip"
              key={key}
              role="listitem"
              data-group={effect.group}
              aria-label={[effect.name, text, hp].join(' ')}
              data-reward={effect.id}
            >
              <PixelIcon name={effect.id} className="reward-icon" />
              {hp && <b>{hp}</b>}
              <span>{text}</span>
              {seconds > 0 && <i style={{ width: (100 * seconds) / effect.seconds + '%' }} />}
              {effect.ally && <i style={{ width: (100 * health) / byType[effect.ally].hp + '%' }} />}
            </div>
          )
        })}
      </div>
      {notice && (
        <div
          key={notice.key}
          className="reward-notice"
          data-group={notice.effect.group}
          role="status"
          aria-live="polite"
        >
          <div className="reward-medal">
            <PixelIcon name={notice.effect.id} className="reward-icon" scale={3} />
          </div>
          <div>
            <div className="reward-title">
              <strong>{notice.effect.name}</strong>
              <span>
                {notice.effect.ally && notice.refreshed ? '满血重置' : (notice.refreshed ? '刷新 ' : '') + duration(notice.effect)}
              </span>
            </div>
            <p>{notice.effect.detail}</p>
          </div>
        </div>
      )}
    </div>
  )
}
