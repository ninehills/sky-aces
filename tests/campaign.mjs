import assert from 'node:assert/strict'
import { defaults } from '../src/controls.js'
import { byType } from '../src/lib/aircraft.js'
import { indexOf } from '../src/lib/eject/world-grid.js'
import { createCampaign, createScene } from '../src/lib/eject/scene.js'
import { dogfight } from './encounter.mjs'
import { generateClouds } from '../src/lib/weather/field.js'
import { generateMap } from '../src/lib/eject/world.js'

const calm = {
  ...defaults, terrain: 'ocean', weather: 'clear', clouds: 0, timeOfDay: 'day', autoRepair: false,
  playerType: 'interceptor', enemies: 0, interceptors: 0, bombers: 0, foeFire: true, stunts: false,
  intro: false, followPointer: false, enemyDifficulty: 'hard', grain: 0,
}
const map = generateMap(calm)
function sortie(settings, reward) {
  const scene = dogfight(settings, reward, undefined, map)
  scene.resize(320, 180)
  scene.setKeys(0.1, 0, false)
  scene.setKeys(0, 0, false)
  return scene
}

function promotions(type) {
  const model = byType[type]
  const settings = { ...calm, [model.prop]: 1, killRewards: false, campaign: createCampaign(17) }
  const scene = sortie(settings)
  const { serial } = scene.radar.foes[0]
  let count = 0, last
  const causes = new Set()
  for (let i = 0; i < 60 * 2400 && count < 16; i++) {
    if (type === 'bomber' && i % 120 === 0) scene.setKeys(0.33, 0, false)
    scene.step(1 / 60)
    scene.takeSounds()
    const event = scene.score.banner
    if (event?.id !== 'debrief' || event === last) continue
    last = event
    count++
    const xp = Math.min(75, count * 6)
    const rank = [3, 7, 12, 18, 25, 33, 42, 52, 63, 75].filter(n => n <= xp).length
    assert.equal(scene.command.xp, xp)
    assert.equal(scene.command.rank, rank)
    const f = scene.radar.foes[0]
    assert.deepEqual(event.killer, { type, serial, rank, leader: true, victories: count })
    assert.equal(f.serial, serial)
    assert.equal(f.rank, rank)
    assert.equal(f.victories, count)
    const hullTier = type !== 'bomber' || rank < 7 ? 0 : rank < 9 ? 1 : 2
    assert.equal(f.perks.hull ?? 0, hullTier)
    if (type === 'interceptor') assert.equal(f.perks.stamina ?? 0, Number(rank >= 2) + Number(rank >= 5))
    assert.equal(f.hpMax, Math.round(model.hp * (1 + hullTier * 0.15)))
    assert.equal(f.hp, f.hpMax)
    assert.equal(scene.kills, 0)
    causes.add(event.cause)
    if (count === 3) {
      scene.setParams({ ...settings, enemies: 3 })
      assert.deepEqual(scene.radar.foes[3], f)
      scene.setParams(settings)
    }
  }
  assert.equal(count, 16)
  assert.ok(causes.has('cannon'))
  if (type === 'bomber') assert.ok(!causes.has('missile'))
  scene.setParams(calm)
  scene.setParams(settings)
  const [fresh] = scene.radar.foes
  assert.notEqual(fresh.serial, serial)
  const max = type === 'bomber' ? 23 : 7
  assert.deepEqual([fresh.leader, fresh.rank, fresh.victories, fresh.hpMax, fresh.hp], [true, 10, 0, max, max])
}

function longRangeAttack() {
  const scene = createScene({ ...calm, interceptors: 1, killRewards: false }, undefined, undefined, map)
  scene.resize(320, 180)
  scene.setKeys(0, 0.001, false)
  scene.setKeys(0, 0, false)
  const { serial } = scene.radar.foes[0]
  for (let i = 0; i < 60 * 20 && !scene.rescuing; i++) scene.step(1 / 60)
  assert.ok(scene.rescuing)
  const { cause, killer } = scene.score.banner
  assert.equal(cause, 'missile')
  assert.ok(scene.did.incomingMissiles > 0)
  assert.deepEqual(killer, { type: 'interceptor', serial, rank: 1, leader: true, victories: 1 })
  assert.equal(scene.command.xp, 6)
}

function wingLoss() {
  const p = { ...calm, foeFire: false, bombers: 7, playerType: 'fighter', allyDifficulty: 'easy' }
  const scene = sortie(p, pool => pool.find(r => r.ally === 'interceptor'))
  for (let i = 0; i < 1200 && !scene.radar.allies.length; i++) {
    if (scene.radar.locked && i % 45 === 0) scene.missile()
    scene.step(1 / 60)
  }
  assert.equal(scene.radar.allies.length, 1)
  scene.setParams({ ...p, foeFire: true, enemies: 2, bombers: 3, interceptors: 5 })
  for (let i = 0; i < 600 && scene.radar.allies.length; i++) scene.step(1 / 60)
  assert.equal(scene.radar.allies.length, 0)
  assert.equal(scene.did.out, false)
  const promoted = scene.radar.foes.filter(f => f.victories)
  assert.equal(promoted.length, 1)
  const leaders = scene.radar.foes.filter(f => f.leader)
  assert.equal(leaders.length, 1)
  assert.equal(scene.command.xp, 4)
  assert.equal(leaders[0].rank, 1)
  assert.ok(scene.radar.foes.every(f => f.leader || !f.rank && f.hpMax === byType[f.type].hp))
  assert.equal(promoted[0].victories, 1)
}

