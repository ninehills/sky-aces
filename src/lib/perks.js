import { byType, loadout } from './aircraft.js'
import { staminaLimit, setStaminaLimit } from './eject/roll.js'

const choices = [
  [],
  ['rate', 'reload', 'speed'],
  ['precision', 'turn', 'stamina'],
  ['reload', 'speed', 'payload', 'life'],
  ['rate', 'lock', 'turn'],
  ['precision', 'stamina', 'payload'],
  ['boost', 'lock', 'speed', 'life'],
  ['hull', 'payload', 'turn'],
  ['roll', 'precision', 'stamina'],
  ['recovery', 'hull', 'lock', 'life'],
  ['recovery', 'roll', 'rate'],
]

export function promotionOptions(rank, levels) {
  if (rank === 2 && !levels.speed) return ['boost', 'turn', 'stamina']
  if (rank === 5 && (levels.reload || 0) > (levels.precision || 0)) return ['reload', 'stamina', 'payload']
  if (rank === 8 && (levels.boost || 0) > (levels.precision || 0)) return ['roll', 'boost', 'stamina']
  return choices[rank]
}

export const balanced = ['rate', 'turn', 'reload', 'rate', 'payload', 'lock', 'hull', 'roll', 'recovery', 'recovery']

export const endurance = balanced.map((key, i) => choices[i + 1].includes('stamina') ? 'stamina' : key)

const tactics = {
  fighter: ['rate', 'turn', 'reload', 'rate', 'precision', 'lock', 'hull', 'roll', 'recovery', 'rate'],
  interceptor: ['speed', 'stamina', 'payload', 'lock', 'stamina', 'lock', 'turn', 'roll', 'lock', 'roll'],
  bomber: ['reload', 'precision', 'payload', 'turn', 'payload', 'boost', 'hull', 'precision', 'hull', 'recovery'],
}

export const tiers = ['', 'I', 'II', 'III']
export const rollTimes = [0, 45, 25]
export const recoveryTimes = [0, 15, 8]
export const ROLL_WARNING = 0.2

export const passiveNames = {
  rate: '机炮射速', reload: '装填时间', speed: '巡航提速', precision: '机炮散布',
  payload: '额外挂载', turn: '灵活转向', lock: '锁定时间', boost: '加力续航',
  stamina: '翻滚体力', life: '备用战机', hull: '机体强化', roll: '自动翻滚', recovery: '击杀回血',
}

const glyphs = {
  rate: 'rapid', reload: 'reload', speed: 'speed', precision: 'precision', payload: 'missiles',
  turn: 'agility', lock: 'lock', boost: 'afterburn', stamina: 'stamina', life: 'life', hull: 'hull', roll: 'loop', recovery: 'repair',
}

export function perkName(key, type, ai = false) {
  if (type === 'bomber' && key === 'payload') return '炮塔连射'
  if (type === 'bomber' && key === 'lock') return '炮塔跟踪'
  if (ai && key === 'boost') return '引擎响应'
  if (ai && key === 'reload') return '快速整备'
  return passiveNames[key]
}

export function perkIcon(key, type) {
  if (type === 'bomber' && key === 'payload') return 'gun'
  if (type === 'bomber' && key === 'lock') return 'view'
  return glyphs[key]
}

export function modifiers(levels) {
  return {
    staminaMax: staminaLimit(levels.stamina || 0),
    rate: 1 + (levels.rate || 0) * 0.1,
    reload: 1 - (levels.reload || 0) * 0.15,
    rest: 1 - (levels.reload || 0) * 0.08,
    speed: 1 + (levels.speed || 0) * 0.05,
    spread: 1 - (levels.precision || 0) * 0.2,
    payload: levels.payload || 0,
    turn: 1 + (levels.turn || 0) * 0.08,
    lock: 1 - (levels.lock || 0) * 0.1,
    tracking: 1 + (levels.lock || 0) * 0.15,
    boost: 1 + (levels.boost || 0) * 0.2,
    hull: 1 + (levels.hull || 0) * 0.15,
    roll: rollTimes[levels.roll || 0],
    recovery: recoveryTimes[levels.recovery || 0],
  }
}

export const baseline = modifiers({})

export function upgradedLoadout(type, settings, mods) {
  const stats = loadout(type, settings)
  stats.hp = Math.round(stats.hp * mods.hull)
  stats.gunRate *= mods.rate
  stats.speed *= mods.speed
  stats.agility *= mods.turn
  stats.lockTime *= mods.lock
  if (stats.missiles) stats.missiles += mods.payload
  stats.reload = Math.max(0, Math.min(settings.reload, 120)) * mods.reload
  stats.boostSeconds = settings.boostSeconds * mods.boost
  stats.mods = mods
  return stats
}

function pilotUpgrades(type) {
  const plan = [{ tiers: {}, mods: baseline }]
  for (const key of tactics[type]) {
    const previous = plan.at(-1).tiers
    const tiers = { ...previous, [key]: (previous[key] || 0) + 1 }
    plan.push({ tiers, mods: modifiers(tiers) })
  }
  return plan
}

const aiPlans = Object.fromEntries(Object.keys(tactics).map(type => [type, pilotUpgrades(type)]))

export function trainPilot(pilot, rank) {
  const perks = aiPlans[pilot.type][rank]
  const airframe = byType[pilot.type]
  const max = Math.round(airframe.hp * perks.mods.hull)
  if (!pilot.state) pilot.hp = Math.max(0, Math.min(max, pilot.hp + max - pilot.hpMax))
  pilot.hpMax = max
  if (airframe.missiles) {
    const delta = perks.mods.payload - pilot.mods.payload
    pilot.missiles = Math.max(0, pilot.missiles + delta)
  }
  setStaminaLimit(pilot.j, perks.mods.staminaMax)
  pilot.mods = perks.mods
  pilot.tiers = perks.tiers
  pilot.rank = rank
}

export function passiveTimers() {
  let rollAt = 0, healAt = 0
  return {
    learn(previous, next, now) {
      if (next.roll !== previous.roll) rollAt = previous.roll ? Math.min(rollAt, now + next.roll) : now + next.roll
      if (next.recovery !== previous.recovery) healAt = Math.min(healAt, now + next.recovery)
    },
    roll(now, duration) {
      if (!duration || now + 1e-8 < rollAt) return false
      rollAt = now + duration
      return true
    },
    heal(now, duration) {
      if (!duration || now + 1e-8 < healAt) return false
      healAt = now + duration
      return true
    },
    rollLeft(now) { return Math.max(0, Math.ceil(rollAt - now - 1e-8)) },
    healLeft(now) { return Math.max(0, Math.ceil(healAt - now - 1e-8)) },
  }
}
