import assert from 'node:assert/strict'
import { defaults, terrains } from '../src/controls.js'
import { experiments, schedule, hz } from '../src/lab/series.js'
import { settingsFor, stock, stockFor } from '../src/lab/tuning.js'
import { startTrial, runTrial } from '../src/lab/simulation.js'
import { groundPilot } from '../src/lab/ground-pilot.js'
import { strikePilot } from '../src/lab/assault.js'
import { prepareFlight, rollAll } from '../src/lib/departure.js'
import { MAX_RANK } from '../src/lib/career.js'
import { bossPractice, finalApproach } from '../src/lib/carrier/practice.js'
import { createScene } from '../src/lib/eject/scene.js'
import { createWorld, generateMap } from '../src/lib/eject/world.js'
import { DIAMETER } from '../src/lib/eject/radar.js'
import { BOMB_COUNT, CORE_HP, tactics } from '../src/lib/zhulong/rules.js'

const config = { ...defaults, finalBoss: 'zhulong', terrain: 'dunes', weather: 'clear', clouds: 0, timeOfDay: 'day', followPointer: false }
const radar = new Uint32Array(DIAMETER ** 2)
const width = 320, height = 180

function render(scene) {
  assert.equal(scene.render().length, width * height * 4)
}

function step(scene, count) {
  for (let i = 0; i < count; i++) {
    scene.step(1 / hz)
    scene.takeSounds()
  }
}

function bombing() {
  const scene = createScene({ ...config, enemyDifficulty: 'easy', playerType: 'bomber', campaign: bossPractice('zhulong') })
  scene.resize(width, height)
  step(scene, 1)
  assert.equal(scene.movie, 'arrival')
  assert.equal(scene.rewards.items[0].seconds, 5)
  const before = [scene.boss, scene.combatSeconds, scene.rewards]
  for (let i = 0; i < 3; i++) {
    step(scene, 2 * hz)
    render(scene)
  }
  assert.deepEqual([scene.boss, scene.combatSeconds, scene.rewards], before)
  scene.skipFilm()
  assert.equal(scene.movie, '')
  assert.equal(scene.boss.kind, 'zhulong')
  const { count, beasts } = scene.paintRadar(radar)
  assert.equal(count, 7)
  assert.equal(beasts, 4)
  assert.equal(scene.career.rank, MAX_RANK)
  for (const slot of [0, 1, 2, 3, 4, 5, 6, -1]) {
    scene.selectNode()
    assert.equal(scene.boss.selected, slot)
  }
  const first = scene.radar.foes[0]
  step(scene, 8 * hz)
  assert.ok(scene.boss.cover >= 0)
  assert.notEqual(first.x, scene.radar.foes[0].x)
  render(scene)
  step(scene, 4 * hz)
  assert.equal(scene.boss.action, 'beam')
  assert.equal(scene.boss.interceptions, 1)
  render(scene)
  step(scene, Math.round(2.3 * hz))
  assert.equal(scene.boss.beamHits, 0)
  assert.equal(scene.boss.wave, -1)
  assert.equal(scene.paintRadar(radar).beasts, 3)
  assert.equal(scene.boss.period, tactics.easy.cool + 3)
  const aim = scene.bombSight
  assert.equal(aim.slot, 6)
  assert.ok(aim.t > 1)
  scene.missile()
  assert.ok(scene.ammo.bombTime > 0)
  assert.equal(scene.bombSight.airborne, BOMB_COUNT)
  scene.missile()
  assert.equal(scene.did.bombs, BOMB_COUNT)
  scene.setKeys(0, -1, false)
  step(scene, Math.round(hz * 0.67))
  scene.setKeys(0, 0, false)
  render(scene)
  assert.ok(scene.ammo.bombEta > 0)
  step(scene, Math.ceil(aim.t * hz))
  const drop = scene.bombSight.impact
  for (const k of ['x','y','z','t']) assert.equal(aim[k], drop[k])
  assert.equal(scene.ammo.bombResult.hits, BOMB_COUNT)
  assert.equal(scene.ammo.bombResult.damage, CORE_HP - scene.boss.hp)
  assert.equal(scene.did.bombDamage, scene.ammo.bombResult.damage)
  assert.equal(scene.match.ground.bombHits, BOMB_COUNT)
  assert.equal(scene.match.ground.interceptions, 1)
  assert.equal(scene.did.launched, 0)
  assert.equal(scene.ammo.bombs, 0)
  step(scene, Math.ceil(scene.ammo.bombTime * hz) + 1)
  assert.equal(scene.ammo.bombs, BOMB_COUNT)
  scene.missile()
  assert.equal(scene.did.bombs, BOMB_COUNT * 2)
  console.log('通过烛龙进场、目标切换、挡炮、五弹齐投、落点和装填检查')
}