function damagedSortie() {
  const p = { ...calm, playerType: 'fighter', seed: 2, weather: 'thunder', clouds: defaults.clouds }
  const prepared = { ...map, volume: generateClouds(p.seed) }
  const route = { ...p, clouds: 0, weather: 'clear' }
  const flights = [false, true].map(weapons => {
    const scene = dogfight({ ...p, weapons }, undefined, undefined, prepared)
    scene.resize(320, 180)
    scene.setKeys(0.1, 0, false)
    scene.setKeys(0, 0, false)
    for (let i = 0; i < 738; i++) scene.step(1 / 60)
    scene.setParams(route)
    scene.setKeys(0.77, -0.46, false)
    for (let i = 0; i < 103; i++) scene.step(1 / 60)
    return scene
  })
  const [sound, hit] = flights
  const a = sound.radar.me, b = hit.radar.me
  assert.equal(sound.hull, 9)
  assert.equal(hit.hull, 6)
  assert.equal(Math.abs(hit.condition.grade), 1)
  const speed = m => Math.hypot(m.vx, m.vy, m.vz)
  assert.ok(speed(b) < speed(a) * 0.98 && speed(b) > speed(a) * 0.89)
  assert.ok(b.yaw < a.yaw - 0.04)
  assert.ok(b.vz < a.vz * 0.95 && b.vz > a.vz * 0.78)
  hit.setParams({ ...route, autoRepair: true })
  hit.setKeys(0, 0, false)
  for (let missing = 3; missing > 0; missing--) {
    for (let i = 0; i < 299; i++) hit.step(1 / 60)
    assert.equal(hit.hull, hit.hullMax - missing)
    hit.step(1 / 60)
    assert.equal(hit.hull, hit.hullMax - missing + 1)
  }
  assert.equal(hit.hull, hit.hullMax)
  const { grade, thrust, turn, climb } = hit.condition
  assert.deepEqual([Math.abs(grade), thrust, turn, climb], [0, 1, 1, 1])
}

function consecutiveRolls() {
  for (const playerType of Object.keys(byType)) {
    for (const hz of [60, 120]) {
      const flight = sortie({ ...calm, playerType, wingmen: 2 })
      const advance = frames => {
        for (let i = 0; i < frames; i++) flight.step(1 / hz)
      }
      const length = hz * 0.85
      const capacity = { interceptor: 5, fighter: 4, bomber: 3 }[playerType]
      const cost = 120 / capacity
      assert.equal(flight.ammo.stamina, 120)
      flight.roll()
      advance(length - hz * 0.2 - 1)
      flight.roll()
      advance(hz * 0.2 + 1)
      assert.equal(flight.did.rolls, 1)
      assert.equal(flight.takeStunt(), 'rollRight')
      assert.equal(flight.ammo.stamina, 120 - cost)
      flight.roll()
      for (let next = 3; next <= capacity; next++) {
        advance(length - hz * 0.2)
        for (let i = 0; i < 3; i++) {
          flight.press()
          flight.release()
        }
        assert.equal(flight.did.rolls, next - 1)
        advance(hz * 0.2)
        assert.equal(flight.did.rolls, next)
        assert.equal(flight.takeStunt(), 'rollRight')
      }
      advance(length)
      assert.equal(flight.did.rolls, capacity)
      assert.equal(flight.ammo.stamina, 0)
      assert.equal(flight.takeSounds().filter(e => (e.name ?? e) === 'roll').length, capacity)
      flight.roll()
      assert.equal(flight.did.rolling, false)
      assert.ok(flight.ammo.denied)
      assert.ok(flight.takeSounds().includes('ratchet'))
      advance(hz * 0.35)
      assert.equal(flight.ammo.denied, false)
      assert.ok(flight.ammo.stamina < 1e-6)
      advance(hz * 8 / capacity - 1)
      flight.roll()
      assert.equal(flight.did.rolls, capacity)
      assert.equal(flight.did.rollDenied, 2)
      advance(1)
      flight.roll()
      assert.ok(flight.did.rolling)
      assert.ok(flight.ammo.stamina < 1e-6)
      assert.equal(flight.did.rolls, capacity + 1)
      advance(length + hz * 8.35 + 1)
      assert.equal(flight.ammo.stamina, 120)
      assert.equal(flight.career.xp, 0)
    }
  }
}

