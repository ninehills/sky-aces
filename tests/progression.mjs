import assert from 'node:assert/strict'
import { defaults } from '../src/controls.js'
import { aircraft } from '../src/lib/aircraft.js'
import { selectPromotion } from '../src/lib/promotion.js'
import { balanced, endurance, passiveNames } from '../src/lib/perks.js'
import { createScene, createCampaign } from '../src/lib/eject/scene.js'
import { generateMap } from '../src/lib/eject/world.js'
import { mulberry32 } from '../src/lib/eject/noise.js'
import { createPilot } from '../src/lab/pilot.js'

const hz = 120
const settings = {
  ...defaults, terrain: 'ocean', weather: 'clear', clouds: 0, timeOfDay: 'day',
  followPointer: false, allyDifficulty: 'medium', enemyDifficulty: 'medium',
  killRewards: true, autoRepair: true, playerType: 'random',
}
const quiet = { ...settings, enemies: 0, interceptors: 0, bombers: 0, stunts: false, foeFire: false, killRewards: false }
const thresholds = [0, 43, 97, 162, 238, 325, 423, 532, 652, 783, 925]
const tick = (scene, frames) => {
  for (let f = 0; f < frames; f++) scene.step(1 / hz)
}
const protection = scene => scene.rewards?.items.find(item => item.effect.id === 'immune')?.seconds ?? 0

