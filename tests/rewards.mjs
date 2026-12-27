import assert from 'node:assert/strict'
import { defaults } from '../src/controls.js'
import { dogfight } from './encounter.mjs'
import { createCampaign } from '../src/lib/eject/scene.js'
import { balanced } from '../src/lib/perks.js'
import { selectPromotion } from '../src/lib/promotion.js'
import { rewards } from '../src/lib/rewards.js'

const formation = { ...defaults, autoRepair: false, enemyDifficulty: 'hard', enemies: 0, interceptors: 0, bombers: 3 }
const fps = 60

function sortie(settings, choices) {
  let rolls = 0
  const scene = dogfight(settings, (pool) => {
    const id = choices[rolls++]
    const picked = pool.find((effect) => effect.id === id)
    assert.ok(picked, '奖励抽取异常 ' + id)
    return picked
  })
  scene.resize(270, 190)
  scene.setKeys(0.1, 0, false)
  scene.setKeys(0, 0, false)
  let target = -1
  for (let i = 0; i < fps * 10 && rolls < choices.length; i++) {
    scene.step(1 / fps)
    const { lock, locked } = scene.radar
    if (settings.foeFire && scene.hull === scene.hullMax) continue
    if (locked && lock !== target) {
      scene.missile()
      target = lock
    }
  }
  assert.equal(rolls, choices.length)
  assert.equal(scene.rewards.notice.key, rolls)
  return scene
}

function advance(scene, seconds) {
  for (let i = 0; i < seconds * fps; i++) scene.step(1 / fps)
}

function protectedRepair() {
  const settings = { ...formation, autoRepair: true }
  const scene = sortie(settings, ['immune'])
  const damaged = scene.hull
  assert.ok(damaged > 0 && damaged < scene.hullMax)
  scene.takeSounds()
  const due = Math.round((1 - scene.repairProgress) * fps * 5)
  let deflected = 0
  for (let i = 0; i < due; i++) {
    const before = scene.repairProgress
    scene.step(1 / fps)
    if (scene.takeSounds().includes('deflect')) deflected++
    if (i + 1 < due) {
      assert.ok(scene.repairProgress > before)
      assert.equal(scene.hull, damaged)
    }
  }
  assert.ok(deflected > 0)
  assert.equal(scene.hull, damaged + 1)
}

assert.equal(defaults.autoRepair, true)
protectedRepair()
assert.equal(new Set(rewards.map(({ id }) => id)).size, 23)
assert.ok(rewards.every(effect => effect.id !== 'clear'))
for (const effect of rewards) {
  const { id, seconds } = effect
  if (effect.ally) continue
  const scene = sortie(formation, [id])
  assert.equal(scene.rewards.notice.effect, effect)
  assert.equal(scene.rewards.items[0].seconds, seconds)
  assert.equal(scene.kills, 1)
  assert.equal(scene.sortie.missile, 1)
  assert.equal(scene.sortie.bonus, 0)
  assert.equal(scene.ammo.missiles, id === 'supply' ? 6 : 5)
  const health = scene.hull
  if (id === 'repair') assert.equal(health, scene.hullMax)
  else assert.ok(health > 0 && health < scene.hullMax)
  if (id === 'shock')
    assert.deepEqual(
      scene.radar.foes.filter((f) => !f.state).map((f) => f.hp),
      [9, 9],
    )
  if (id === 'shield') assert.equal(scene.rewards.extra, 4)
  if (id === 'salvo') {
    assert.equal(scene.did.launched, 3)
    scene.setParams({ ...formation, foeFire: false })
    advance(scene, 4)
    assert.equal(scene.kills, 3)
    assert.equal(scene.sortie.bonus, 2)
    assert.equal(scene.radar.foes.length, 3)
  }
  scene.setParams({ ...formation, bombers: 0, gunRate: 7 })
  if (id === 'immune') scene.setKeys(0, 1, false)
  if (id === 'missiles') scene.missile()
  scene.setFire(true)
  advance(scene, 1)
  scene.setFire(false)
  assert.equal(scene.did.rounds, id === 'rapid' ? 90 : 7)
  const unlimited = id === 'rapid' || id === 'rounds'
  assert.equal(scene.ammo.roundsMax, unlimited ? 0 : 300)
  assert.equal(scene.ammo.rounds, unlimited ? 300 : 300 - scene.did.rounds)
  if (id === 'missiles') assert.equal(scene.ammo.missiles, 5)
  advance(scene, 2)
  if (id === 'immune') assert.equal(scene.did.out, false)
  if (id === 'regen') assert.equal(scene.hull, Math.min(health + 1, scene.hullMax))
  if (seconds) {
    assert.equal(scene.rewards.notice, undefined)
    assert.equal(scene.rewards.items[0].seconds, seconds - 3)
    advance(scene, seconds - 3)
  }
  assert.equal(scene.rewards, null, effect.name)
  if (id === 'rapid') {
    assert.equal(scene.ammo.roundsMax, 300)
    scene.setFire(true)
    advance(scene, 1)
    assert.equal(scene.did.rounds, 97)
    assert.equal(scene.ammo.rounds, 293)
  }
}