function terrainPasses() {
  for (const terrain of terrains) {
    const p = { ...config, terrain, playerType: 'bomber', foeFire: false, campaign: bossPractice('zhulong') }
    const map = generateMap(p)
    const world = createWorld()
    world.install(map, null)
    const scene = createScene(p, undefined, undefined, map)
    scene.resize(width, height)
    step(scene, 1)
    scene.skipFilm()
    for (let frame = 0; frame < 22 * hz; frame++) {
      if (frame === 1140) scene.setKeys(0.68, 0, false)
      if (frame === 1420) scene.setKeys(0, 0, false)
      step(scene, 1)
      if (frame % 24) continue
      const aim = scene.bombSight
      if (!aim) continue
      const j = scene.radar.me
      const rise = Math.min(38, Math.max(-50, j.vz * 0.74)) - 3
      const height = t => j.z - 2.5 + t * (rise - 9.5 * t)
      assert.equal(aim.z, world.groundAt(aim.x, aim.y))
      assert.ok(height(aim.t) <= aim.z + 1e-6)
      const stride = 0.125 / Math.hypot(j.vx, j.vy)
      for (let t = 0; t < aim.t - 1e-6; t += stride) {
        assert.ok(height(t) > world.groundAt(j.x + j.vx * t, j.y + j.vy * t), terrain + ' 的预测弹道穿过地形')
      }
    }
  }
  console.log('通过十种地形直飞与转弯时投弹光圈的首次触地检查')
}

function campaign() {
  const progress = finalApproach()
  const scene = createScene({ ...config, campaign: progress, enemyDifficulty: 'easy', playerType: 'fighter' })
  scene.resize(width, height)
  assert.equal(scene.promotion, MAX_RANK)
  assert.ok(scene.promote('recovery'))
  const c = progress.encounter
  assert.equal(c.stage, 'withdraw')
  assert.equal(scene.boss.samShots, 0)
  assert.ok(c.units.length && c.units.every(f => f.state === 3))
  const phases = new Set(), sounds = new Set(), actions = new Set()
  const pilot = groundPilot(35211)
  let tick = 0, impact = false, wave = false
  for (let i = 0; i < 420 * hz && !scene.ended; i++) {
    if (!scene.movie && !scene.rescuing) pilot(scene, tick++, hz)
    scene.step(1 / hz)
    for (const cue of scene.takeSounds()) sounds.add(cue.name ?? cue)
    if (!actions.has(c.action)) render(scene)
    if (c.wave >= 0 && !wave) {
      render(scene)
      wave = true
    }
    actions.add(c.action)
    phases.add(c.phase)
    if (c.impact && !impact) {
      render(scene)
      impact = true
    }
  }
  assert.ok(scene.ended && scene.match.victory)
  assert.deepEqual([...phases], [1, 2, 3])
  for (const action of ['track','lock','beam','vent','down']) assert.ok(actions.has(action), action)
  for (const sound of ['stomp','dragonCharge','dragonBeam','collapse','victory']) assert.ok(sounds.has(sound), sound)
  assert.ok(impact && wave)
  assert.equal(scene.match.boss, 'zhulong')
  assert.equal(c.stage, 'victory')
  assert.equal(scene.boss.hp, 0)
  assert.ok(scene.did.launched > 0 && scene.match.hits > 0)
  assert.equal(scene.did.bombs, 0)
  assert.equal(scene.did.enemyMissiles, scene.boss.samShots)
  const match = scene.match
  step(scene, hz)
  assert.deepEqual(scene.match, match)
  console.log('通过上将晋升、敌军撤离、三阶段战斗、冲击波、倒地与结算检查')
}

