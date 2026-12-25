import assert from 'node:assert/strict'
import { defaults } from '../src/controls.js'
import { createScene } from '../src/lib/eject/scene.js'
import { rewards } from '../src/lib/rewards.js'

const formation = { ...defaults, enemyDifficulty: 'hard', enemies: 0, interceptors: 0, bombers: 3 }
const fps = 60

function sortie(settings, choices) {
  let rolls = 0
  const scene = createScene(settings, (pool) => {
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

assert.equal(new Set(rewards.map(({ id }) => id)).size, 24)
for (const effect of rewards) {
  const { id, seconds } = effect
  if (effect.ally) continue
  const scene = sortie(formation, [id])
  assert.equal(scene.rewards.notice.effect, effect)
  assert.equal(scene.rewards.items[0].seconds, seconds)
  assert.equal(scene.kills, id === 'clear' ? 3 : 1)
  assert.equal(scene.sortie.missile, 1)
  assert.equal(scene.sortie.bonus, id === 'clear' ? 2 : 0)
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
    advance(scene, 4)
    assert.equal(scene.kills, 3)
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

function sustainedThrust() {
  const scene = sortie(formation, ['afterburn'])
  const settings = { ...formation, bombers: 0, weather: 'clear', crash: false, boostSeconds: 12 }
  scene.setParams(settings)
  scene.setKeys(0, 0, true)
  advance(scene, 29.5)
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
  const scene = createScene(params, pool => pool.find(effect => effect.id === 'rapid'))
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
  advance(scene, 29)
  scene.setFire(false)
  assert.equal(scene.did.rounds - spent, 29 * 90)
  assert.equal(scene.ammo.rounds, spent === 10 ? 10 : 7)
  assert.equal(scene.ammo.missiles, 5)
  advance(scene, 1)
  assert.equal(scene.ammo.roundsMax, 10)
  assert.equal(scene.ammo.rounds, spent === 10 ? 10 : 7)
}

const damaged = sortie(formation, ['rapid'])
const health = damaged.hull
damaged.setParams({ ...formation, playerType: 'bomber' })
assert.equal(damaged.hull, health * 3)
assert.equal(damaged.kills, 1)
assert.equal(damaged.ammo.roundsMax, 0)
damaged.setParams({ ...formation, playerType: 'fighter' })
assert.equal(damaged.hull, health)
assert.equal(damaged.ammo.missiles, 5)

const two = { ...formation, bombers: 10, foeFire: false }
const refreshed = sortie(two, ['rapid', 'rapid'])
assert.equal(refreshed.rewards.items.length, 1)
assert.equal(refreshed.rewards.items[0].seconds, 30)
assert.ok(refreshed.rewards.notice.refreshed)
const stacked = sortie(two, ['rapid', 'agility'])
assert.equal(stacked.rewards.items.length, 2)
stacked.setParams({ ...two, killRewards: false })
assert.equal(stacked.rewards, null)
console.log('通过 21 种即时与限时奖励、重复刷新、叠加、到期恢复和连锁击落验证')

const damagedFlight = sortie(formation, ['supply'])
const low = damagedFlight.hull
const clearSky = { ...formation, bombers: 0, killRewards: false }
damagedFlight.setParams(clearSky)
advance(damagedFlight, 18)
assert.ok(low < damagedFlight.hullMax)
assert.equal(damagedFlight.hull, low)
damagedFlight.setParams({ ...clearSky, autoRepair: true })
advance(damagedFlight, 3)
assert.ok(damagedFlight.hull > low)

function hundredKills(last) {
  const empty = { ...formation, bombers: 0, stunts: false, foeFire: false, missiles: 0 }
  let next = 'clear'
  let rolls = 0
  const scene = createScene(empty, pool => {
    rolls++
    return pool.find(effect => effect.id === next)
  })
  scene.resize(320, 200)
  scene.setKeys(0.1, 0, false)
  scene.setKeys(0, 0, false)
  function wave(count) {
    const start = scene.kills
    for (let frame = 0; frame < 1200 && scene.kills === start; frame++) {
      if (frame % 300 === 0) {
        scene.setParams(empty)
        scene.setParams({ ...empty, bombers: count })
      }
      if (frame % 28 === 0 && scene.radar.locked) scene.missile()
      scene.step(1 / fps)
    }
    assert.ok(scene.kills > start)
  }
  for (let i = 0; i < 9; i++) wave(10)
  assert.equal(scene.kills, 90)
  wave(last === 'player' ? 9 : 8)
  assert.notEqual(scene.rewards.notice.effect.id, 'super')
  if (last === 'ally') next = 'ally-interceptor'
  wave(last === 'ally' ? 6 : 10)
  for (let i = 0; i < fps * 30 && scene.kills < 100; i++) scene.step(1 / fps)
  assert.equal(scene.score.banner.id, 'century')
  assert.equal(scene.rewards.notice.effect.id, 'super')
  assert.equal(scene.rewards.items.length, rewards.length)
  assert.equal(scene.radar.allies.length, 3)
  assert.equal(scene.rewards.extra, 4)
  assert.equal(scene.hull, scene.hullMax)
  assert.equal(scene.ammo.roundsMax, 0)
  assert.equal(scene.ammo.missilesMax, 0)
  assert.equal(rolls, last === 'player' ? 10 : 11)
  const count = scene.kills
  scene.setParams(empty)
  scene.setFire(true)
  advance(scene, 1)
  assert.equal(scene.did.rounds, 90)
  scene.setFire(false)
  assert.equal(scene.render().length, 320 * 200 * 4)
  advance(scene, 41)
  assert.equal(scene.rewards.items.length, 3)
  assert.equal(scene.kills, count)
  assert.equal(scene.score.chain, 0)
  assert.equal(scene.score.banner, null)
  scene.setKeys(0, 1, false)
  for (let i = 0; i < fps * 15 && !scene.did.out; i++) scene.step(1 / fps)
  assert.ok(scene.did.out)
  assert.equal(scene.kills, 0)
  assert.equal(scene.score.best, 0)
  const summary = scene.score.banner
  assert.equal(summary.total, count)
  assert.equal(summary.cannon + summary.missile + summary.ally + summary.bonus, count)
  assert.equal(summary.cause, 'ground')
  assert.ok(summary.seconds >= 42)
  assert.ok(summary.shots >= 90 && summary.hits <= summary.shots)
  if (last === 'ally') assert.ok(summary.ally > 0)
  assert.equal(scene.sortie.total + scene.sortie.shots + scene.sortie.hits + scene.sortie.seconds, 0)
}

for (const source of ['player', 'clear', 'ally']) hundredKills(source)
console.log('通过自动回血开关、直接击落、清屏和友机达成百架奖励、连杀超时与坠毁清零验证')