function overlappingProtection() {
  const campaign = createCampaign(undefined, { seed: 854123 })
  const scene = sortie({ ...formation, campaign }, ['immune'])
  const quiet = { ...formation, campaign, bombers: 0, crash: false }
  scene.setParams(quiet)
  advance(scene, 2)
  for (let n = 0; n < 15 && !scene.promotion; n++) campaign.career.kill('fighter')
  assert.ok(scene.promote(selectPromotion(scene.career, balanced)))
  assert.equal(scene.rewards.items.length, 1)
  assert.equal(scene.rewards.items[0].seconds, 13)
  advance(scene, 2)
  scene.setParams({ ...quiet, killRewards: false })
  assert.equal(scene.rewards.items[0].seconds, 3)
  advance(scene, 3 - 1 / fps)
  assert.equal(scene.rewards.items[0].seconds, 1)
  advance(scene, 1 / fps)
  assert.equal(scene.rewards, null)
}
overlappingProtection()

function sustainedThrust() {
  const scene = sortie(formation, ['afterburn'])
  const settings = { ...formation, bombers: 0, weather: 'clear', crash: false, boostSeconds: 12 }
  scene.setParams(settings)
  scene.setKeys(0, 0, true)
  advance(scene, 14.5)
  assert.equal(scene.ammo.boostFree, true)
  assert.equal(scene.ammo.boostReserve, 1)
  assert.ok(scene.did.boost > 0.99)
  advance(scene, 1)
  assert.equal(scene.ammo.boostFree, false)
  assert.ok(Math.abs(scene.ammo.boostReserve - 11.5 / 12) < 0.01)
  advance(scene, 13)
  assert.equal(scene.ammo.boostReserve, 0)
  assert.equal(scene.ammo.boosting, false)
  scene.setKeys(0, 0, false)
  advance(scene, 3)
  assert.ok(Math.abs(scene.ammo.boostReserve - 0.5) < 0.001)
  scene.setKeys(0, 0, false, 0.5)
  advance(scene, 6)
  assert.ok(Math.abs(scene.ammo.boostReserve - 0.25) < 0.001)
  scene.setParams({ ...settings, boostSeconds: 0 })
  scene.setKeys(0, 0, true)
  advance(scene, 35)
  assert.equal(scene.ammo.boostFree, true)
  assert.equal(scene.ammo.boostReserve, 1)
  assert.ok(scene.did.boost > 0.99)
}
sustainedThrust()

