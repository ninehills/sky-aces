import { aircraft, lockTimes } from '../lib/aircraft.js'
import { mulberry32 } from '../lib/eject/noise.js'

export const hz = 120
export const levels = { easy: '简单', medium: '中等', hard: '困难' }
export const modes = { solo: '单组试飞', compare: '锁定对照', tactics: '战术对照' }
export const tactics = { previous: '原有战术', pursuit: '仅调追击', weapons: '仅调开火', current: '组合调整' }
export const schemes = [0.45, 0.5, 0.55, 0.6].map(interceptor => ({ ...lockTimes, interceptor, ai: 'previous' }))
export const strategies = Object.keys(tactics).map(ai => ai === 'current' ? lockTimes : { ...lockTimes, ai })

export function selectedPlan(pairs) {
  const chosen = pairs.findIndex(p => p.interceptor === lockTimes.interceptor && !p.ai)
  return chosen < 0 ? Math.max(0, pairs.findIndex(p => p.interceptor === lockTimes.interceptor)) : chosen
}

export function experiments(mode, interceptor) {
  if (mode === 'tactics') return strategies
  if (mode === 'compare') return schemes
  return [{ ...lockTimes, interceptor }]
}

export function* schedule({ seed, rounds, duration, pairs }) {
  const next = mulberry32(seed)
  for (let round = 1; round <= rounds; round++) {
    const trialSeed = (next() * 4294967296) >>> 0
    for (const pair of pairs) {
      for (const { type } of aircraft) {
        for (const level of Object.keys(levels)) {
          yield { round, trialSeed, duration, pair, type, level }
        }
      }
    }
  }
}

export const samePair = (a, b) => a.fighter === b.fighter && a.interceptor === b.interceptor && a.ai === b.ai

export function summarize(results, pair, type, level) {
  const group = results.filter(r => samePair(pair, r.pair) && (!type || r.type === type) && (!level || r.level === level))
  if (!group.length) return null
  const mean = get => group.reduce((s, r) => s + get(r), 0) / group.length
  const survived = group.filter(r => r.cause === 'survived').length
  const seconds = mean(r => r.seconds)
  const perMinute = key => group[0][key] == null ? null : mean(r => r[key]) * 60 / seconds
  return {
    count: group.length, survived, survival: survived / group.length,
    seconds, fireRate: perMinute('enemyFire'), incomingRate: perMinute('incomingMissiles'),
    gunRate: perMinute('enemyRounds'), damageRate: perMinute('damage'),
    kills: mean(r => r.kills), rewards: mean(r => r.rewards.length),
    launched: mean(r => r.launched), evades: mean(r => r.evades), missileKills: mean(r => r.missile),
    cannonKills: mean(r => r.cannon), allyKills: mean(r => r.ally), bonusKills: mean(r => r.bonus),
  }
}
