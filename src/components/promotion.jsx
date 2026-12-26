import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { MAX_ENEMIES, MAX_RANK, PROTECTION, ranks } from '../lib/career.js'
import { modifiers, perkName, tiers, upgradedLoadout } from '../lib/perks.js'
import { MAX_STAMINA } from '../lib/eject/roll.js'
import { defensiveFire } from '../lib/gunnery.js'
import { initialRoster } from '../lib/aircraft.js'
import { PadKey, useControllerLayer, useInput } from './input.jsx'
import { PromotionCrest, Insignia } from './insignia.jsx'
import { PromotionSky } from './promotion-sky.jsx'
import { PerkArt } from './perk-art.jsx'
import { PixelIcon } from './pixel-icon.jsx'

const fmt = n => +n.toFixed(3)
const change = (a, b, unit) => `${fmt(a)} → ${fmt(b)}${unit ? ' ' + unit : ''}`
const percent = ratio => `${ratio > 1 ? '+' : ''}${Math.round((ratio - 1) * 100)}%`
const menuKeys = { ArrowLeft: -1, ArrowUp: -1, ArrowRight: 1, ArrowDown: 1 }
const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches

function compare(id, a, b) {
  const mods = b.mods
  const bomber = a.type === 'bomber'
  switch (id) {
    case 'rate': return [percent(mods.rate), change(a.gunRate, b.gunRate, bomber ? '轮/秒' : '发/秒')]
    case 'reload': return [percent(mods.reload), a.reload ? change(a.reload, b.reload, '秒') : '当前无需装填']
    case 'speed': return [percent(mods.speed), change(a.speed, b.speed, '米/秒')]
    case 'precision': return [percent(mods.spread), fmt(a.mods.spread * 100) + '% → ' + fmt(mods.spread * 100) + '% · 更集中']
    case 'turn': return [percent(mods.turn), '转向系数　' + change(a.agility, b.agility, '')]
    case 'boost': return [percent(mods.boost), a.boostSeconds ? change(a.boostSeconds, b.boostSeconds, '秒') : '当前加力不限时']
    case 'payload': {
      if (bomber) return ['+' + mods.payload + ' 发', '每轮 ' + change(defensiveFire.burst + a.mods.payload, defensiveFire.burst + mods.payload, '发')]
      return ['+' + mods.payload + ' 枚', a.missiles ? change(a.missiles, b.missiles, '枚导弹') : '当前挂载无限']
    }
    case 'lock': return bomber
      ? [percent(mods.tracking), '机尾、机腹跟踪提速']
      : [percent(mods.lock), change(a.lockTime, b.lockTime, '秒')]
    case 'hull': return [percent(mods.hull), '生命上限　' + change(a.hp, b.hp, '')]
    case 'stamina': return [percent(mods.staminaMax / MAX_STAMINA), '体力上限　' + change(a.mods.staminaMax, mods.staminaMax, '')]
    case 'roll': return [mods.roll + ' 秒', '冷却后自动躲避来弹']
    case 'recovery': return ['+1 生命', '亲自击落 · 冷却 ' + mods.recovery + ' 秒']
  }
}

function UpgradeCard({ id, tier, index, before, after, active, picked, select, accept, pad }) {
  const name = perkName(id, before.type)
  const [value, description] = compare(id, before, after)
  return (
    <button className="upgrade-card" type="button" data-active={active} data-picked={picked}
      aria-label={`${name} ${tiers[tier]}　${value}　${description}`}
      tabIndex={active ? 0 : -1}
      onPointerMove={event => { if (!active && event.pointerType === 'mouse') select(index) }}
      onFocus={() => select(index)} onClick={() => accept(index)}>
      <span className="upgrade-print">
        <span className="upgrade-plate"><PerkArt id={id} type={before.type} /></span>
        <span className="upgrade-label">{name}<b>{tiers[tier]}</b></span>
        <strong>{value}</strong>
        <span className="upgrade-description">{description}</span>
        <span className="upgrade-index">{pad && active ? <PadKey index={0} /> : index + 1}</span>
      </span>
    </button>
  )
}