function fullCampaign() {
  const seed = 3000348850
  const rewards = mulberry32(seed ^ 0xa76d1f8b)
  const planes = mulberry32(seed ^ 8739999)
  const campaign = createCampaign(undefined, { seed })
  const scene = createScene({ ...settings, campaign, ingressSeed: seed },
    pool => pool[Math.floor(rewards() * pool.length)], pool => pool[Math.floor(planes() * pool.length)])
  scene.resize(320, 180)
  const fly = createPilot(seed)
  let promotions = 0, graduated = 0, ejected = null, relief = 0, manual = 0
  let lastCommander = scene.command
  let auto = 0, repairs = 0
  for (let frame = 0; frame < hz * 1500; frame++) {
    if (!scene.rescuing) fly(scene, frame, hz)
    const before = scene.career
    const evades = scene.evades
    scene.step(1 / hz)
    const sounds = scene.takeSounds()
    if (scene.evades > evades) manual++
    if (before.rank >= 8 && before.roll === 0 && scene.career.roll > 0) {
      assert.equal(scene.evades, evades)
      assert.ok(!sounds.includes('slowmo'))
      assert.ok(!protection(scene))
      auto++
    }
    if (before.heal === 0 && scene.career.heal > 0) {
      assert.ok(scene.career.rank >= 9)
      assert.equal(scene.career.heal, scene.career.rank === 9 ? 15 : 8)
      repairs++
    }
    if (scene.command !== lastCommander) {
      assert.ok(scene.command.totalXP >= lastCommander.totalXP)
      if (scene.command.serial !== lastCommander.serial) {
        const leader = scene.radar.foes.find(f => f.leader)
        if (scene.command.generals === lastCommander.generals) assert.equal(leader.type, lastCommander.type)
        assert.equal(leader.serial, scene.command.serial)
        assert.equal(leader.rank, scene.command.rank)
        if (leader.rank) relief++
      }
      lastCommander = scene.command
    }
    if (scene.rescuing) {
      if (!ejected) ejected = { career: scene.career, clock: scene.combatSeconds }
      assert.equal(scene.combatSeconds, ejected.clock)
      assert.equal(scene.kills, 0)
      assert.equal(scene.career, ejected.career)
      continue
    }
    ejected = null
    if (scene.promotion) {
      const rank = scene.promotion
      assert.equal(rank, ++promotions)
      assert.ok(scene.career.xp >= thresholds[rank])
      assert.equal(scene.radar.foes.length, rank + 2)
      const before = [scene.combatSeconds, scene.radar, scene.hull, scene.rewards, scene.career, scene.score, scene.hour]
      const { options } = scene.career
      assert.equal(options.length, 3)
      assert.equal(new Set(options).size, 3)
      assert.equal(scene.promote(Object.keys(passiveNames).find(key => !options.includes(key))), false)
      scene.missile()
      scene.roll()
      tick(scene, hz)
      assert.deepEqual([scene.combatSeconds, scene.radar, scene.hull, scene.rewards, scene.career, scene.score, scene.hour], before)
      const left = protection(scene)
      const key = selectPromotion(scene.career, balanced)
      assert.equal(scene.promote(key), true)
      assert.equal(scene.promote(key), false)
      assert.equal(scene.career.rank, rank)
      assert.equal(scene.career.current, thresholds[rank])
      assert.equal(scene.career.next, thresholds[Math.min(rank + 1, 10)])
      assert.equal(scene.career.xp, before[4].xp)
      assert.equal(scene.career.last, key)
      assert.equal(scene.hull, scene.hullMax)
      assert.equal(scene.condition.loss, 0)
      assert.equal(scene.ammo.rounds, scene.aircraft.ammo)
      assert.equal(scene.ammo.missiles, scene.aircraft.missiles)
      assert.ok(protection(scene) >= Math.max(5, left))
      if (rank === 8) assert.equal(scene.career.roll, 45)
      if (rank === 9) assert.equal(scene.career.heal, 0)
      if (rank === 10) {
        graduated = scene.combatSeconds
        assert.equal(scene.career.heal, Math.min(8, before[4].heal))
      }
      const { allies, foes } = scene.radar
      if (rank === 10) {
        assert.equal(scene.boss.stage, 'withdraw')
        assert.ok(foes.every(f => f.state === 3 && !f.atk))
      } else {
        assert.equal(foes.length, 3 + rank)
        assert.equal(foes.filter(f => f.leader).length, 1)
        assert.equal(foes.filter(f => f.rank === 10).length, scene.command.generals)
        assert.ok(foes.every(f => f.leader || f.rank === 10 || f.rank === 0 && !Object.keys(f.perks).length))
      }
      assert.ok(allies.every(f => f.rank === Math.floor(rank / 2)))
      assert.equal(scene.render().length, 320 * 180 * 4)
    }
    if (scene.ended || graduated && scene.combatSeconds >= graduated + 60) break
  }
  assert.equal(promotions, 10)
  assert.equal(scene.career.xp, thresholds[10])
  assert.ok(relief > 0 && auto > 0 && manual > 0 && repairs > 0)
  assert.equal(auto, scene.did.autoRolls)
  assert.equal(repairs, scene.did.killRepairs)
  const restart = createScene({ ...settings, campaign })
  assert.equal(restart.career, scene.career)
  assert.equal(restart.command.xp, lastCommander.xp)
  assert.deepEqual(restart.boss, scene.boss)
  assert.equal(restart.radar.foes.filter(f => f.type === 'node').length, 5)
  const home = createScene(settings)
  assert.deepEqual([home.career.rank, home.career.xp, home.command.xp, home.radar.foes.length], [0, 0, 0, 3])
  console.log('随机奖励战局通过，满级实战秒数', graduated.toFixed(1), '长机换代', relief, '自动翻滚', auto, '击杀回血', repairs)
}

