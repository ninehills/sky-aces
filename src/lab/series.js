import { aircraft, lockTimes } from '../lib/aircraft.js'
import { mulberry32 } from '../lib/eject/noise.js'
import { changes, levels, oldCapacity, stockFor } from './tuning.js'

export { levels }
export const hz = 120
export const modes = { solo: '单组试飞', roll: '翻滚对照', drones: '无人机导弹对照', custom: '默认与自定', compare: '锁定对照', tactics: '战术对照' }
export const variants = { cannons: '无人机仅机炮', missiles: '无人机机炮与导弹', old: '旧版次数', stock: '默认配置', custom: '当前配置' }
export const tactics = { previous: '原有战术', pursuit: '仅调追击', weapons: '仅调开火', current: '组合调整' }
export const schemes = [0.45, 0.5, 0.55, 0.6].map(interceptor => ({ ...lockTimes, interceptor, ai: 'previous' }))
export const strategies = Object.keys(tactics).map(ai => ai === 'current' ? lockTimes : { ...lockTimes, ai })

export function selectedPlan(pairs) {
  if (pairs.at(-1).variant === 'custom' || pairs.at(-1).variant === 'missiles') return pairs.length - 1
  const chosen = pairs.findIndex(p => p.interceptor === lockTimes.interceptor && !p.ai)
  return chosen < 0 ? Math.max(0, pairs.findIndex(p => p.interceptor === lockTimes.interceptor)) : chosen
}

export function experiments(mode, interceptor, values, scenario = 'patrol') {
  const baseline = stockFor(scenario)
  values ??= baseline
  const setup = (base, params, variant) => {
    const delta = changes(params, scenario)
    const pair = { ...base }
    if (scenario !== 'patrol') pair.scenario = scenario
    if (variant) pair.variant = variant
    if (Object.keys(delta).length) pair.changes = delta
    return pair
  }
  const tuned = { ...lockTimes, interceptor }
  if (mode === 'tactics' || mode === 'compare') {
    const base = mode === 'tactics' ? strategies : schemes
    return base.map(p => setup(p, values))
  }
  if (mode === 'drones') {
    if (scenario !== 'carrier') throw new RangeError('无人机导弹对照需要母舰专项')
    return [setup(tuned, { ...values, droneMissiles: 'off' }, 'cannons'), setup(tuned, { ...values, droneMissiles: 'on' }, 'missiles')]
  }
  if (mode === 'roll') {
    const previous = { ...values }
    for (const [type, count] of Object.entries(oldCapacity)) previous[type + '_roll'] = count
    return [setup(tuned, previous, 'old'), setup(tuned, values, 'custom')]
  }
  if (mode === 'custom') return [setup(lockTimes, baseline, 'stock'), setup(tuned, values, 'custom')]
  return [setup(tuned, values)]
}

export const runCount = c => c.rounds * c.pairs.length * (c.type ? 1 : aircraft.length) * (c.level ? 1 : Object.keys(levels).length)

export function* schedule({ seed, rounds, duration, pairs, type: oneType, level: oneLevel }) {
  const next = mulberry32(seed)
  for (let round = 1; round <= rounds; round++) {
    const trialSeed = (next() * 4294967296) >>> 0
    for (const pair of pairs) {
      for (const { type } of aircraft) {
        if (oneType && type !== oneType) continue
        for (const level of Object.keys(levels)) {
          if (oneLevel && level !== oneLevel) continue
          yield { round, trialSeed, duration, pair, type, level }
        }
      }
    }
  }
}

export const samePair = (a, b) => a.variant === b.variant && a.scenario === b.scenario && a.fighter === b.fighter && a.interceptor === b.interceptor && a.ai === b.ai

export function summarize(results, pair, type, level) {
  const group = results.filter(r => samePair(pair, r.pair) && (!type || r.type === type) && (!level || r.level === level))
  if (!group.length) return null
  const mean = get => group.reduce((s, r) => s + get(r), 0) / group.length
  const battle = pair.scenario === 'carrier' || pair.scenario === 'zhulong'
  const survived = group.filter(r => r.cause === (battle ? 'victory' : 'survived')).length
  const seconds = mean(r => r.seconds)
  const perMinute = key => group[0][key] == null ? null : mean(r => r[key]) * 60 / seconds
  return {
    count: group.length, survived, survival: survived / group.length,
    rolls: mean(r => r.rolls), refused: mean(r => r.refused), autoRolls: mean(r => r.autoRolls || 0),
    clean: mean(r => Number(r.cause === 'victory' && !r.deaths)), deaths: mean(r => r.deaths || 0),
    bombHits: mean(r => r.bombHits || 0), bombs: mean(r => r.bombs || 0), bombDamage: mean(r => r.bombDamage || 0),
    beamShots: mean(r => r.beams || 0), sweepHits: mean(r => r.sweepHits || 0), waveHits: mean(r => r.waveHits || 0),
    salvos: mean(r => r.salvos || 0), hpLeft: mean(r => r.dragonHp || 0),
    interruptions: mean(r => r.interruptions || 0), intercepted: mean(r => r.interceptions || 0), beamHits: mean(r => r.beamHits || 0),
    samShots: mean(r => r.samShots || 0), nodes: mean(r => r.nodes || 0), droneShots: mean(r => r.droneShots || 0),
    seconds, fireRate: perMinute('enemyFire'), incomingRate: perMinute('incomingMissiles'),
    gunRate: perMinute('enemyRounds'), damageRate: perMinute('damage'),
    kills: mean(r => r.kills), rewards: mean(r => r.rewards.length),
    launched: mean(r => r.launched), evades: mean(r => r.evades), missileKills: mean(r => r.missile),
    cannonKills: mean(r => r.cannon), allyKills: mean(r => r.ally), bonusKills: mean(r => r.bonus),
  }
}