export function Promotion({ rank, career, lives, type, params, noise, promote, pause }) {
  const { pad, device } = useInput()
  const [index, setIndex] = useState(0)
  const [picked, setPicked] = useState(-1)
  const pending = useRef(false)
  const readyAt = useRef(0)
  const rack = useRef(null)
  const keys = useRef(null)
  const options = career.options
  const count = options.length
  const moveBy = dir => select((index + dir + count) % count)
  const before = upgradedLoadout(type, params, modifiers(career.levels))
  const roster = initialRoster(params).length
  const reinforcements = roster > 0 && roster + rank <= MAX_ENEMIES
  function select(n) {
    if (pending.current || index === n) return
    noise.hover(n)
    setIndex(n)
  }
  function accept(n, shortcut = false) {
    if (pending.current || (!shortcut && performance.now() < readyAt.current)) return
    pending.current = true
    noise.unlock()
    noise.choose()
    setIndex(n)
    setPicked(n)
  }
  useEffect(() => {
    if (picked === -1) return
    const id = setTimeout(() => promote(options[picked]), reduced() ? 0 : 190)
    return () => clearTimeout(id)
  }, [picked, options, promote])
  useLayoutEffect(() => {
    // Roll and confirm share the same gamepad button. Ignore flight inputs until the cards appear.
    readyAt.current = performance.now() + (reduced() ? 0 : 480)
  }, [])
  useLayoutEffect(() => {
    rack.current.children[index].focus({ preventScroll: true })
  }, [index])
  useControllerLayer(frame => {
    if (pending.current) return
    if (frame.pressed(9)) return pause()
    if (frame.pressed(0)) return accept(index)
    if (frame.direction) moveBy(['left', 'up'].includes(frame.direction) ? -1 : 1)
  })
  keys.current = event => {
    if (event.altKey || event.metaKey || event.ctrlKey) return
    const code = event.code
    const number = /^(Digit|Numpad)[1234]$/.test(code) && Number(code.at(-1)) <= count
    const move = code === 'Tab' ? event.shiftKey ? -1 : 1 : menuKeys[code]
    if (!move && !number && !['Enter', 'NumpadEnter', 'Space'].includes(code)) return
    event.preventDefault()
    if (event.repeat || pending.current || code === 'Space') return
    if (move) return moveBy(move)
    accept(number ? Number(code.at(-1)) - 1 : index, true)
  }
  useEffect(() => {
    const key = event => keys.current(event)
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [])

  return (
    <div className="promotion" data-class={rank >= 8 ? 'general' : rank >= 4 ? 'field' : 'junior'}
      data-confirm={picked >= 0} data-flash={params.flash > 0} role="dialog" aria-modal="true" aria-labelledby="promotion-heading">
      <PromotionSky rank={rank} intensity={params.flash} />
      <div className="promotion-inner">
        <header className="promotion-head">
          <PromotionCrest rank={rank} />
          <h2 id="promotion-heading"><span>晋升</span>{ranks[rank]}</h2>
          <div className="promotion-grade">
            <span>{ranks[rank - 1]}</span>
            <i aria-hidden="true" />
            <Insignia rank={rank} />
            <span>{rank === MAX_RANK ? '最高军衔' : '等级 ' + rank + ' / ' + MAX_RANK}</span>
          </div>
        </header>
        <div className="promotion-instruction">{count === 4 ? '选择被动或增援' : '选择一项永久被动'}<span>{rank === MAX_RANK ? '最终战 · 空中母舰' : '弹射换机后保留'}</span></div>
        <div className="upgrade-rack" ref={rack}>
          {options.map((id, n) => {
            if (id === 'life') return (
              <button key={id} type="button" className="upgrade-card reserve-card" data-active={index === n}
                data-picked={picked === n} tabIndex={index === n ? 0 : -1}
                aria-label={`备用战机，增加 1 条命，剩余 ${lives} → ${lives + 1} 条，放弃本级被动`}
                onPointerMove={event => { if (event.pointerType === 'mouse') select(n) }}
                onFocus={() => select(n)} onClick={() => accept(n)}>
                <span className="reserve-print">
                  <span className="upgrade-index">{pad && index === n ? <PadKey index={0} /> : n + 1}</span>
                  <PixelIcon name="life" />备用战机 <strong>+1 条命</strong>
                  <span>剩余 {lives} → {lives + 1} 条</span>
                  <small>放弃本级被动</small>
                </span>
              </button>
            )
            const tier = (career.levels[id] || 0) + 1
            const after = upgradedLoadout(type, params, modifiers({ ...career.levels, [id]: tier }))
            return <UpgradeCard key={id} id={id} tier={tier} index={n} before={before} after={after}
              active={index === n} picked={picked === n} select={select} accept={accept} pad={pad} />
          })}
        </div>
        <div className="promotion-grants">
          <span><PixelIcon name="hull" />满血补弹</span>
          <span><PixelIcon name="immune" />无敌 {PROTECTION} 秒</span>
          {reinforcements && <span><PixelIcon name="kills" />敌机 +1</span>}
        </div>
        <div className="promotion-hint">
          {pad ? <>方向键选择　<PadKey index={0} /> 确认</> :
            device === 'touch' ? '轻触卡片确认' : <><kbd>1</kbd><kbd>2</kbd><kbd>3</kbd>{count === 4 && <kbd>4</kbd>} 直接选择　方向键切换　<kbd>Enter</kbd> 确认</>}
        </div>
      </div>
    </div>
  )
}