for (const spent of [3, 10]) {
  const params = { ...formation, foeFire: false, ammo: 10, gunRate: 10, reload: 15, aimAssist: 0 }
  const scene = dogfight(params, pool => pool.find(effect => effect.id === 'rapid'))
  scene.resize(270, 190)
  scene.setKeys(0.1, 0, false)
  scene.setKeys(0, 0, false)
  scene.setFire(true)
  advance(scene, spent / params.gunRate)
  scene.setFire(false)
  assert.equal(scene.did.gunDry, spent === params.ammo)
  for (let i = 0; i < fps * 10 && !scene.rewards; i++) {
    if (scene.radar.locked && !scene.did.launched) scene.missile()
    scene.step(1 / fps)
  }
  assert.equal(scene.rewards.notice.effect.id, 'rapid')
  assert.equal(scene.ammo.gunLoad, 0)
  assert.equal(scene.ammo.roundsMax, 0)
  scene.setParams({ ...params, bombers: 0 })
  scene.setFire(true)
  advance(scene, 14)
  scene.setFire(false)
  assert.equal(scene.did.rounds - spent, 14 * 90)
  assert.equal(scene.ammo.rounds, spent === 10 ? 10 : 7)
  assert.equal(scene.ammo.missiles, 5)
  advance(scene, 1)
  assert.equal(scene.ammo.roundsMax, 10)
  assert.equal(scene.ammo.rounds, spent === 10 ? 10 : 7)
}

const damaged = sortie(formation, ['rapid'])
const health = damaged.hull
damaged.setParams({ ...formation, playerType: 'bomber' })
assert.equal(damaged.hull, health * 2)
assert.equal(damaged.kills, 1)
assert.equal(damaged.ammo.roundsMax, 0)
damaged.setParams({ ...formation, playerType: 'fighter' })
assert.equal(damaged.hull, health)
assert.equal(damaged.ammo.missiles, 5)

const two = { ...formation, bombers: 10, foeFire: false }
const refreshed = sortie(two, ['rapid', 'rapid'])
assert.equal(refreshed.rewards.items.length, 1)
assert.equal(refreshed.rewards.items[0].seconds, 15)
assert.ok(refreshed.rewards.notice.refreshed)
const stacked = sortie(two, ['rapid', 'agility'])
assert.equal(stacked.rewards.items.length, 2)
stacked.setParams({ ...two, killRewards: false })
assert.equal(stacked.rewards, null)
console.log('通过 20 种即时与限时奖励、重复刷新、叠加、到期恢复和连锁击落验证')

const damagedFlight = sortie(formation, ['supply'])
const low = damagedFlight.hull
const clearSky = { ...formation, bombers: 0, killRewards: false }
damagedFlight.setParams(clearSky)
advance(damagedFlight, 18)
assert.ok(low < damagedFlight.hullMax)
assert.equal(damagedFlight.hull, low)
damagedFlight.setParams({ ...clearSky, autoRepair: true })
assert.equal(defaults.autoRepair, true)
advance(damagedFlight, 5 - 1 / fps)
assert.equal(damagedFlight.hull, low)
assert.ok(damagedFlight.repairProgress > 0.8)
advance(damagedFlight, 1 / fps)
assert.equal(damagedFlight.hull, low + 1)

