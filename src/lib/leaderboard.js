import { MAX_RANK } from './career.js'

export const LEAGUES = ['easy', 'medium', 'hard']
export const PLACES = 10
export const NAME_LENGTH = 12

export function pilotName(value) {
  if (typeof value !== 'string') return ''
  const clean = value.normalize('NFC').replace(/[\p{Cc}\p{Cf}]/gu, '').trim().replace(/\s+/gu, ' ')
  return Array.from(clean).slice(0, NAME_LENGTH).join('').trim()
}

function valid(row) {
  if (!row || !pilotName(row.name) || row.rank > MAX_RANK) return false
  return [row.points, row.rank, row.total, row.best, row.seconds].every(n => Number.isSafeInteger(n) && n >= 0)
}

export function placement(rows, points) {
  const ahead = rows.findIndex(row => row.points < points)
  const index = ahead === -1 ? rows.length : ahead
  return index < PLACES ? index + 1 : 0
}

export function createLeaderboard() {
  const memory = new Map()
  function load(level) {
    const key = 'sky-aces.top10.v1.' + level
    if (memory.has(key)) return memory.get(key)
    try {
      const rows = JSON.parse(localStorage.getItem(key))
      if (Array.isArray(rows)) return rows.filter(valid).sort((a, b) => b.points - a.points).slice(0, PLACES)
    } catch {
      return []
    }
    return []
  }

  function enter(result, value) {
    const { difficulty, points, rank, total, best, seconds } = result
    const row = { name: pilotName(value), points, rank, total, best, seconds, victory: !!result.victory }
    if (result.boss === 'zhulong') row.boss = result.boss
    if (!LEAGUES.includes(difficulty) || !valid(row)) return null
    const rows = load(difficulty)
    const place = placement(rows, points)
    if (!place) return { rows, place, saved: false }
    rows.splice(place - 1, 0, row)
    rows.length = Math.min(PLACES, rows.length)
    const key = 'sky-aces.top10.v1.' + difficulty
    try {
      localStorage.setItem(key, JSON.stringify(rows))
      memory.delete(key)
    } catch {
      memory.set(key, rows)
    }
    return { rows, place, saved: !memory.has(key) }
  }
  return { load, enter, get temporary() { return memory.size > 0 } }
}
