import { buttonName, PadKey, useInput } from './input.jsx'
import { byType } from '../lib/aircraft.js'
import { RewardDisplay } from './reward-display.jsx'
import { PixelIcon } from './pixel-icon.jsx'
import { MAX_STAMINA } from '../lib/eject/roll.js'
import { COMBO_WINDOW } from '../lib/eject/score.js'

const stuntNames = { back: '后空翻', front: '前空翻', rollRight: '右滚转', rollLeft: '左滚转' }

export function AmmoReadout({ ammo, missile }) {
  if (missile && !ammo.hasRails) {
    const loading = ammo.bombTime > 0
    return <span className="bomb-count" data-ready={!loading && ammo.inRange} aria-label={loading ? '炸弹装填中' : '五枚炸弹就绪'}>
      <span className="magazine"><i style={{ width: (loading ? ammo.bombLoad * 100 : 100) + '%' }} /></span>
      <b>{loading ? ammo.bombTime.toFixed(1) + 's' : '×5'}</b>
    </span>
  }
  const max = missile ? ammo.missilesMax : ammo.roundsMax
  const count = missile ? ammo.missiles : ammo.rounds
  const loading = missile ? ammo.missileLoad : ammo.gunLoad
  const text = max ? String(count).padStart(missile ? 2 : 3, '0') : '∞'
  return (
    <span className="ammo-count" data-low={max > 0 && count <= max * 0.15}>
      {loading ? (
        <span className="magazine" aria-label="装填中">
          <i style={{ width: Math.round(loading * 100) + '%' }} />
        </span>
      ) : missile && max > 0 && max <= 8 ? (
        <span className="rails" aria-label={count + ' 枚导弹'}>
          {Array.from({ length: max }, (_, i) => <i key={i} data-filled={i < count} />)}
        </span>
      ) : text}
    </span>
  )
}

export function BoostReadout({ ammo }) {
  if (ammo.boostFree) return <span className="boost-free" aria-label="无限加力">∞</span>
  if (!ammo.boostLevel) return <span className="boost-empty" role="status">松开恢复</span>
  return (
    <span className="boost-track" data-on={ammo.boosting} data-low={ammo.boostLevel <= 3}
      role="meter" aria-label="加力余量" aria-valuenow={ammo.boostLevel} aria-valuemin="0" aria-valuemax="12">
      <i style={{ width: ammo.boostLevel / 12 * 100 + '%' }} />
    </span>
  )
}

export function RollReadout({ ammo }) {
  const { stamina, staminaMax, cost, rolls, denied } = ammo
  const slots = staminaMax / cost
  return (
    <span className="roll-meter" data-low={!rolls} data-denied={denied} role="meter" aria-label="翻滚体力"
      aria-valuenow={stamina} aria-valuemin={0} aria-valuemax={staminaMax}
      aria-valuetext={denied ? '体力不足' : '可翻滚 ' + rolls + ' 次'}>
      {Array.from({ length: Math.ceil(slots) }, (_, i) => {
        const size = Math.min(1, slots - i)
        const fill = Math.max(0, Math.min(1, (stamina / cost - i) / size))
        return <i key={i} data-extra={i * cost >= MAX_STAMINA} style={{ flexGrow: size }}>
          <b data-ready={i < rolls} style={{ width: (fill * 100) + '%' }} />
        </i>
      })}
      <em>{rolls}</em>
      {denied && <strong role="status">体力不足</strong>}
    </span>
  )
}

function BombResult({ ammo }) {
  const { bombResult, bombEta } = ammo
  if (ammo.hasRails || (!bombResult && !bombEta)) return null
  const message = bombResult
    ? bombResult.hits ? '命中 ' + bombResult.hits + '/5　伤害 ' + bombResult.damage : '本轮未命中'
    : '炸弹落地　' + bombEta.toFixed(1) + 's'
  return <div className="bomb-result pixel-box" data-hit={!!bombResult?.hits} role="status">
    <PixelIcon name="bomb" scale={1}/>{message}
  </div>
}

export function CombatDisplay({ transmission, note, step, rewards, weapons, intel, score, hull, buttons, ammo }) {
  const model = byType[ammo.type]
  const { device, pad } = useInput()
  const counter = pad ? '按 ' + buttonName(device, 1) + ' 发射导弹，触发三连反击' : '立即发射导弹，触发三连反击'
  return (
    <>
      {transmission && weapons && !step && (
        <div className="wing-call pixel-box" role="status">
          <PixelIcon name="radio" /><b>{transmission.unit}</b>{transmission.text}
        </div>
      )}
      {note && (
        <div key={note.n} style={{ visibility: score.banner ? 'hidden' : undefined }} className="flight-note" data-stunt={!!note.stunt} data-training={!!step} aria-live="polite">
          {note.stunt ? (
            <strong className="stunt-name pixel-box">
              <PixelIcon name="loop" />{stuntNames[note.stunt]} <span>360°</span>
            </strong>
          ) : <strong>{note.text}</strong>}
          {note.counter && <p>{counter}</p>}
          {note.sub && <p>{note.sub}</p>}
        </div>
      )}
      {weapons && (
        <div className="flight-status pixel-box" data-worn={hull[0] <= hull[1] * 0.55} data-low={hull[0] <= Math.max(2, Math.ceil(hull[1] * 0.28))}>
          <span className="model-label">{model.label}</span>
          <span className="hp-gauge" aria-label={`生命 ${hull[0]} / ${hull[1]}`}>
            <PixelIcon name="hull" />
            <span className="hp-ticks">
              {Array.from({ length: hull[1] }, (_, i) => (
                <i key={i} data-filled={i < hull[0]} style={i === hull[0] ? { '--repair': hull[2] + 'px' } : undefined} />
              ))}
            </span>
            {hull[0]}
          </span>
          <span className="kill-count" aria-live="polite" aria-label={'击落 ' + score.total + ' 架'}>
            <PixelIcon name="kills" />{String(score.total).padStart(2, '0')}
          </span>
          {score.chain > 1 && (
            <span className="combo" key={score.total} style={{ '--window': COMBO_WINDOW + 's' }}>
              {score.chain} 连杀
            </span>
          )}
        </div>
      )}
      {(rewards || score.banner) && weapons && !intel && !step && <RewardDisplay hud={rewards} score={score} />}
      {weapons && !score.banner && <BombResult ammo={ammo}/>}
      {!buttons && (
        <div className="ordnance pixel-box">
          {weapons && <span><PadKey index={2} /><PixelIcon name="gun" />{ammo.hasRails ? '机炮' : '前炮 ×3'} <AmmoReadout ammo={ammo} missile={false} /></span>}
          {weapons && (ammo.hasRails
            ? <span><PadKey index={1} /><PixelIcon name="missiles" scale={1} />导弹 <AmmoReadout ammo={ammo} missile /></span>
            : <span className="bomb-trigger" data-ready={ammo.inRange && !ammo.bombTime}>
                {pad ? <PadKey index={1} /> : <kbd>右键</kbd>}<PixelIcon name="bomb" scale={1} />
                {ammo.inRange && !ammo.bombTime ? '可投弹' : '投弹'} <AmmoReadout ammo={ammo} missile />
              </span>)}
          {weapons && ammo.focused && <span className="aiming">精瞄</span>}
          <span className="boost-slot"><PadKey index={7} /><PixelIcon name="boost" scale={1} /><span>加力</span><BoostReadout ammo={ammo} /></span>
          <span className="roll-slot"><PadKey index={0} /><PixelIcon name="agility" scale={1} /><span>翻滚</span><RollReadout ammo={ammo} /></span>
        </div>
      )}
    </>
  )
}
