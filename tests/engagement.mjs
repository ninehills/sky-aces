import assert from 'node:assert/strict'
import { defaults } from '../src/controls.js'
import { aircraft, lockTimes } from '../src/lib/aircraft.js'
import { MISSILE_RANGE } from '../src/lib/gunnery.js'
import { createScene } from '../src/lib/eject/scene.js'
import { DIAMETER } from '../src/lib/eject/radar.js'
import { pack } from '../src/lib/palette.js'
import { startTrial, runTrial } from '../src/lab/simulation.js'
import { stock, invalid } from '../src/lab/tuning.js'
import { experiments, schedule, runCount, summarize } from '../src/lab/series.js'

const hz = 120
const common = {
  ...defaults, terrain: 'ocean', weather: 'clear', clouds: 0, timeOfDay: 'day', stunts: false,
  intro: false, followPointer: false, enemyDifficulty: 'hard', killRewards: false,
  enemies: 1, interceptors: 0, bombers: 0,
}

function fly(p) {
  const scene = createScene(p)
  scene.resize(320, 180)
  scene.setKeys(0.01, 0, false)
  scene.setKeys(0, 0, false)
  return scene
}

const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z)

function readScope(scene) {
  const pixels = new Uint32Array(DIAMETER ** 2)
  const reading = scene.paintRadar(pixels)
  const shadow = pack(4, 16, 36), red = pack(255, 107, 95)
  const ring = [-1, 1, -DIAMETER, DIAMETER]
  const hollow = pixels.reduce((n, value, i) => n + Number(value === shadow && ring.every(step => pixels[i + step] === red)), 0)
  return { ...reading, hollow }
}

function launch(type) {
  const scene = fly({ ...common, playerType: type, foeFire: false })
  let acquired, released, down
  for (let i = 0; i < 20 * hz; i++) {
    const { me, foes: [target], lock, locked } = scene.radar
    const range = distance(me, target)
    if (i === 0) assert.ok(range > MISSILE_RANGE)
    if (range > MISSILE_RANGE) {
      assert.equal(lock, -1)
      assert.equal(target.visible, false)
    }
    if (lock === 0 && acquired == null) acquired = i
    if (locked && !released) {
      assert.equal(target.visible, true)
      assert.equal(readScope(scene).hollow, 0)
      assert.ok(range > 1400 && range <= MISSILE_RANGE)
      assert.equal(scene.tracked.range, Math.round(range))
      assert.ok(Math.abs((i - acquired) / hz - lockTimes[type]) < 1.1 / hz)
      scene.missile()
      released = i
    }
    if (scene.kills) {
      assert.equal(scene.sortie.missile, 1)
      if (down == null) {
        down = i
        assert.equal(readScope(scene).count, 0)
      }
      if (target.state === 0) {
        assert.equal(readScope(scene).hollow, 1)
        assert.ok(range > MISSILE_RANGE)
        assert.ok(down > released)
        return
      }
    }
    scene.step(1 / hz)
  }
  assert.fail('未在指定时间内完成远程截击及补位 ' + type)
}

function repair(type, hp, interval) {
  const params = { ...common, playerType: type, foeFire: true }
  const scene = fly(params)
  const step = () => scene.step(1 / hz)
  assert.equal(scene.hullMax, hp)
  let fired = false
  for (let i = 0; i < hz * 25 && scene.hull === hp; i++) {
    step()
    const { me, foes: [target] } = scene.radar
    if (type === 'bomber') assert.equal(scene.did.lock, 0)
    if (!fired && target.launched) {
      const range = distance(me, target)
      assert.ok(range > 1200 && range <= MISSILE_RANGE)
      fired = true
    }
  }
  assert.ok(fired && scene.hull > 0 && scene.hull <= hp - 2)
  const damaged = scene.hull
  assert.equal(scene.repairProgress, 0)
  const ceasefire = { ...params, enemies: 0, foeFire: false }
  scene.setParams(ceasefire)
  for (let n = 0; n < 2; n++) {
    for (let i = 0; i < interval * hz - 1; i++) step()
    assert.equal(scene.hull, damaged + n)
    assert.ok(scene.repairProgress > 0.995)
    step()
    assert.equal(scene.hull, damaged + n + 1)
  }
  scene.setParams({ ...ceasefire, autoRepair: false })
  for (let i = 0; i <= interval * hz; i++) step()
  assert.equal(scene.hull, damaged + 2)
  assert.equal(scene.repairProgress, 0)
}

