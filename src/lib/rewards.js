export const RAPID_RATE = 90
const EXTRA_HULL = 4
const REPAIR_INTERVAL = 2
const MIN_NOTICE = 0.9

export const rewards = [
  { id: 'repair', name: '紧急维修', detail: '立即恢复全部生命', seconds: 0, group: 'support' },
  { id: 'supply', name: '弹药补给', detail: '立即装满机炮和导弹', seconds: 0, group: 'support' },
  { id: 'clear', name: '全屏清空', detail: '击落其余敌机并清除来袭火力', seconds: 0, group: 'attack' },
  { id: 'salvo', name: '导弹齐射', detail: '免费发射导弹追击最多 3 架敌机', seconds: 0, group: 'attack' },
  { id: 'shock', name: '破甲冲击', detail: '其余敌机的剩余生命减半', seconds: 0, group: 'attack' },
  { id: 'shield', name: '临时装甲', detail: `获得 ${EXTRA_HULL} 点优先消耗的额外生命`, seconds: 20, group: 'support' },
  { id: 'immune', name: '短暂无敌', detail: '免疫敌方火力、碰撞和坠毁', seconds: 6, group: 'support' },
  { id: 'regen', name: '持续维修', detail: `每 ${REPAIR_INTERVAL} 秒恢复 1 点生命`, seconds: 12, group: 'support' },
  { id: 'armor', name: '强化装甲', detail: '敌方机炮和导弹伤害减半', seconds: 15, group: 'support' },
  { id: 'rapid', name: '超高射速', detail: `机炮射速提高到每秒 ${RAPID_RATE} 发`, seconds: 8, group: 'attack' },
  { id: 'power', name: '重型炮弹', detail: '机炮伤害翻倍', seconds: 12, group: 'attack' },
  { id: 'spread', name: '三向射击', detail: '每发炮弹额外向两侧各射出一发', seconds: 10, group: 'attack' },
  { id: 'precision', name: '精准射击', detail: '消除机炮的随机散布', seconds: 15, group: 'attack' },
  { id: 'rounds', name: '无限炮弹', detail: '机炮射击不消耗弹药', seconds: 12, group: 'attack' },
  { id: 'missiles', name: '无限导弹', detail: '发射导弹不消耗挂载量', seconds: 10, group: 'attack' },
  { id: 'reload', name: '快速装填', detail: '机炮和导弹装填速度变为 4 倍', seconds: 15, group: 'systems' },
  { id: 'lock', name: '瞬间锁定', detail: '准星指向敌机时立即锁定', seconds: 12, group: 'systems' },
  { id: 'jam', name: '电子干扰', detail: '清除来袭火力并使敌机停火', seconds: 8, group: 'systems' },
  { id: 'speed', name: '引擎增压', detail: '飞行速度提高 35%', seconds: 12, group: 'systems' },
  { id: 'agility', name: '灵活转向', detail: '转向速度提高 50%', seconds: 12, group: 'systems' },
]

export const randomReward = (pool) => pool[Math.floor(Math.random() * pool.length)]

function available(id, state) {
  switch (id) {
    case 'repair':
      return state.damaged
    case 'supply':
      return state.ammoLow
    case 'clear':
    case 'salvo':
      return state.targets > 0
    case 'shock':
      return state.canWeaken
    case 'rounds':
      return state.limitedRounds
    case 'missiles':
      return state.limitedMissiles
    case 'reload':
      return state.canReload
    case 'regen':
      return state.damaged || state.foeFire
    case 'shield':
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
  const has = (id) => items.has(id)

  function publish() {
    hud =
      items.size || notices.length
        ? {
            items: Array.from(items.values(), ({ effect, seconds, key }) => ({ effect, seconds, key })).reverse(),
            notice: notices[0],
            extra,
          }
        : null
  }

  function award(state) {
    const effect = choose(rewards.filter(({ id }) => available(id, state)))
    const { id, seconds } = effect
    const refreshed = seconds > 0 && has(id)
    const key = ++serial
    if (id === 'shield') extra = EXTRA_HULL
    items.delete(id)
    items.set(id, { effect, key, seconds, left: seconds || 3 })
    if (noticeTime >= MIN_NOTICE) {
      notices.shift()
      noticeTime = 0
    }
    notices.push({ effect, key, refreshed })
    publish()
    return id
  }

  function tick(dt) {
    if (!hud) return 0
    let changed = false
    let healing = 0
    for (const [id, item] of items) {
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
      if (noticeTime >= (notices.length > 1 ? MIN_NOTICE : 2.5)) {
        notices.shift()
        noticeTime = 0
        changed = true
      }
    }
    if (changed) publish()
    return healing
  }

  function absorb(damage) {
    const hit = has('armor') ? damage / 2 : damage
    if (!extra) return hit
    const blocked = Math.min(hit, extra)
    extra -= blocked
    if (!extra) items.delete('shield')
    publish()
    return hit - blocked
  }

  function reset() {
    items.clear()
    notices.length = 0
    extra = 0
    noticeTime = 0
    hud = null
  }

  return {
    award,
    tick,
    absorb,
    reset,
    has,
    get hud() {
      return hud
    },
  }
}