function switches() {
  const campaign = createCampaign(undefined, { seed: 10931 })
  const scene = createScene({ ...quiet, foeFire: true, campaign, playerType: 'fighter' })
  scene.resize(300, 180)
  const path = ['speed', 'precision', 'payload', 'lock', 'payload', 'lock', 'hull', 'roll', 'hull', 'roll']
  for (let n = 0; n < path.length; n++) {
    for (let j = 0; j < 120 && !scene.promotion; j++) campaign.career.kill('fighter')
    assert.ok(scene.promote(path[n]))
    assert.equal(scene.radar.foes.length, 0)
    assert.equal(protection(scene), 5)
    if (n === 7) {
      tick(scene, 5 * hz - 1)
      assert.equal(protection(scene), 1)
      tick(scene, 1)
      assert.equal(protection(scene), 0)
      tick(scene, 25 * hz)
      assert.equal(scene.career.roll, 15)
    }
  }
  assert.equal(scene.career.roll, 15)
  for (const model of aircraft) {
    scene.setParams({ ...quiet, playerType: model.type })
    const stats = scene.aircraft
    assert.equal(stats.hp, { fighter: 14, interceptor: 11, bomber: 29 }[model.type])
    assert.equal(stats.speed, model.speed * 1.05)
    assert.equal(stats.missiles, model.missiles ? model.missiles + 2 : 0)
    assert.equal(stats.mods.spread, 0.8)
    if (model.missiles) assert.ok(Math.abs(stats.lockTime - (model.type === 'fighter' ? 0.64 : 0.4)) < 1e-7)
    else assert.equal(stats.mods.tracking, 1.3)
  }
  const saved = scene.career
  scene.drill('target')
  tick(scene, 4 * hz)
  assert.equal(scene.career, saved)
  assert.equal(scene.radar.foes.length, 1)
  assert.equal(scene.aircraft.hp, 9)
  scene.drill('')
  assert.equal(scene.career, saved)
  assert.equal(scene.aircraft.hp, 29)
  scene.setParams({ ...quiet, playerType: 'bomber', enemies: 4, interceptors: 4, bombers: 2 })
  assert.equal(scene.boss.stage, 'withdraw')
  assert.equal(scene.radar.foes.length, 0)
  scene.setParams({ ...quiet, playerType: 'bomber' })
  scene.setKeys(0, 1, false)
  for (let frame = 0; frame < 15 * hz && !scene.rescuing; frame++) scene.step(1 / hz)
  assert.ok(scene.rescuing)
  const rescued = scene.career
  assert.equal(rescued.rank, 10)
  assert.deepEqual(rescued.levels, saved.levels)
  for (let frame = 0; frame < 60 * hz && scene.rescuing; frame++) scene.step(1 / hz)
  assert.ok(!scene.rescuing)
  assert.equal(scene.career, rescued)
  assert.equal(scene.hull, 29)
  console.log('通过三机型被动换算、自动翻滚冷却、训练隔离、弹射保留和自定义编队上限验证')
}

function promotionCards() {
  const hp = { fighter: [9, 12, 14, 17], interceptor: [7, 9, 11, 13], bomber: [18, 23, 29, 34] }
  const map = generateMap(quiet)
  for (const playerType of Object.keys(hp)) {
    const openingHands = new Set(), positions = new Set()
    for (let seed = 1; seed <= 8; seed++) {
      const campaign = createCampaign(undefined, { seed })
      const params = { ...quiet, campaign, playerType, foeFire: true }
      const scene = createScene(params, undefined, undefined, map)
      const unlimited = { ...params, ammo: 0, missiles: 0, boostSeconds: 0, foeFire: false }
      for (let rank = 1; rank <= 10; rank++) {
        for (let k = 0; k < 60 && !scene.promotion; k++) campaign.career.kill(playerType)
        assert.equal(scene.promotion, rank)
        const { options, levels } = scene.career
        assert.equal(options.length, 3)
        assert.equal(new Set(options).size, 3)
        assert.equal(options.includes('life'), rank % 3 === 0)
        if (rank === 1) openingHands.add([...options].sort().join())
        if (rank === 3) positions.add(options.indexOf('life'))
        if (rank < 9) assert.ok(!options.includes('recovery'))
        if (rank < 8) assert.ok(!options.includes('roll'))
        for (const id of options) assert.ok((levels[id] ?? 0) < (['recovery', 'roll'].includes(id) ? 2 : 3))
        scene.setParams(unlimited)
        assert.equal(scene.career.options.length, 3)
        for (const key of ['reload', 'boost', 'roll']) assert.equal(scene.promote(key), false)
        if (playerType !== 'bomber') assert.equal(scene.promote('payload'), false)
        scene.setParams(params)
        assert.deepEqual(scene.career.options, options)
        const key = ['life', 'hull', 'stamina'].find(id => options.includes(id)) ?? options[0]
        assert.ok(scene.promote(key))
        assert.equal(scene.promote(key), false)
        assert.equal(scene.score.lives, 5 + Math.floor(rank / 3))
        assert.equal(scene.hullMax, hp[playerType][scene.career.levels.hull ?? 0])
        assert.equal(scene.hull, scene.hullMax)
      }
      assert.equal(scene.career.levels.hull, 3)
      assert.equal(scene.match.extraLives, 3)
    }
    assert.ok(openingHands.size > 1 && positions.size > 1)
  }
  console.log('通过三机型随机三选一、无效选项过滤、三级生命强化和三次备用战机验证')
}