function maneuvers() {
  const calls = []
  const scene = sortie(calm)
  const tick = (flight, frames) => {
    for (let i = 0; i < frames; i++) {
      flight.step(1 / 60)
      const label = flight.takeStunt()
      if (!label) continue
      calls.push(label)
      assert.equal(flight.takeStunt(), null)
    }
  }
  const before = { ...scene.score }
  scene.roll()
  tick(scene, 47)
  assert.deepEqual(calls, [])
  tick(scene, 15)
  scene.setKeys(-0.5, 0, false)
  tick(scene, 27)
  scene.roll()
  tick(scene, 61)
  scene.setKeys(0, -0.98, true)
  for (let i = 0; i < 330 && calls.length < 3; i++) tick(scene, 1)
  scene.setKeys(0, -0.55, false)
  tick(scene, 110)
  scene.setKeys(0, 0, false)
  tick(scene, 50)
  for (const dir of [1, -1]) {
    scene.loop(dir)
    tick(scene, 240)
  }
  assert.deepEqual(calls, ['rollRight', 'rollLeft', 'back', 'back', 'front'])
  assert.deepEqual(scene.score, before)
  const show = dogfight({ ...calm, stunts: true }, undefined, undefined, map)
  show.resize(320, 180)
  tick(show, 650)
  assert.ok(show.takeSounds().some(e => (e.name ?? e) === 'roll'))
  assert.equal(calls.length, 5)
}

function wingReports() {
  const flightPlan = { ...calm, foeFire: false, bombers: 7, playerType: 'fighter', allyDifficulty: 'hard', enemyDifficulty: 'medium' }
  const heard = new Set()
  for (const type of ['fighter', 'bomber']) {
    const scene = sortie(flightPlan, pool => pool.find(r => r.ally === type))
    for (let i = 0; i < 1200 && !scene.radar.allies.length; i++) {
      if (scene.radar.locked && i % 45 === 0) scene.missile()
      scene.step(1 / 60)
      assert.equal(scene.transmission, null)
    }
    const escorts = type === 'bomber' ? 0 : 3
    scene.setParams({ ...flightPlan, interceptors: escorts, bombers: 10 - 2 * escorts, enemies: escorts, foeFire: true })
    let last = null, at = -Infinity
    const targets = new Set()
    for (let frame = 0; frame < 1200; frame++) {
      scene.step(1 / 60)
      const call = scene.transmission
      if (scene.threat < 90 || scene.score.banner || !scene.radar.allies.length) assert.equal(call, null)
      if (!call || last === call) continue
      assert.ok(frame - at >= 360)
      if (call.serial) {
        assert.ok(!targets.has(call.serial))
        targets.add(call.serial)
      }
      assert.match(call.text, /敌机|规避|脱离/)
      heard.add(call.kind)
      last = call
      at = frame
    }
  }
  assert.deepEqual(heard, new Set(['bandit', 'break']))
}

function impacts(terrain) {
  const settings = { ...calm, terrain, foeFire: false, bombers: 7, playerType: 'fighter', killRewards: false }
  const region = generateMap(settings)
  const scene = dogfight(settings, undefined, undefined, region)
  scene.resize(320, 180)
  scene.setKeys(0.1, 0, false)
  scene.setKeys(0, 0, false)
  let downed = 0
  for (let i = 0; i < 780 && !scene.crashSites.length; i++) {
    if (!downed && scene.radar.locked && i % 45 === 0) scene.missile()
    scene.step(1 / 60)
    if (!downed && scene.did.downed) downed = i
  }
  assert.ok(downed)
  const [site] = scene.crashSites
  const wet = region.matMap[indexOf(site.x, site.y)] < 4
  assert.equal(site.wet, wet)
  assert.ok(site.time > downed / 60 && site.life >= (wet ? 10 : 27))
  assert.equal(site.z, region.heightMap[indexOf(site.x, site.y)])
  scene.setParams({ ...settings, bombers: 0 })
  for (let i = 0; i < 170; i++) scene.step(1 / 60)
  assert.equal(scene.render().length, 320 * 180 * 4)
  assert.ok(scene.crashSites.length)
  for (let i = 0; i < site.life * 60; i++) scene.step(1 / 60)
  assert.equal(scene.crashSites.length, 0)
  return wet
}

const surfaces = new Set()
for (const region of ['ocean', 'forest', 'islands', 'fjord', 'valley', 'mixed']) {
  surfaces.add(impacts(region))
  if (surfaces.size === 2) break
}
assert.deepEqual(surfaces, new Set([false, true]))
console.log('通过同航线击落后坠机位置、海面水环、陆地残迹及定时清理验证')
wingReports()
console.log('通过僚机目视敌情、规避通报、重复合并和紧急告警优先级验证')
consecutiveRolls()
console.log('通过三种机型 60 / 120 Hz 提前输入、缓冲边界、单击与重复按键验证')
maneuvers()
console.log('通过手动与指令特技、动作完成提示、自动表演静默和战绩不变验证')
damagedSortie()
console.log('通过同航线雷击受损前后的速度、转向、爬升和完整维修验证')
wingLoss()
promotions('interceptor')
longRangeAttack()
promotions('bomber')
console.log('通过机炮、导弹、轰炸机炮塔击落玩家与僚机的归属，长机十级晋升、机体强化、编队重排和继任验证')