function defaultReinforcements() {
  const settings = { ...defaults, ingressSeed: 854123, terrain: 'ocean', weather: 'clear', clouds: 0, stunts: false, foeFire: false,
    killRewards: false, missiles: 0, crash: false, ammo: 0, gunRate: 60, aimAssist: 10, playerType: 'fighter' }
  const scene = dogfight(settings)
  scene.resize(320, 180)
  scene.setKeys(0.01, 0, false)
  scene.setKeys(0, 0, false)
  const roster = ['fighter', 'interceptor', 'bomber']
  assert.deepEqual(scene.radar.foes.map(f => f.type), roster)
  let quota = 3, last = 0, next = 0
  for (let frame = 0; frame < 30 * 400 && last < 66; frame++) {
    if (frame % 4 === 0) {
      const { me, foes, lock } = scene.radar
      const target = foes[lock] ?? foes.find(f => !f.state && f.visible)
      if (target) {
        const dx = target.x - me.x, dy = target.y - me.y
        const yaw = Math.atan2(dx, -dy) - me.yaw
        const close = foes.some(f => !f.state && Math.hypot(f.x - me.x, f.y - me.y, f.z - me.z) < 94)
        const pitch = close ? -0.45 : Math.atan2(me.z - target.z, Math.hypot(dx, dy))
        scene.setKeys(2 * Math.atan2(Math.sin(yaw), Math.cos(yaw)), pitch, false)
      }
    }
    scene.setFire(!!scene.sight.aim)
    if (frame >= next && scene.radar.locked) {
      scene.missile()
      next = frame + 30
    }
    scene.step(1 / 30)
    assert.ok(!scene.did.out, scene.score.banner?.cause)
    assert.equal(scene.radar.foes.length, quota)
    if (scene.promotion) {
      const rank = scene.promotion
      assert.ok(scene.promote(selectPromotion(scene.career, balanced)))
      assert.equal(scene.career.rank, rank)
      quota++
      scene.setParams({ ...settings, enemyDifficulty: rank % 2 ? 'medium' : 'hard' })
      assert.equal(scene.radar.foes.length, quota)
    }
    if (scene.kills === last) continue
    assert.ok(scene.kills > last)
    last = scene.kills
    assert.equal(quota, 3 + scene.career.rank)
    const { foes } = scene.radar
    assert.equal(foes.length, quota)
    assert.equal(new Set(foes.map(f => f.slot)).size, quota)
    assert.ok(foes.every((f, i) => f.type === roster[i % 3]))
    assert.ok(!scene.rewards?.items.some(item => item.effect.id !== 'immune'))
  }
  assert.ok(last >= 66)
  scene.setFire(false)
  const career = scene.career
  scene.setParams({ ...settings, crash: true })
  scene.setKeys(0, 1, false)
  for (let i = 0; i < 60 * 16 && !scene.did.out; i++) scene.step(1 / 60)
  assert.ok(scene.did.out)
  assert.equal(scene.kills, 0)
  assert.equal(scene.radar.foes.length, quota)
  assert.equal(scene.career.rank, career.rank)
  assert.equal(scene.career.xp, career.xp)
  assert.ok(scene.radar.foes.every((f, i) => f.type === roster[i % 3]))
}

defaultReinforcements()

