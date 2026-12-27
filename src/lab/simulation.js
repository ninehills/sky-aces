import { selectPromotion } from '../lib/promotion.js'
import { balanced, endurance } from '../lib/perks.js'
import { bossPractice } from '../lib/carrier/practice.js'
import { groundPilot } from './ground-pilot.js'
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
  const dragon = pair.scenario === 'zhulong'
  const battle = pair.scenario === 'carrier' || dragon
  if (battle) config.campaign = bossPractice(pair.scenario, plan)
  const multi = battle && values.attempts === 'five'
  const deaths = []
  let frame = 0, firstHit = null, firstKill = null, damage = 0, repaired = 0
  const rewards = [], promotions = []
  const choose = mulberry32(trialSeed ^ 0xa76d1f8b)
  const scene = createScene(config, pool => {
    const effect = pool[Math.floor(choose() * pool.length)]
    rewards.push({ id: effect.id, frame: frame + 1 })
    return effect
  })
  scene.resize(320, 180)
  const fly = (dragon ? groundPilot : battle ? strikePilot : createPilot)(trialSeed, values)
  const completeBattle = () => battle && (!config.campaign.encounter.body.hp || !scene.score.lives)
  const completed = () => (!multi && scene.rescuing) || completeBattle() || scene.ended || frame >= duration * hz

  function advance(frames) {
    const end = Math.min(frame + frames, duration * hz)
    while (frame < end && !completed()) {
      if (scene.movie) scene.skipFilm()
      if (scene.ended) break
      const grounded = scene.rescuing
      if (!grounded) fly(scene, frame, hz)
      const before = scene.hull
      scene.step(1 / hz)
      if (scene.promotion) {
        const id = selectPromotion(scene.career, plan)
        if (!scene.promote(id)) throw new Error('试飞晋升选择无效')
        promotions.push({ frame: frame + 1, id })
      }
      frame++
      scene.takeSounds()
      if (battle && !grounded && scene.rescuing) deaths.push({ frame, cause: scene.score.banner.cause })
      if (battle && grounded) continue
      if (firstKill == null && scene.kills) firstKill = frame / hz
      const delta = (scene.rescuing ? 0 : scene.hull) - before
      if (firstHit == null && delta < 0) firstHit = frame / hz
      damage += Math.max(0, -delta)
      repaired += Math.max(0, delta)
    }
    return completed()
  }

  function result() {
    const report = battle ? scene.match : scene.rescuing ? scene.score.banner : scene.sortie
    const boss = scene.boss
    const summary = battle ? {
      counters: scene.counters, deaths: deaths.length, lost: deaths, lives: (multi ? 5 : 1) - deaths.length,
      ...(dragon ? {
        dragonHp: boss.hp, samShots: boss.samShots, beams: boss.beams, beamHits: boss.beamHits,
        waveHits: boss.waveHits, sweepHits: boss.sweepHits, interruptions: boss.interrupts, interceptions: boss.interceptions,
        salvos: boss.salvos, bombs: scene.did.bombs, bombHits: scene.did.bombHits, bombDamage: scene.did.bombDamage,
      } : {
        droneRounds: boss.droneRounds, deployed: boss.deployed, carrierHp: boss.hp,
        samShots: boss.nodes.reduce((n, node) => n + node.launched, 0),
      }),
    } : null
    const outcome = scene.match.victory ? 'victory' : deaths.length && (!multi || !scene.score.lives) ? deaths.at(-1).cause : 'timeout'
    const { total, missile, cannon, ally, bonus, hits, shots } = report
    const { enemyMissiles, incomingMissiles, alliedMissiles, enemyRounds, launched } = scene.did
    return {
      ...trial, ...summary, frame, rank: scene.career.rank, xp: scene.career.xp, commander: scene.command.rank, promotions,
      seconds: frame / hz, cause: battle ? outcome : report.cause ?? 'survived',
      nodes: scene.match.nodes, droneShots: boss?.droneShots ?? 0, autoRolls: scene.did.autoRolls,
      staminaMax: scene.ammo.staminaMax, stamina: scene.ammo.stamina,
      kills: total, rewards, missile, cannon, ally, bonus, shots, hits, damage, repaired,
      firstHit, firstKill, enemyFire: enemyMissiles, incomingMissiles, alliedMissiles, enemyRounds,
      rolls: scene.did.rolls, refused: scene.did.rollDenied,
      launched, evades: scene.evades, hull: scene.rescuing ? 0 : scene.hull,
    }
  }

  return { advance, result, scene, get losses() { return deaths.length }, get frame() { return frame } }
}

export function runTrial(trial) {
  const flight = startTrial(trial)
  flight.advance(trial.duration * hz)
  return flight.result()
}
