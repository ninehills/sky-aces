import assert from 'node:assert/strict'
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads'
import { defaults } from '../src/controls.js'
import { createScene } from '../src/lib/eject/scene.js'
import { generateMap } from '../src/lib/eject/world.js'
import { mulberry32 } from '../src/lib/eject/noise.js'
import { balanced, endurance } from '../src/lib/perks.js'
import { selectPromotion } from '../src/lib/promotion.js'
import { createPilot } from '../src/lab/pilot.js'
import { strikePilot } from '../src/lab/assault.js'
import { groundPilot } from '../src/lab/ground-pilot.js'
import { hz } from '../src/lab/series.js'

const pilots = { carrier: strikePilot, zhulong: groundPilot }
const settings = {
  ...defaults, terrain: 'ocean', weather: 'clear', timeOfDay: 'day', clouds: 0, followPointer: false,
  killRewards: true, autoRepair: true, allyDifficulty: 'medium',
}

function play({ type, level, seed, reserves, stamina, finalBoss }, map) {
  const fly = createPilot(seed)
  const choose = stream => pool => pool[Math.floor(stream() * pool.length)]
  const scene = createScene({ ...settings, finalBoss, playerType: type, enemyDifficulty: level, ingressSeed: seed },
    choose(mulberry32(seed ^ 0xa76d1f8b)), choose(mulberry32(seed ^ 8739999)), map)
  scene.resize(320, 180)
  const grades = [], deaths = []
  let waiting = false, peak = 0, battle = 0, startLives = 0, attack = null
  for (let n = 0; n < 2100 * hz && !scene.ended; n++) {
    if (scene.movie) {
      scene.skipFilm()
      continue
    }
    if (!scene.rescuing) {
      if (attack) attack(scene, battle++, hz)
      else fly(scene, n, hz)
    }
    scene.step(1 / hz)
    scene.takeSounds()
    if (scene.rescuing && !waiting) {
      deaths.push({ time: Math.round(scene.combatSeconds), cause: scene.score.banner?.cause, rank: scene.career.rank })
    }
    waiting = scene.rescuing
    if (scene.promotion) {
      grades.push(Math.round(scene.combatSeconds))
      const choice = reserves && scene.career.options.includes('life') ? 'life' : selectPromotion(scene.career, stamina ? endurance : balanced)
      assert.ok(scene.promote(choice))
      const target = scene.match.boss
      if (target) {
        if (finalBoss !== 'random') assert.equal(target, finalBoss)
        attack = pilots[target](seed)
        startLives = scene.score.lives
      }
    }
    peak = Math.max(peak, scene.score.total)
  }
  const result = scene.match
  assert.equal(result.rank, grades.length)
  assert.equal(result.lives + deaths.length, result.extraLives + 5)
  assert.ok(result.lives <= 8 && result.lives >= 0)
  return {
    type, level, seed, reserves, stamina, rank: result.rank, xp: scene.career.xp, kills: result.total,
    peak, score: result.points, seconds: result.seconds, win: result.victory, ended: scene.ended,
    finalBoss, boss: result.boss, ground: result.ground,
    startLives, lives: result.lives, grades, deaths, rolls: scene.did.rolls, refused: scene.did.rollDenied,
    auto: scene.did.autoRolls, evades: scene.evades, missiles: scene.did.incomingMissiles,
    droneMissiles: scene.boss?.droneShots ?? 0,
  }
}

if (!isMainThread) {
  const map = generateMap(settings)
  for (const task of workerData) parentPort.postMessage(play(task, map))
} else {
  const samples = Number(process.argv[2] ?? 8)
  const count = Number(process.argv[3] ?? 4)
  assert.ok(Number.isInteger(count) && count >= 1 && count <= 16)
  assert.ok(Number.isInteger(samples) && samples > 0)
  const finalBoss = process.argv.find(arg => arg.startsWith('--boss='))?.slice(7) ?? defaults.finalBoss
  assert.ok(finalBoss === 'random' || Object.hasOwn(pilots, finalBoss), '未知的最终战')
  const jobs = []
  const rng = mulberry32(854123)
  for (let index = 0; index < samples; index++) {
    const seed = Math.floor(rng() * 2 ** 32)
    for (const type of ['fighter', 'interceptor', 'bomber', 'random']) {
      for (const level of ['easy', 'medium', 'hard']) {
        for (const reserves of [false, true]) {
          jobs.push({ type, level, seed, finalBoss, reserves, stamina: false })
          if (process.argv.includes('--stamina')) jobs.push({ type, level, seed, finalBoss, reserves, stamina: true })
        }
      }
    }
  }
  const pools = Array.from({ length: count }, () => [])
  for (const [i, task] of jobs.entries()) pools[(i + Math.floor(i / 12)) % count].push(task)
  await Promise.all(pools.map(tasks => new Promise((resolve, reject) => {
    const worker = new Worker(new URL(import.meta.url), { workerData: tasks })
    worker.on('message', row => console.log(JSON.stringify(row)))
    worker.on('error', reject)
    worker.on('exit', code => code === 0 ? resolve() : reject(new Error('模拟进程退出 ' + code)))
  })))
}
