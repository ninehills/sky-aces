import { endurance } from './perks.js'
import { mulberry32 } from './eject/noise.js'

const basic = ['rate', 'reload', 'speed', 'precision', 'turn', 'boost', 'hull', 'stamina']
const advanced = ['payload', 'lock']
const reserves = new Set([3, 6, 9])

export function eligiblePerks(stats, settings) {
  const armed = settings.weapons
  const turrets = stats.type === 'bomber'
  return {
    rate: armed,
    precision: armed,
    reload: armed && stats.reload > 0 && (stats.ammo > 0 || stats.missiles > 0),
    payload: armed && (turrets || stats.missiles > 0),
    lock: armed && (turrets || stats.hasRails && stats.lockTime > 0),
    boost: settings.boost > 1 && stats.boostSeconds > 0,
    roll: armed && settings.foeFire,
    recovery: armed,
    turn: true, speed: true, hull: true, stamina: true, life: true,
  }
}

function shuffle(cards, random) {
  for (let i = cards.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1))
    const swap = cards[j]
    cards[j] = cards[i]
    cards[i] = swap
  }
  return cards
}

export function drawPromotion(rank, levels, eligible, seed) {
  const phase = Math.floor((rank - 1) / 3)
  const random = mulberry32(seed ^ Math.imul(rank, 0x9e3779b1))
  const pool = [...basic]
  if (rank >= 3) pool.push(...advanced)
  if (rank >= 8) pool.push('roll')
  if (rank >= 9) pool.push('recovery')

  const cards = []
  function add(key) {
    if (!eligible[key] || cards.includes(key) || cards.length >= 3) return
    const max = key === 'roll' || key === 'recovery' ? 2 : 3
    if ((levels[key] || 0) < max) cards.push(key)
  }

  if (reserves.has(rank)) add('life')
  if (rank >= 9) add('recovery')
  if (rank === 8 || rank === 10) add('roll')
  // 每三个军衔至少各有一次生命与体力强化机会，出现顺序随本局种子变化。
  if (rank < 9 && !reserves.has(rank)) {
    const first = mulberry32(seed ^ Math.imul(phase + 1, 0x85ebca6b))() < 0.5
    add(first === (rank % 3 === 1) ? 'hull' : 'stamina')
  }
  for (const key of shuffle(pool, random)) add(key)
  return shuffle(cards, random)
}

export function selectPromotion(career, plan) {
  const { pending, options } = career
  if (plan === endurance && options.includes('stamina')) return 'stamina'
  const target = plan[pending - 1]
  if (options.includes(target)) return target
  return options.find(key => key !== 'life')
}
