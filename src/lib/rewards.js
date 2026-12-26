import { byType } from './aircraft.js'

export const RAPID_RATE = 90
const EXTRA_HULL = 4
const REPAIR_INTERVAL = 2
const MIN_NOTICE = 0.9

export const rewards = [
  { id: 'repair', name: '紧急维修', detail: '立即恢复全部生命', seconds: 0, group: 'support' },
  { id: 'supply', name: '弹药补给', detail: '立即装满机炮和导弹', seconds: 0, group: 'support' },
  { id: 'salvo', name: '导弹齐射', detail: '免费发射导弹追击最多 3 架敌机', seconds: 0, group: 'attack' },
  { id: 'shock', name: '破甲冲击', detail: '其余敌机的剩余生命减半', seconds: 0, group: 'attack' },
  { id: 'shield', name: '临时装甲', detail: `获得 ${EXTRA_HULL} 点优先消耗的额外生命`, seconds: 40, group: 'support' },
  { id: 'immune', name: '短暂无敌', detail: '免疫敌方火力、雷击、碰撞和触地伤害', seconds: 30, group: 'support' },
  { id: 'regen', name: '持续维修', detail: `每 ${REPAIR_INTERVAL} 秒恢复 1 点生命`, seconds: 24, group: 'support' },
  { id: 'armor', name: '强化装甲', detail: '敌方机炮和导弹伤害减半', seconds: 30, group: 'support' },
  { id: 'rapid', name: '超高射速', detail: `每秒射击 ${RAPID_RATE} 次，不消耗机炮弹药`, seconds: 30, group: 'attack' },
  { id: 'power', name: '重型炮弹', detail: '机炮伤害翻倍', seconds: 24, group: 'attack' },
  { id: 'spread', name: '三向射击', detail: '每发炮弹额外向两侧各射出一发', seconds: 20, group: 'attack' },
  { id: 'precision', name: '精准射击', detail: '消除机炮的随机散布', seconds: 30, group: 'attack' },
  { id: 'rounds', name: '无限炮弹', detail: '机炮射击不消耗弹药', seconds: 24, group: 'attack' },
  { id: 'missiles', name: '无限导弹', detail: '发射导弹不消耗挂载量', seconds: 20, group: 'attack' },
  { id: 'reload', name: '快速装填', detail: '机炮和导弹装填速度变为 4 倍', seconds: 30, group: 'systems' },
  { id: 'lock', name: '瞬间锁定', detail: '准星指向敌机时立即锁定', seconds: 24, group: 'systems' },
  { id: 'jam', name: '电子干扰', detail: '清除来袭火力并使敌机停火', seconds: 16, group: 'systems' },
  { id: 'speed', name: '引擎增压', detail: '飞行速度提高 35%', seconds: 24, group: 'systems' },
  { id: 'afterburn', name: '无限加力', detail: '立即补满加力，按住加力键不消耗余量', seconds: 30, group: 'systems' },
  { id: 'agility', name: '灵活转向', detail: '转向速度提高 50%', seconds: 24, group: 'systems' },
  { id: 'ally-fighter', ally: 'fighter', name: '战斗机增援', detail: '友军战斗机追击敌机，使用机炮和导弹', group: 'ally', seconds: 0 },
  { id: 'ally-interceptor', ally: 'interceptor', name: '截击机增援', detail: '友军截击机高速突击，使用机炮和导弹', group: 'ally', seconds: 0 },
  { id: 'ally-bomber', ally: 'bomber', name: '轰炸机增援', detail: '友军轰炸机三门前炮联射，机尾和机腹自动防御', group: 'ally', seconds: 0 },
]

export const randomReward = (pool) => pool[Math.floor(Math.random() * pool.length)]

const superReward = {
  id: 'super', name: '超级全特效', group: 'super', seconds: 0,
  detail: `${rewards.length} 种效果全部触发，三架友机已出击`,
}