function ingress() {
  for (const { type, prop } of aircraft) {
    const scene = fly({ ...common, enemies: 0, [prop]: 10, playerType: type })
    const { me, foes } = scene.radar
    assert.equal(foes.length, 10)
    assert.deepEqual(readScope(scene), {
      count: foes.length, hollow: foes.length, yaw: me.yaw,
      nearest: Math.round(Math.min(...foes.map(f => distance(me, f)))),
    })
    for (const f of foes) {
      assert.equal(f.visible, false)
      assert.ok(distance(me, f) > MISSILE_RANGE && f.type === type)
      assert.ok((me.x - f.x) * f.vx + (me.y - f.y) * f.vy > 0)
      assert.ok(foes.every(other => f === other || distance(f, other) > 65))
    }
  }
}

function replay() {
  const trials = schedule({ seed: 9711, rounds: 1, duration: 24, pairs: [lockTimes] })
  let rewards = 0
  for (const trial of trials) {
    const expected = runTrial(trial)
    const flight = startTrial(trial)
    while (!flight.advance(168)) flight.scene.render()
    assert.deepEqual(flight.result(), expected)
    assert.ok(expected.enemyFire >= expected.incomingMissiles)
    assert.equal(expected.kills, expected.cannon + expected.missile + expected.ally + expected.bonus)
    assert.equal(expected.rewards.length, expected.missile + expected.cannon)
    if (trial.type === 'bomber') assert.equal(expected.launched, 0)
    rewards += expected.rewards.length
  }
  assert.ok(rewards > 0)
}

function configuredRuns() {
  const values = {
    ...stock, interceptor_roll: 7, fighter_roll: 3, bomber_roll: 1, plan: 'endurance', rest: 0.4, refill: 4,
    terrain: 'city', weather: 'rain', timeOfDay: 'dawn', clouds: 40, pilotError: 60, decision: 125,
    interceptor_hp: 12, interceptor_repairInterval: 3, interceptor_speed: 131, interceptor_gunRate: 29,
    interceptor_ammo: 330, interceptor_missiles: 9, reload: 2, autoRepair: 'off', killRewards: 'off',
    enemies: 2, interceptors: 0, bombers: 4, allyDifficulty: 'hard', samTempo: 150, droneTempo: 175,
  }
  for (const scenario of ['patrol', 'carrier']) {
    assert.equal(invalid(values, scenario), '')
    const pairs = experiments('roll', 0.55, values, scenario)
    const config = { seed: 854123, type: 'interceptor', level: 'hard', rounds: 1, duration: 18, pairs }
    const trials = Array.from(schedule(config))
    assert.equal(runCount(config), 2)
    assert.equal(trials.length, 2)
    assert.equal(trials[0].trialSeed, trials[1].trialSeed)
    const results = []
    for (const trial of trials) {
      const flight = startTrial(trial)
      const scene = flight.scene
      const old = trial.pair.variant === 'old'
      const boss = scenario === 'carrier'
      assert.equal(scene.aircraft.hp, boss ? 14 : 12)
      assert.equal(scene.aircraft.repairInterval, 3)
      assert.equal(scene.aircraft.speed, 131)
      assert.equal(scene.ammo.staminaMax, boss ? 228 : 120)
      assert.equal(scene.ammo.cost, 120 / (old ? 4 : 7))
      assert.equal(scene.ammo.rolls, boss ? old ? 7 : 13 : old ? 4 : 7)
      if (!boss) {
        assert.equal(scene.aircraft.lockTime, 0.55)
        assert.equal(scene.aircraft.gunRate, 29)
        assert.equal(scene.radar.foes.length, 6)
        assert.equal(scene.aircraft.missiles, 9)
        assert.equal(scene.aircraft.ammo, 330)
        assert.equal(scene.aircraft.reload, 2)
      }
      while (!flight.advance(96)) scene.render()
      const final = flight.result()
      assert.equal(final.rewards.length, 0)
      assert.deepEqual(final, runTrial(JSON.parse(JSON.stringify(trial))))
      results.push(final)
    }
    for (const pair of pairs) assert.equal(summarize(results, pair, null, null).count, 1)
    const self = experiments('custom', 0.55, values, scenario)
    const samples = Array.from(schedule({ ...config, pairs: self }))
    const [normal, customized] = samples.map(t => startTrial(t).scene)
    assert.equal(normal.ammo.staminaMax, 120)
    assert.equal(normal.ammo.cost, 24)
    assert.equal(customized.ammo.cost, 120 / 7)
    assert.equal(normal.aircraft.hp, scenario === 'carrier' ? 8 : 7)
  }
}

assert.deepEqual(lockTimes, { fighter: 0.8, interceptor: 0.5 })
ingress()
launch('interceptor')
launch('fighter')
repair('interceptor', 7, 4)
repair('fighter', 9, 5)
repair('bomber', 18, 6)
console.log('通过全图雷达、先雷达后目视入场、远程锁定与击落、敌机补位、分机型连续回血和关闭回血验证')
configuredRuns()
console.log('通过自定义机型、气象、翻滚体力、晋升与母舰专项模拟回放验证')
replay()
console.log('通过三机型三档难度的随机奖励抽取、实战帧回放及结果一致性验证')
