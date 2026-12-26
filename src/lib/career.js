import { promotionOptions, modifiers, baseline, passiveTimers } from './perks.js'

export const ranks = ['飞行学员', '少尉', '中尉', '上尉', '少校', '中校', '上校', '大校', '少将', '中将', '上将']
export const MAX_RANK = ranks.length - 1
export const MAX_ENEMIES = 13
export const PROTECTION = 10
export const threshold = rank => rank * (50 + 15 * (rank - 1))
export const commandThreshold = rank => rank * (rank + 5) / 2
const cap = threshold(MAX_RANK)

export function createCareer(initialXP = 0) {
  let xp = initialXP, rank = 0, levels = {}, mods = baseline
  let seconds = 0, windowTime = 0
  let engaged = false, assisted = false, dodged = false
  let hud = null
  const timers = passiveTimers()
  let last = null

  function resetWindow() {
    windowTime = 0
    engaged = assisted = dodged = false
  }

  function advance(dt) {
    seconds += dt
    if (windowTime >= 6 - 1e-8) {
      windowTime = Math.max(0, windowTime - 6)
      engaged = assisted = dodged = false
    }
    windowTime += dt
  }

  function hit() {
    if (engaged) return
    engaged = true
    xp = Math.min(cap, xp + 5)
  }

  function kill(type) {
    hit()
    xp = Math.min(cap, xp + (type === 'bomber' ? 5 : 3))
  }

  function assist() {
    if (!engaged || assisted) return
    assisted = true
    xp = Math.min(cap, xp + 1)
  }

  function evade() {
    if (dodged) return
    dodged = true
    xp = Math.min(cap, xp + 2)
  }

  const pending = () => rank < MAX_RANK && xp >= threshold(rank + 1) ? rank + 1 : 0

  function promote(key) {
    const next = pending()
    if (!next || !promotionOptions(next, levels).includes(key)) return false
    rank = next
    last = key
    if (key === 'life') return true
    levels = { ...levels, [key]: (levels[key] || 0) + 1 }
    const upgraded = modifiers(levels)
    timers.learn(mods, upgraded, seconds)
    mods = upgraded
    return true
  }

  function status() {
    const roll = timers.rollLeft(seconds)
    const heal = timers.healLeft(seconds)
    if (hud && hud.xp === xp && hud.rank === rank && hud.roll === roll && hud.heal === heal) return hud
    const current = threshold(rank)
    const next = rank < MAX_RANK ? threshold(rank + 1) : cap
    hud = { xp, rank, levels, current, next, roll, heal, last, pending: pending(), options: promotionOptions(pending(), levels) }
    return hud
  }

  return {
    advance, hit, kill, assist, evade, promote, resetWindow,
    tryRoll() { return timers.roll(seconds, mods.roll) },
    tryHeal() { return timers.heal(seconds, mods.recovery) },
    get hud() { return status() },
    get mods() { return mods },
    get pending() { return pending() },
    get rank() { return rank },
    get seconds() { return seconds },
    get wingRank() { return Math.floor(rank / 2) },
  }
}
