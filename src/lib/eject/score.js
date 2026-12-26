export const COMBO_WINDOW = 6
export const SUPER_KILLS = 100
export const START_LIVES = 5
export const DIRECT_POINTS = 100
export const ASSIST_POINTS = 50
export const CHAIN_STEP = 10
export const MAX_CHAIN_POINTS = 50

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
  [75, 'godlike'], [50, 'legendary'], [30, 'supremacy'], [20, 'unstoppable'], [10, 'dominating'], [5, 'ace'],
]
const combos = ['target', 'double', 'triple', 'quad', 'penta']
const difficultyOrder = { easy: 0, medium: 1, hard: 2 }

function emptySortie() {
  return { seconds: 0, cannon: 0, missile: 0, ally: 0, bonus: 0, shots: 0, hits: 0, points: 0, objectivePoints: 0 }
}

export function createScore(initialLives) {
  let flight = emptySortie()
  const bank = emptySortie()
  let total = 0, reported = 0, chain = 0, best = 0, elapsed = 0
  let lives = initialLives, extraLives = 0, kills = 0, bestChain = 0, difficulty = null
  let serial = 0, remaining = 0
  let banner = null
  let hud = null
  const crossedHundred = () => Math.floor(total / SUPER_KILLS) > Math.floor(reported / SUPER_KILLS)

  function publish() {
    hud = { total, chain, best, banner, lives, kills, points: bank.points + flight.points }
  }

  function credit(source) {
    flight[source]++
    total++
    kills++
    chain++
    best = Math.max(best, chain)
    bestChain = Math.max(bestChain, best)
    const direct = source === 'cannon' || source === 'missile'
    flight.points += direct ? DIRECT_POINTS + Math.min(MAX_CHAIN_POINTS, (chain - 1) * CHAIN_STEP) : ASSIST_POINTS
    elapsed = 0
  }

  function commit() {
    if (total === reported) return
    const milestone = milestones.find(([n]) => reported < n && total >= n)
    const combo = combos[chain - 1] ?? 'rampage'
    const century = crossedHundred() ? Math.floor(total / SUPER_KILLS) * SUPER_KILLS : 0
    let id = milestone?.[1] ?? combo
    if (milestone?.[0] === 5 && chain >= 5) id = combo
    if (reported === 0) id = 'first'
    if (century) id = 'century'
    if (century || banner?.id !== 'century') {
      let [title, line] = calls[id]
      if (id === 'rampage') title = chain + ' 连杀'
      if (century > SUPER_KILLS) {
        title = '击落 ' + century + ' 架'
        line = century + ' KILLS'
      }
      const tier = century ? 3 : milestone || chain >= 4 ? 2 : id === 'target' ? 0 : 1
      banner = { id, key: ++serial, tier, title, line, century, gain: flight.points + bank.points - hud.points }
      remaining = tier === 3 ? 3.6 : tier === 0 ? 1.4 : 2.5
    }
    reported = total
    publish()
  }

  function step(dt, airborne, level) {
    if (airborne) {
      flight.seconds += dt
      if (!difficulty || difficultyOrder[level] < difficultyOrder[difficulty]) difficulty = level
    }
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
    lives--
    banner = { id: 'debrief', key: ++serial, ...report(), type, cause, killer, lives }
    for (const key of Object.keys(bank)) bank[key] += flight[key]
    flight = emptySortie()
    remaining = 3.6
    total = reported = chain = best = elapsed = 0
    publish()
  }

  function match() {
    const summary = { total: kills, best: bestChain, lives, extraLives, difficulty }
    for (const key of Object.keys(bank)) summary[key] = bank[key] + flight[key]
    summary.seconds = Math.floor(summary.seconds)
    summary.chainPoints = summary.points - summary.objectivePoints - DIRECT_POINTS * (summary.cannon + summary.missile) - ASSIST_POINTS * (summary.bonus + summary.ally)
    return summary
  }

  publish()
  return {
    credit, commit, step, reset, report, match,
    objective(points) { flight.points += points; flight.objectivePoints += points; publish() },
    addLife() { lives++; extraLives++; publish() },
    shot() { flight.shots++ },
    hit() { flight.hits++ },
    get crossedHundred() { return crossedHundred() },
    get lives() { return lives },
    get hud() { return hud },
  }
}
