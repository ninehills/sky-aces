import { rewards } from '../lib/rewards.js'

const symbols = {
  repair: 'M9 3h6v6h6v6h-6v6H9v-6H3V9h6Z',
  supply: 'M3 8h18v12H3zM6 8V4h12v4M3 13h18M10 12v3h4v-3',
  clear: 'M12 2l2.4 6.5L21 5l-3.6 6L22 15l-7 .5L12 22l-3-6.5L2 15l4.6-4L3 5l6.6 3.5ZM12 10v3',
  salvo: 'M10 14V6l2-3 2 3v8zm-7 3v-6l2-3 2 3v6zm14 0v-6l2-3 2 3v6zM12 17v3m-7 0v1m14-1v1',
  shock: 'M9 3 4 5v7l1 3 3 3m7-15 5 2v7l-1 3-4 4-3 2M14 3l-5 8h6l-5 10',
  shield: 'M12 2 4 5v7l2 4 6 5 6-5 2-4V5zM9 11h6m-3-3v6',
  immune: 'M12 3 4 6v6l2 4 6 5 6-5 2-4V6ZM8 11l3 3 5-6',
  regen: 'M20 9a8.5 8.5 0 1 0 0 6m0-11v5h-5M9 12h6m-3-3v6',
  armor: 'M3 4h18v6l-9 6-9-6zM3 15l9 6 9-6M7 8l5 3 5-3',
  rapid: 'M14 2 5 13h6l-1 9 9-12h-6Z',
  power: 'M8 17V9l4-6 4 6v8zM8 12h8M8 21h8M4 11v4m16-4v4',
  spread: 'M12 21V4M9 7l3-4 3 4M8 20 3 8m0 5V8l4 2m9 10 5-12m0 5V8l-4 2',
  precision: 'M20 12a8 8 0 1 1-16 0 8 8 0 1 1 16 0M12 2v5m0 10v5M2 12h5m10 0h5M12 12h.1',
  rounds: 'M12 12C8 5 3 6 3 12s5 7 9 0 9-6 9 0-5 7-9 0ZM8 3h8M8 21h8',
  missiles: 'M15 3h6v6L10 20l-6-6zM13 6H8l-5 5h5m10 0v5l-5 5v-5M3 21l3-3M15 9l1-1',
  reload: 'M4 10a8 8 0 0 1 14-4l2 3m0-5v5h-5M20 14A8 8 0 0 1 6 18l-2-3m0 5v-5h5',
  lock: 'M3 8V3h5m8 0h5v5M3 16v5h5m8 0h5v-5M12 7l5 5-5 5-5-5z',
  jam: 'M3 4l18 16M8 3a11 11 0 0 1 13 12M3 9a11 11 0 0 0 13 12M9 10a4 4 0 0 0 5 5m-1-7 3 3',
  speed: 'M3 7l5 5-5 5m6-10 5 5-5 5m6-10 5 5-5 5',
  agility: 'M4 13a8 8 0 1 1 8 8M4 7v6h6m1-2 5-3-2 6-3-3z',
}

function RewardIcon({ effect }) {
  return (
    <svg
      className="reward-icon"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinejoin="round"
      strokeLinecap="square"
      aria-hidden="true"
    >
      <path d={symbols[effect.id]} />
    </svg>
  )
}

export function RewardCatalog() {
  return (
    <details
      className="reward-catalog"
      onToggle={(event) => {
        if (event.currentTarget.open) event.currentTarget.closest('li').scrollIntoView({ block: 'start' })
      }}
    >
      <summary>查看 {rewards.length} 种效果</summary>
      <p>每次直接击落随机获得一种效果。同种效果刷新时间，不同效果可同时生效。清屏和奖励导弹的击落只计入战绩。</p>
      {rewards.map((effect) => (
        <div key={effect.id} data-group={effect.group}>
          <RewardIcon effect={effect} />
          <div>
            <b>{effect.name}</b>
            <small>{effect.detail}</small>
          </div>
          <span>{effect.seconds ? effect.seconds + ' 秒' : '即时'}</span>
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
        {items.map(({ effect, key, seconds }) => {
          const text = seconds ? seconds + 's' : '即时'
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
              <RewardIcon effect={effect} />
              {hp && <b>{hp}</b>}
              <span>{text}</span>
              {seconds > 0 && <i style={{ width: (100 * seconds) / effect.seconds + '%' }} />}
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
            <RewardIcon effect={notice.effect} />
          </div>
          <div>
            <div className="reward-title">
              <strong>{notice.effect.name}</strong>
              <span>
                {notice.refreshed ? '刷新 ' : ''}
                {notice.effect.seconds ? notice.effect.seconds + ' 秒' : '即时'}
              </span>
            </div>
            <p>{notice.effect.detail}</p>
          </div>
        </div>
      )}
    </div>
  )
}
