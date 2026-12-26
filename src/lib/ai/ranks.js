import { canRoll, spendStamina } from '../eject/roll.js'
import { ranks, MAX_RANK, commandThreshold } from '../career.js'
import { baseline, trainPilot, passiveTimers, ROLL_WARNING } from '../perks.js'

export { ranks }
export const eliteRank = 4
const cost = commandThreshold(MAX_RANK)

function grade(xp) {
  let rank = 0
  while (rank < MAX_RANK && xp >= commandThreshold(rank + 1)) rank++
  return rank
}

export function createCommand() {
  const posts = []
  let count = 0, earned = 0, clock = 0, hud = null
  const current = () => Math.min(count - 1, Math.floor(earned / cost))
  const progress = index => Math.min(cost, Math.max(0, earned - index * cost))

  function equip(f) {
    const post = posts[f.post]
    if (post?.pilot !== f) return
    const rank = grade(progress(f.post))
    trainPilot(f, rank)
    post.timers.learn(post.mods, f.mods, clock)
    post.mods = f.mods
    f.leader = f.post === current()
    hud = null
  }

  function assign(foes) {
    if (count === foes.length && foes.every(f => posts[f.post]?.pilot === f)) return
    const free = new Set(foes)
    count = foes.length
    const retained = []
    for (const post of posts) {
      if (free.delete(post.pilot)) retained.push(post.pilot)
      post.pilot = null
    }
    for (let i = 0; i < count; i++) {
      const post = posts[i] ??= { type: null, pilot: null, timers: passiveTimers(), mods: baseline }
      const pilot = retained[i] ?? [...free].find(f => f.type === post.type) ?? free.values().next().value
      free.delete(pilot)
      post.type = pilot.type
      post.pilot = pilot
      pilot.post = i
      equip(post.pilot)
    }
    hud = null
  }

  function victory(foes, serial, player, time) {
    if (!serial || !count) return null
    const pilot = foes.find(f => f.serial === serial)
    if (pilot) {
      pilot.victories++
      if (!pilot.state && pilot.hp < pilot.hpMax && posts[pilot.post].timers.heal(clock, pilot.mods.recovery)) {
        pilot.hp = Math.min(pilot.hpMax, pilot.hp + 1)
      }
    }
    if (earned < count * cost) {
      const first = current()
      earned = Math.min(count * cost, earned + (player ? 6 : 4))
      for (let i = first; i <= current(); i++) {
        const f = posts[i].pilot
        const previous = f.rank
        equip(f)
        if (f.rank !== previous) f.promoted = time
      }
    }
    if (!pilot) return null
    return { type: pilot.type, serial, rank: pilot.rank, victories: pilot.victories, leader: pilot.leader }
  }

  function defend(f, eta) {
    if (!f.mods.roll || f.j.stunt >= 0 || eta > ROLL_WARNING) return
    if (!canRoll(f.j, f.type) || !posts[f.post].timers.roll(clock, f.mods.roll)) return
    spendStamina(f.j, f.type)
    f.j.stunt = 0
    f.j.stuntDir = f.j.yawRate < 0 ? -1 : 1
  }

  return {
    assign, equip, victory, defend,
    advance(dt) { clock += dt },
    get hud() {
      if (hud) return hud
      const i = current()
      const leader = posts[i]?.pilot
      const xp = i < 0 ? 0 : progress(i)
      const rank = grade(xp)
      hud = {
        rank, xp, serial: leader?.serial, type: leader?.type,
        next: commandThreshold(Math.min(MAX_RANK, rank + 1)),
        count, generals: Math.min(count, Math.floor(earned / cost)), totalXP: earned,
      }
      return hud
    },
  }
}
