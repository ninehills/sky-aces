import { byType } from '../aircraft.js'

export const ranks = ['少尉', '中尉', '上尉', '少校', '中校']
export const eliteRank = 2

export function recordVictory(foes, serial, time) {
  if (!serial) return null
  const pilot = foes.find(f => f.serial === serial && f.state === 0)
  if (!pilot) return null
  pilot.victories++
  if (pilot.rank < ranks.length - 1 && pilot.victories === 2 ** (pilot.rank + 1) - 1) {
    pilot.rank++
    pilot.promoted = time
    const maximum = Math.round(byType[pilot.type].hp * (1 + 0.25 * pilot.rank))
    pilot.hp += maximum - pilot.hpMax
    pilot.hpMax = maximum
  }
  const { type, rank, victories } = pilot
  return { serial, type, rank, victories }
}
