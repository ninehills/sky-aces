import { balanced, endurance } from '../lib/perks.js'
import { bossPractice } from '../lib/carrier/practice.js'
import { strikePilot } from './assault.js'
import { createScene } from '../lib/eject/scene.js'
import { mulberry32 } from '../lib/eject/noise.js'
import { createPilot } from './pilot.js'
import { hz } from './series.js'
import { settingsFor, stock } from './tuning.js'

export function startTrial(trial) {
  const { trialSeed, duration, pair } = trial
  const values = { ...stock, ...pair.changes }
  const plan = values.plan === 'endurance' ? endurance : balanced
  const config = settingsFor(trial)
  const battle = pair.scenario === 'carrier'
  if (battle) config.campaign = bossPractice('carrier', plan)
  let frame = 0, firstHit = null, firstKill = null, damage = 0, repaired = 0
  const rewards = [], promotions = []
  const choose = mulberry32(trialSeed ^ 0xa76d1f8b)
  const scene = createScene(config, pool => {
    const effect = pool[Math.floor(choose() * pool.length)]
    rewards.push({ id: effect.id, frame: frame + 1 })
    return effect
  })
  scene.resize(320, 180)
  const fly = (battle ? strikePilot : createPilot)(trialSeed, values)
  const completed = () => scene.rescuing || scene.ended || frame >= duration * hz

  function advance(frames) {
    const end = Math.min(frame + frames, duration * hz)
    while (frame < end && !completed()) {
      if (scene.movie) scene.skipFilm()
      if (scene.ended) break
      fly(scene, frame, hz)
      const before = scene.hull
      scene.step(1 / hz)
      if (scene.promotion) {
        const id = plan[scene.promotion - 1]
        scene.promote(id)
        promotions.push({ frame: frame + 1, id })
      }
      frame++
      scene.takeSounds()
      if (firstKill == null && scene.kills) firstKill = frame / hz
      const delta = (scene.rescuing ? 0 : scene.hull) - before
      if (firstHit == null && delta < 0) firstHit = frame / hz
      damage += Math.max(0, -delta)
      repaired += Math.max(0, delta)
    }
    return completed()
  }

  function result() {
    const report = scene.rescuing ? scene.score.banner : scene.sortie
    const { total, missile, cannon, ally, bonus, hits, shots } = report
    const { enemyMissiles, incomingMissiles, alliedMissiles, enemyRounds, launched } = scene.did
    return {
      ...trial, frame, rank: scene.career.rank, xp: scene.career.xp, commander: scene.command.rank, promotions,
      seconds: frame / hz, cause: report.cause ?? (scene.match.victory ? 'victory' : battle ? 'timeout' : 'survived'),
      nodes: scene.match.nodes, droneShots: scene.boss?.droneShots ?? 0, autoRolls: scene.did.autoRolls,
      staminaMax: scene.ammo.staminaMax, stamina: scene.ammo.stamina,
      kills: total, rewards, missile, cannon, ally, bonus, shots, hits, damage, repaired,
      firstHit, firstKill, enemyFire: enemyMissiles, incomingMissiles, alliedMissiles, enemyRounds,
      rolls: scene.did.rolls, refused: scene.did.rollDenied,
      launched, evades: scene.evades, hull: scene.rescuing ? 0 : scene.hull,
    }
  }

  return { advance, result, scene, get frame() { return frame } }
}

export function runTrial(trial) {
  const flight = startTrial(trial)
  flight.advance(trial.duration * hz)
  return flight.result()
}