function hundredKills(last) {
  const empty = { ...formation, ingressSeed: 854123, terrain: 'ocean', weather: 'clear', clouds: 0, bombers: 0, stunts: false, foeFire: false, missiles: 0 }
  const group = { ...empty, bombers: 10 }
  let rolls = 0
  const scene = dogfight(group, pool => {
    rolls++
    const count = scene.kills % 100
    const id = count < 94 ? 'salvo' : count < 98 || last === 'player' ? 'lock' : last
    return pool.find(effect => effect.id === id)
  })
  scene.resize(320, 200)
  scene.setKeys(0.1, 0, false)
  scene.setKeys(0, 0, false)
  let previous = 0, due = 0, lastSource
  for (let frame = 0; frame < 30 * 480 && previous < 100; frame++) {
    if (frame >= due && (previous < 99 || last === 'player')) {
      if (frame - due > 90) {
        scene.setParams(empty)
        assert.equal(scene.radar.foes.length, 0)
        scene.setParams(group)
        due = frame
      }
      if (scene.radar.locked) {
        scene.missile()
        due = frame + 90
      }
    }
    const before = scene.sortie
    scene.step(1 / 30)
    assert.ok(!scene.did.out)
    if (scene.promotion) assert.ok(scene.promote(selectPromotion(scene.career, balanced)))
    if (scene.kills === previous) continue
    const { foes } = scene.radar
    assert.equal(foes.length, Math.min(13, 10 + scene.career.rank))
    assert.equal(new Set(foes.map(f => f.slot)).size, foes.length)
    assert.ok(foes.every(f => f.type === 'bomber'))
    if (scene.kills < 100) assert.notEqual(scene.rewards?.notice?.effect.id, 'super')
    const now = scene.sortie
    lastSource = now.ally > before.ally ? 'ally-interceptor' : now.bonus > before.bonus ? 'salvo' : 'player'
    previous = scene.kills
  }
  assert.equal(lastSource, last)
  assert.ok(scene.radar.foes.filter(f => !f.state).length > 3)
  assert.equal(scene.render().length, 320 * 200 * 4)
  assert.equal(scene.score.banner.id, 'century')
  assert.equal(scene.rewards.notice.effect.id, 'super')
  assert.equal(scene.rewards.items.length, rewards.length)
  assert.equal(scene.radar.allies.length, 3)
  assert.equal(scene.rewards.extra, 4)
  assert.equal(scene.hull, scene.hullMax)
  assert.equal(scene.ammo.roundsMax, 0)
  assert.equal(scene.ammo.missilesMax, 0)
  assert.equal(rolls, scene.sortie.missile - Number(last === 'player'))
  if (last === 'player') {
    for (const threshold of [200, 300]) {
      const notice = scene.rewards.notice.key
      scene.setParams({ ...empty, killRewards: false })
      scene.setParams(group)
      let nextShot = 0
      for (let frame = 0; frame < 30 * 700 && scene.kills < threshold; frame++) {
        if (frame - nextShot > 90) {
          scene.setParams(empty)
          scene.setParams(group)
          nextShot = frame
        }
        if (frame >= nextShot && scene.radar.locked) {
          scene.missile()
          nextShot = frame + 90
        }
        scene.step(1 / 30)
        if (scene.promotion) assert.ok(scene.promote(selectPromotion(scene.career, balanced)))
        assert.equal(scene.score.lives, 5)
        if (scene.kills < threshold) assert.notEqual(scene.rewards?.notice?.effect.id, 'super')
      }
      assert.equal(scene.kills, threshold)
      assert.equal(scene.score.banner.line, threshold + ' KILLS')
      assert.equal(scene.rewards.notice.effect.id, 'super')
      assert.ok(scene.rewards.notice.key > notice)
      assert.equal(scene.rewards.items.length, rewards.length)
      assert.equal(scene.radar.allies.length, 3)
    }
    console.log('通过同一条命击落 100、200、300 架时分别触发超级全特效验证')
  }
  const count = scene.kills
  scene.setParams(empty)
  scene.setFire(true)
  advance(scene, 1)
  assert.equal(scene.did.rounds, 90)
  scene.setFire(false)
  assert.equal(scene.render().length, 320 * 200 * 4)
  advance(scene, 19)
  assert.deepEqual(scene.rewards.items.map(item => item.effect.ally).sort(), ['bomber', 'fighter', 'interceptor'])
  advance(scene, 22)
  assert.equal(scene.rewards.items.length, 3)
  assert.equal(scene.kills, count)
  assert.equal(scene.score.chain, 0)
  assert.equal(scene.score.banner, null)
  scene.setParams({ ...group, killRewards: false })
  const quota = Math.min(13, 10 + scene.career.rank)
  assert.equal(scene.radar.foes.length, quota)
  scene.setKeys(0, 1, false)
  for (let i = 0; i < fps * 15 && !scene.did.out; i++) scene.step(1 / fps)
  assert.ok(scene.did.out)
  assert.equal(scene.kills, 0)
  assert.equal(scene.score.best, 0)
  assert.equal(scene.radar.foes.length, quota)
  const summary = scene.score.banner
  assert.equal(summary.total, count)
  assert.equal(summary.cannon + summary.missile + summary.ally + summary.bonus, count)
  assert.equal(summary.cause, 'ground')
  assert.ok(summary.seconds >= 42)
  assert.ok(summary.shots >= 90 && summary.hits <= summary.shots)
  if (last === 'ally-interceptor') assert.ok(summary.ally > 0)
  assert.equal(scene.sortie.total + scene.sortie.shots + scene.sortie.hits + scene.sortie.seconds, 0)
}

for (const source of ['player', 'salvo', 'ally-interceptor']) hundredKills(source)
console.log('通过自动回血开关、编队增援、直接击落、导弹齐射和友机达成百架奖励、连杀超时与坠毁清零验证')