function available(id, state) {
  switch (id) {
    case 'repair':
      return state.damaged
    case 'supply':
      return state.ammoLow
    case 'salvo':
      return state.targets > 0 && state.hasRails
    case 'lock':
      return state.hasRails
    case 'shock':
      return state.canWeaken
    case 'afterburn':
      return state.limitedBoost
    case 'rounds':
      return state.limitedRounds
    case 'missiles':
      return state.limitedMissiles
    case 'reload':
      return state.canReload
    case 'regen':
      return state.damaged || state.foeFire || state.electric
    case 'shield':
      return state.foeFire || state.electric
    case 'armor':
    case 'jam':
      return state.foeFire
    default:
      return true
  }
}

export function createRewards(choose) {
  const items = new Map()
  const notices = []
  let serial = 0
  let noticeTime = 0
  let hud = null
  let extra = 0
  let protection = 0
  const has = (id) => items.has(id)

  function publish() {
    hud =
      items.size || notices.length
        ? {
            items: Array.from(items.values(), ({ effect, seconds, key, hp }) => ({ effect, seconds, key, hp })).reverse(),
            notice: notices[0],
            extra,
          }
        : null
  }

  function activate(effect) {
    const { id, seconds } = effect
    const refreshed = (seconds > 0 || !!effect.ally) && has(id)
    const key = ++serial
    if (id === 'shield') extra = EXTRA_HULL
    items.delete(id)
    const hp = effect.ally ? byType[effect.ally].hp : undefined
    items.set(id, { effect, key, seconds, hp, left: seconds || 3 })
    return { effect, key, refreshed }
  }

  function protect(duration) {
    protection = duration
    if ((items.get('immune')?.left || 0) >= duration) return
    const effect = { ...rewards.find(effect => effect.id === 'immune'), seconds: Math.ceil(duration - 1e-8) }
    activate(effect)
    items.get('immune').left = duration
    publish()
  }

  function award(state) {
    const effect = choose(rewards.filter(({ id }) => available(id, state)))
    if (noticeTime >= MIN_NOTICE && notices[0]?.effect !== superReward) {
      notices.shift()
      noticeTime = 0
    }
    notices.push(activate(effect))
    publish()
    return effect
  }

  function awardAll() {
    for (const effect of rewards) activate(effect)
    notices.length = 0
    notices.push({ effect: superReward, key: ++serial, refreshed: false })
    noticeTime = 0
    publish()
    return rewards
  }

  function tick(dt) {
    if (!hud) return 0
    protection = Math.max(0, protection - dt)
    let changed = false
    let healing = 0
    for (const [id, item] of items) {
      if (item.effect.ally) continue
      item.left -= dt
      const seconds = Math.max(0, Math.ceil(item.left - 1e-8))
      if (item.seconds !== seconds && item.effect.seconds) {
        item.seconds = seconds
        if (id === 'regen' && seconds % REPAIR_INTERVAL === 0) healing++
        changed = true
      }
      if (!seconds) {
        items.delete(id)
        if (id === 'shield') extra = 0
        changed = true
      }
    }
    if (notices.length) {
      noticeTime += dt
      const displayTime = notices[0].effect === superReward ? 3.6 : notices.length > 1 ? MIN_NOTICE : 2.5
      if (noticeTime >= displayTime) {
        notices.shift()
        noticeTime = 0
        changed = true
      }
    }
    if (changed) publish()
    return healing
  }

  function absorb(damage, cause) {
    const hit = cause !== 'lightning' && has('armor') ? damage / 2 : damage
    if (!extra) return hit
    const blocked = Math.min(hit, extra)
    extra -= blocked
    if (!extra) items.delete('shield')
    publish()
    return hit - blocked
  }

  function setAllyHealth(type, hp) {
    const id = 'ally-' + type
    const item = items.get(id)
    if (!item) return
    if (hp <= 0) items.delete(id)
    else item.hp = hp
    publish()
  }

  function resetPilot() {
    for (const [id, item] of items) if (!item.effect.ally) items.delete(id)
    notices.length = 0
    extra = 0
    protection = 0
    noticeTime = 0
    publish()
  }

  function reset() {
    items.clear()
    resetPilot()
  }

  return {
    award,
    awardAll,
    protect,
    get protection() { return protection },
    setAllyHealth,
    resetPilot,
    tick,
    absorb,
    reset,
    has,
    get hud() {
      return hud
    },
  }
}