function replay() {
  const pairs = experiments('solo', 0.5, stock, 'zhulong')
  const trials = [...schedule({ rounds: 1, seed: 28243, duration: 600, pairs })]
  const sample = trials.filter(({ type, level }) =>
    type === 'bomber' && level === 'easy' || type === 'fighter' && level === 'medium' || type === 'interceptor' && level === 'hard')
  for (const trial of sample) {
    const expected = runTrial(trial)
    const flight = startTrial(trial)
    let losses = 0
    while (!flight.advance(48)) {
      if (losses !== flight.losses) {
        losses = flight.losses
        assert.equal(flight.scene.score.lives, 5 - losses)
        assert.equal(flight.scene.boss.kind, 'zhulong')
        assert.equal(flight.scene.career.rank, MAX_RANK)
      }
      if (flight.frame % (hz * 16) === 0) render(flight.scene)
    }
    assert.deepEqual(flight.result(), expected)
    assert.notEqual(expected.cause, 'timeout')
    if (trial.level === 'easy') assert.equal(expected.cause, 'victory')
    if (trial.level === 'hard') assert.ok(losses > 0)
  }
  const pair = experiments('solo', 0.5, { ...stock, attempts: 'one', vent: 150, warning: 125 }, 'zhulong')[0]
  const trial = { ...sample.find(t => t.level === 'hard'), pair }
  assert.ok(Math.abs(settingsFor(trial).dragonTactics.cool - tactics.hard.cool * 1.5) < 1e-9)
  const changed = experiments('solo', 0.5, { ...stock, killRewards: 'off', bombReload: 12, bombPower: 3 }, 'zhulong')[0]
  assert.deepEqual(changed.changes, { bombReload: 12, bombPower: 3 })
  const bomber = sample.find(t => t.type === 'bomber')
  const stockResult = runTrial(bomber)
  const tunedResult = runTrial({ ...bomber, pair: changed })
  assert.ok(tunedResult.bombDamage <= tunedResult.bombHits * 3)
  assert.ok(tunedResult.bombDamage < stockResult.bombDamage)
  const result = runTrial(trial)
  assert.equal(result.lives + result.deaths, 1)
  console.log('通过三机型试飞、弹射续战、分帧回放与单条命配置检查')
}

function randomFinale() {
  const map = generateMap(config)
  for (const [seed, opponent] of [[0, 'carrier'], [1, 'zhulong']]) {
    const setup = rollAll(config, 'finalBoss', defaults.clouds)
    const { settings, firstAircraft } = prepareFlight(setup, () => seed ? 0.45 : 0.12)
    assert.equal(settings.finalBoss, 'random')
    assert.equal(firstAircraft, seed ? 'interceptor' : 'fighter')
    const campaign = finalApproach()
    const options = { ...config, campaign, firstAircraft, playerType: settings.playerType, crash: true,
      finalBoss: settings.finalBoss, ingressSeed: seed, enemyDifficulty: 'easy', stunts: false, foeFire: false }
    const scene = createScene(options, undefined, () => ({ type: 'bomber' }), map)
    scene.resize(width, height)
    assert.equal(scene.ammo.type, firstAircraft)
    assert.equal(campaign.encounter, null)
    assert.equal(scene.promotion, MAX_RANK)
    assert.ok(scene.promote('recovery'))
    const battle = campaign.encounter
    assert.equal(battle.kind, opponent)
    const fly = (seed ? groundPilot : strikePilot)(3365)
    let frame = 0
    const damage = () => battle.units.some(u => u.structure && u.hp < u.hpMax)
    for (let i = 0; i < hz * 50 && !damage(); i++) {
      if (scene.movie) scene.skipFilm()
      if (battle.stage === 'siege' || battle.stage === 'shield') fly(scene, frame++, hz)
      step(scene, 1)
    }
    assert.ok(damage(), opponent)
    scene.setFire(false)
    scene.setKeys(0, 1, false)
    for (let i = 0; i < 30 * hz && !scene.rescuing; i++) step(scene, 1)
    assert.ok(scene.rescuing)
    scene.setKeys(0, 0, false)
    for (let i = 0; i < 16 * hz && scene.rescuing; i++) step(scene, 1)
    assert.equal(scene.score.lives, 4)
    assert.ok(!scene.rescuing)
    assert.equal(scene.ammo.type, 'bomber')
    assert.equal(scene.match.boss, opponent)
    assert.equal(campaign.encounter, battle)
    assert.ok(damage())
  }
  console.log('通过随机首架、晋升上将抽取两种最终战、弹射换机与保留损伤检查')
}

function pairedTrials() {
  const preset = stockFor('zhulong')
  const pairs = experiments('custom', 0.5, { ...preset, bombReload: 9, bombPower: 10 }, 'zhulong')
  const tasks = [...schedule({ rounds: terrains.length, seed: 854123, duration: 600, type: 'bomber', level: 'medium', pairs })]
  for (const [index, terrain] of terrains.entries()) {
    const [first, second] = tasks.slice(index * 2, index * 2 + 2)
    const a = settingsFor(first), b = settingsFor(second)
    assert.equal(a.terrain, terrain)
    for (const key of ['terrain', 'ingressSeed', 'seed', 'weather', 'timeOfDay', 'clouds']) assert.equal(a[key], b[key])
    assert.deepEqual(b.dragonTactics, a.dragonTactics)
    assert.deepEqual([b.bombPower, b.bombReload], [10, 9])
    if (index === 1) for (const trial of [first, second]) {
      const flight = runTrial(trial)
      assert.ok(flight.bombHits > 0 && flight.bombDamage > 0)
      assert.notEqual(flight.cause, 'timeout')
    }
  }
  console.log('通过烛龙专项十种地形轮换与同一环境的投弹对照试飞')
}

bombing()
terrainPasses()
campaign()
replay()
pairedTrials()
randomFinale()