function staminaCampaign() {
  const counts = { interceptor: [4, 5, 6, 7], fighter: [3, 3, 4, 5], bomber: [2, 2, 3, 3] }
  for (const [playerType, ready] of Object.entries(counts)) {
    const campaign = createCampaign(undefined, { seed: 854123 })
    const scene = createScene({ ...quiet, campaign, playerType })
    scene.resize(320, 180)
    scene.setKeys(0, 0.001, false)
    const cost = 120 / ready[0]
    let tier = 0
    for (let i = 0; i < 8; i++) {
      for (let j = 0; j < 120 && !scene.promotion; j++) campaign.career.kill('fighter')
      const card = selectPromotion(scene.career, endurance)
      assert.equal(scene.career.options.length, 3)
      if (card === 'stamina') tier++
      else assert.equal(scene.promote('stamina'), false)
      assert.ok(scene.promote(card))
      assert.equal(scene.career.levels.stamina ?? 0, tier)
      assert.equal(scene.ammo.cost, cost)
      assert.equal(scene.ammo.staminaMax, 120 + 36 * tier)
      assert.equal(scene.ammo.stamina, scene.ammo.staminaMax)
      assert.equal(scene.ammo.rolls, ready[tier])
    }
    for (let i = 0; i < ready[3]; i++) {
      scene.roll()
      tick(scene, hz * 0.85)
      assert.equal(scene.ammo.stamina, 228 - cost * (i + 1))
    }
    scene.roll()
    assert.equal(scene.ammo.denied, true)
    assert.equal(scene.did.rolls, ready[3])
    tick(scene, hz * 0.35 + 2 * hz)
    assert.ok(Math.abs(scene.ammo.stamina - (228 - cost * ready[3] + 30)) < 1e-6)
    scene.setParams({ ...quiet, playerType: 'interceptor' })
    assert.equal(scene.ammo.staminaMax, 228)
    scene.setKeys(0, 1, false)
    for (let frame = 0; frame < 18 * hz && !scene.rescuing; frame++) scene.step(1 / hz)
    assert.ok(scene.rescuing)
    for (let frame = 0; frame < 60 * hz && scene.rescuing; frame++) scene.step(1 / hz)
    assert.ok(!scene.rescuing)
    assert.equal(scene.ammo.stamina, 228)
    assert.equal(scene.career.levels.stamina, 3)
    scene.drill('target')
    assert.equal(scene.ammo.staminaMax, 120)
    scene.drill('')
    assert.equal(scene.ammo.staminaMax, 228)
  }
  console.log('通过三级翻滚体力晋升、零头保留、恢复速率、换机继承与训练隔离验证')
}

function slowRoll(press) {
  const scene = createScene({ ...quiet, slowMo: 1.3 })
  scene.resize(320, 180)
  scene.drill('attack')
  scene.setKeys(0.1, 0, false)
  scene.setKeys(0, 0, false)
  let rolled = false, slow = 0
  for (let n = 0; n < 20 * hz; n++) {
    if (scene.threat < 0.32 && !rolled) {
      scene.roll()
      rolled = true
    }
    if (press === n) scene.roll()
    scene.step(1 / hz)
    slow = Math.max(slow, scene.slow)
    if (rolled && (!scene.did.rolling || scene.did.rolls === 2)) {
      assert.ok(slow > 0.8)
      assert.equal(scene.career.xp, 0)
      return { end: n + 1, rolls: scene.did.rolls }
    }
  }
  assert.fail('训练导弹未能触发手动滚转慢动作')
}

const { end } = slowRoll(-1)
assert.equal(slowRoll(end - 25).rolls, 1)
assert.equal(slowRoll(end - 20).rolls, 2)
console.log('通过慢动作期间横滚预输入的实际时间边界验证')
switches()
promotionCards()
staminaCampaign()
fullCampaign()
