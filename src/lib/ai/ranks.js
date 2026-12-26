import { ranks, MAX_RANK, commandThreshold } from '../career.js'
import { baseline, trainPilot, passiveTimers, ROLL_WARNING } from '../perks.js'

export { ranks }
export const eliteRank = 4

export function createCommand() {
  let xp = 0, rank = 0, leader = null, leaderType = null, learned = baseline
  const timers = passiveTimers()
  let clock = 0
  let hud = null

  function equip(f) {
    trainPilot(f, rank)
    timers.learn(learned, f.mods, clock)
    learned = f.mods
    f.leader = true
    leader = f
    leaderType = f.type
  }

  function assign(foes) {
    if (leader && foes.includes(leader)) return
    leader = null
    const pilot = foes.find(f => f.type === leaderType) ?? foes[0]
    if (!pilot) return
    equip(pilot)
  }

  function victory(foes, serial, player, time) {
    if (!serial) return null
    const pilot = foes.find(f => f.serial === serial)
    if (pilot) pilot.victories++
    if (pilot && pilot === leader && !pilot.state && pilot.hp < pilot.hpMax && timers.heal(clock, pilot.mods.recovery)) {
      pilot.hp = Math.min(pilot.hpMax, pilot.hp + 1)
    }
    xp = Math.min(commandThreshold(MAX_RANK), xp + (player ? 6 : 4))
    while (rank < MAX_RANK && xp >= commandThreshold(rank + 1)) {
      rank++
      if (leader) {
        equip(leader)
        leader.promoted = time
      }
    }
    if (!pilot) return null
    return { type: pilot.type, serial, rank: pilot.rank, victories: pilot.victories, leader: pilot.leader }
  }

  function defend(f, eta) {
    if (f !== leader || !f.mods.roll || f.j.stunt >= 0 || eta > ROLL_WARNING) return
    if (!timers.roll(clock, f.mods.roll)) return
    f.j.stunt = 0
    f.j.stuntDir = f.j.yawRate < 0 ? -1 : 1
  }

  return {
    assign, equip, victory, defend,
    advance(dt) { clock += dt },
    get hud() {
      const type = leader?.type, serial = leader?.serial
      if (!hud || xp !== hud.xp || serial !== hud.serial || type !== hud.type) {
        hud = { rank, xp, type, serial, next: commandThreshold(Math.min(MAX_RANK, rank + 1)) }
      }
      return hud
    },
  }
}
