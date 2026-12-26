import { balanced } from '../lib/perks.js'
import { defaults } from '../controls.js'
import { createScene } from '../lib/eject/scene.js'
import { mulberry32 } from '../lib/eject/noise.js'
import { createPilot } from './pilot.js'
import { hz } from './series.js'
import { combatProfile } from './tactics.js'

export function startTrial(trial) {
  const { type, level, trialSeed, duration, pair } = trial
  const config = {
    ...defaults, terrain: 'ocean', weather: 'clear', timeOfDay: 'day', clouds: 0,
    followPointer: false, playerType: type, enemyDifficulty: level, allyDifficulty: 'medium',
    enemyTactics: combatProfile(level, pair.ai), allyTactics: combatProfile('medium', pair.ai),
    ingressSeed: trialSeed, killRewards: true, autoRepair: true, lockTimes: pair,
  }
  let frame = 0, firstHit = null, firstKill = null, damage = 0, repaired = 0
  const rewards = [], promotions = []
  const choose = mulberry32(trialSeed ^ 0xa76d1f8b)
  const scene = createScene(config, pool => {
    const effect = pool[Math.floor(choose() * pool.length)]
    rewards.push({ id: effect.id, frame: frame + 1 })
    return effect
  })
  scene.resize(320, 180)
  const fly = createPilot(trialSeed)
  const completed = () => scene.rescuing || frame >= duration * hz

  function advance(frames) {
    const end = Math.min(frame + frames, duration * hz)
    while (frame < end && !scene.rescuing) {
      fly(scene, frame, hz)
      const before = scene.hull
      scene.step(1 / hz)
      if (scene.promotion) {
        const id = balanced[scene.promotion - 1]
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
      seconds: frame / hz, cause: report.cause ?? 'survived',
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
