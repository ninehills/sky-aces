export const COMBO_WINDOW = 6
export const SUPER_KILLS = 100
export const reinforcementKills = [2, 4, 8, 16, 32, 64]

function reinforcementsFor(kills) {
  let count = 0
  for (const threshold of reinforcementKills) {
    if (kills < threshold) break
    count += 2
  }
  return count
}

const calls = {
  first: ['首杀', 'FIRST BLOOD'],
  double: ['双杀', 'DOUBLE KILL'],
  triple: ['三连杀', 'TRIPLE KILL'],
  quad: ['四连杀', 'QUAD KILL'],
  penta: ['五连杀', 'PENTA KILL'],
  rampage: ['连续击落', 'RAMPAGE'],
  ace: ['王牌飞行员', 'FLYING ACE'],
  dominating: ['主宰战场', 'DOMINATING'],
  unstoppable: ['势不可挡', 'UNSTOPPABLE'],
  supremacy: ['夺取制空权', 'AIR SUPREMACY'],
  legendary: ['空战传奇', 'LEGENDARY'],
  godlike: ['超神', 'GODLIKE'],
  target: ['击落敌机', 'TARGET DOWN'],
  century: ['百架击落', '100 KILLS'],
}

const milestones = [
  [SUPER_KILLS, 'century'], [75, 'godlike'], [50, 'legendary'],
  [30, 'supremacy'], [20, 'unstoppable'], [10, 'dominating'], [5, 'ace'],
]
const combos = ['target', 'double', 'triple', 'quad', 'penta']

function emptySortie() {
  return { seconds: 0, cannon: 0, missile: 0, ally: 0, bonus: 0, shots: 0, hits: 0 }
}

export function createScore() {
  let flight = emptySortie()
  let total = 0
  let reported = 0
  let chain = 0
  let best = 0
  let elapsed = 0
  let remaining = 0
  let serial = 0
  let banner = null
  let hud = { total, chain, best, banner, reinforcements: 0 }

  function publish() {
    hud = { total, chain, best, banner, reinforcements: reinforcementsFor(total) }
  }

  function credit(source) {
    flight[source]++
    total++
    chain++
    best = Math.max(best, chain)
    elapsed = 0
  }

  function commit() {
    if (total === reported) return
    const milestone = milestones.find(([n]) => reported < n && total >= n)
    const combo = combos[chain - 1] ?? 'rampage'
    const id = reported === 0 ? 'first' : milestone?.[0] === 5 && chain >= 5 ? combo : milestone?.[1] ?? combo
    const reinforcements = reinforcementsFor(total) - reinforcementsFor(reported)
    if (banner?.id !== 'century') {
      const [title, line] = calls[id]
      const tier = id === 'century' ? 3 : milestone || chain >= 4 ? 2 : id === 'target' ? 0 : 1
      banner = { id, key: ++serial, tier, reinforcements, title: id === 'rampage' ? chain + ' 连杀' : title, line }
      remaining = tier === 3 ? 3.6 : tier === 0 ? 1.4 : 2.5
    }
    reported = total
    publish()
  }

  function step(dt, airborne) {
    if (airborne) flight.seconds += dt
    elapsed += dt
    remaining -= dt
    const expired = chain > 0 && elapsed > COMBO_WINDOW + 1e-8
    const dismiss = banner && remaining <= 0
    if (expired) chain = 0
    if (dismiss) banner = null
    if (expired || dismiss) publish()
  }

  function report() {
    return { ...flight, total, best, seconds: Math.floor(flight.seconds) }
  }

  function reset(type, cause, killer) {
    banner = { id: 'debrief', key: ++serial, ...report(), type, cause, killer }
    flight = emptySortie()
    remaining = 3.6
    total = reported = chain = best = elapsed = 0
    publish()
  }

  return {
    credit, commit, step, reset, report,
    shot() { flight.shots++ },
    hit() { flight.hits++ },
    get crossedHundred() { return reported < SUPER_KILLS && total >= SUPER_KILLS },
    get hud() { return hud },
  }
}
