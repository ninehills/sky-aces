import assert from 'node:assert/strict'
import { defaults } from '../src/controls.js'
import { byType } from '../src/lib/aircraft.js'
import { createScene } from '../src/lib/eject/scene.js'
import { dogfight } from './encounter.mjs'

const calm = { ...defaults, enemies: 0, interceptors: 0, bombers: 0, stunts: false }
const formation = { ...calm, bombers: 10, foeFire: false }
const advance = (scene, frames) => {
  for (let i = 0; i < frames; i++) scene.step(1 / 60)
}

function rescue(scene) {
  scene.setKeys(0, 1, false)
  for (let i = 0; i < 900 && !scene.did.out; i++) scene.step(1 / 60)
  assert.ok(scene.did.out)
  scene.setKeys(0, 0, false)
  for (let i = 0; i < 1500 && scene.did.out; i++) {
    scene.step(1 / 60)
    if (i % 60 === 0) scene.render()
  }
  assert.ok(!scene.did.out)
}

function deployment(types) {
  const pending = [...types]
  const scene = createScene(formation, pool => {
    const next = pending.shift()
    assert.ok(next, '友军战果不应再次抽奖')
    return pool.find(effect => effect.ally === next)
  }, () => byType.fighter)
  scene.resize(270, 190)
  scene.setKeys(0.1, 0, false)
  scene.setKeys(0, 0, false)
  for (let i = 0; i < types.length; i++) {
    scene.setParams(calm)
    scene.setParams(formation)
    for (let frame = 0; frame < 1800 && pending.length === types.length - i; frame++) {
      if (scene.radar.locked && frame % 45 === 0) scene.missile()
      scene.step(1 / 60)
    }
    assert.equal(pending.length, types.length - i - 1)
  }
  return scene
}

function checkSelection() {
  const fixed = { ...calm, playerType: 'bomber' }
  const scene = dogfight(fixed, undefined, () => byType.interceptor)
  scene.resize(270, 190)
  assert.equal(scene.aircraft.type, 'bomber')
  assert.equal(scene.ammo.rounds, 1200)
  rescue(scene)
  assert.equal(scene.aircraft.type, 'bomber')
  scene.setParams(calm)
  assert.equal(scene.aircraft.type, 'bomber')
  advance(scene, 480)
  rescue(scene)
  assert.equal(scene.aircraft.type, 'interceptor')
  advance(scene, 480)
  scene.setFire(true)
  scene.missile()
  advance(scene, 60)
  scene.setFire(false)
  const { x, y, z } = scene.radar.me
  scene.setParams(fixed)
  assert.equal(scene.radar.me.turrets.length, 5)
  assert.equal(scene.ammo.rounds, 1080)
  assert.equal(scene.ammo.hasRails, false)
  scene.missile()
  assert.equal(scene.did.launched, 1)
  scene.setParams({ ...calm, playerType: 'interceptor' })
  assert.deepEqual([scene.radar.me.x, scene.radar.me.y, scene.radar.me.z], [x, y, z])
  assert.equal(scene.radar.me.turrets.length, 0)
  assert.equal(scene.ammo.missiles, 7)
  assert.equal(scene.ammo.rounds, 216)
  scene.missile()
  scene.setParams({ ...calm, playerType: 'fighter' })
  assert.equal(scene.ammo.missiles, 5)
  scene.setParams({ ...calm, playerType: 'interceptor' })
  assert.equal(scene.ammo.missiles, 6)
  scene.drill('calm')
  scene.setParams(fixed)
  assert.equal(scene.aircraft.type, 'fighter')
  scene.drill('')
  assert.equal(scene.aircraft.type, 'bomber')
}

function checkCollisions() {
  const params = { ...calm, foeFire: false, crash: false, jetScale: 1.6 }
  const group = dogfight({ ...params, enemies: 10 })
  group.resize(270, 190)
  group.setKeys(0.1, 0, false)
  group.setKeys(0, 0, false)
  advance(group, 310)
  assert.equal(group.radar.foes.filter(f => f.state === 1).length, 2)
  assert.equal(group.kills, 0)
  const scene = dogfight({ ...params, bombers: 1, invertY: false })
  scene.resize(270, 190)
  for (let i = 0; i < 600 && !scene.did.out; i++) {
    const { me, foes: [target] } = scene.radar
    const turn = Math.atan2(target.x - me.x, me.y - target.y) - me.yaw
    scene.setKeys(2 * Math.atan2(Math.sin(turn), Math.cos(turn)), (target.z - me.z) / 100, true)
    scene.step(1 / 60)
  }
  assert.ok(scene.did.out)
  assert.equal(scene.radar.foes[0].state, 1)
}

checkSelection()
checkCollisions()

for (const type of ['fighter', 'interceptor', 'bomber']) {
  const scene = dogfight(calm, undefined, () => byType[type])
  scene.resize(270, 190)
  assert.equal(scene.aircraft.type, 'fighter')
  rescue(scene)
  const model = byType[type]
  assert.equal(scene.radar.me.type, type)
  assert.equal(scene.hull, model.hp)
  assert.equal(scene.hullMax, model.hp)
  assert.equal(scene.ammo.rounds, model.ammo)
  assert.equal(scene.ammo.missiles, model.missiles)
  advance(scene, 480)
  const { vx, vy } = scene.radar.me
  assert.ok(Math.abs(Math.hypot(vx, vy) - model.speed) < 1)
  scene.setFire(true)
  scene.missile()
  advance(scene, 60)
  scene.setFire(false)
  assert.equal(scene.did.rounds, model.gunRate * (type === 'bomber' ? 3 : 1))
  assert.equal(scene.ammo.rounds, model.ammo - scene.did.rounds)
  assert.equal(scene.did.launched, type === 'bomber' ? 0 : 1)
  scene.setParams({ ...formation, killRewards: false, missiles: 0, enemies: 3, bombers: 5, interceptors: 2 })
  for (const view of ['chase', 'cockpit', 'top']) {
    advance(scene, 400)
    assert.equal(scene.view, view)
    assert.equal(scene.render().length, 270 * 190 * 4)
    scene.toggleView()
  }
  if (type === 'bomber') {
    const forward = scene.radar.me.turrets.filter(t => t.manual)
    const automatic = scene.radar.me.turrets.filter(t => !t.manual)
    assert.deepEqual(forward.map(t => t.name), ['nose', 'left', 'right'])
    assert.ok(forward.every(t => t.forward && t.fired === model.gunRate))
    assert.deepEqual(automatic.map(t => t.name), ['tail', 'belly'])
    assert.ok(automatic.some(t => t.fired > 0))
    assert.equal(scene.ammo.hasRails, false)
    assert.equal(scene.radar.lock, -1)
  }
  scene.drill('calm')
  assert.equal(scene.aircraft.type, 'fighter')
  scene.drill('')
  assert.equal(scene.aircraft.type, type)
  assert.equal(scene.ammo.hasRails, type !== 'bomber')
}

for (const type of ['fighter', 'interceptor', 'bomber']) {
  const scene = deployment([type])
  const start = scene.radar.allies[0]
  assert.equal(start.hp, byType[type].hp)
  scene.setParams({ ...formation, enemies: 2, bombers: 3, interceptors: 3 })
  advance(scene, 60 * 45)
  scene.render()
  const [ally] = scene.radar.allies
  assert.equal(ally.type, type)
  assert.equal(scene.did.alliedMissiles, ally.launched)
  assert.equal(scene.did.enemyMissiles, 0)
  assert.equal(ally.hp, byType[type].hp)
  assert.equal(scene.hull, scene.hullMax)
  assert.ok(Math.hypot(ally.x - start.x, ally.y - start.y) > 50)
  assert.equal(scene.rewards.items[0].hp, ally.hp)
  assert.equal(scene.rewards.notice, undefined)
  if (type === 'bomber') {
    assert.equal(ally.launched, 0)
    assert.ok(ally.turrets.some(t => t.fired > 0))
  } else {
    assert.ok(ally.fired > 0)
    assert.ok(ally.launched > 0)
  }
  scene.setParams({ ...formation, foeFire: true })
  for (let i = 0; i < 60 * 200 && scene.rewards; i++) scene.step(1 / 60)
  assert.equal(scene.radar.allies.length, 0, type)
  assert.equal(scene.rewards, null)
}

function automaticFire(aimAssist) {
  const scene = deployment(['fighter', 'interceptor', 'bomber'])
  scene.setParams({ ...formation, enemies: 3, interceptors: 3, bombers: 4, foeFire: true, aimAssist })
  const snapshots = []
  for (let i = 0; i < 15; i++) {
    advance(scene, 60)
    snapshots.push({ radar: scene.radar, hp: scene.hull, kills: scene.kills })
  }
  const firing = unit => unit.fired > 0 || unit.turrets.some(t => t.fired > 0)
  assert.ok(snapshots.some(s => s.radar.allies.some(firing)))
  assert.ok(snapshots.some(s => s.radar.foes.some(firing)))
  assert.equal(scene.did.rounds, 0)
  return snapshots
}

assert.deepEqual(automaticFire(10), automaticFire(0), '玩家机炮辅助设置不应改变友军或敌军交战结果')

function bomberDefense(aimAssist) {
  const scene = dogfight(calm, undefined, () => byType.bomber)
  scene.resize(270, 190)
  rescue(scene)
  scene.setParams({ ...formation, bombers: 5, aimAssist, killRewards: false, weather: 'clear', clouds: 0 })
  scene.setKeys(0.2, 0, false)
  advance(scene, 60 * 32)
  const { me, foes } = scene.radar
  assert.ok(me.turrets.filter(t => t.forward).every(t => t.fired === 0))
  assert.ok(me.turrets.some(t => t.fired > 0))
  return { turrets: me.turrets, foes }
}

assert.deepEqual(bomberDefense(10), bomberDefense(0), '玩家机炮辅助设置不应改变自动炮塔的射击')

const refreshed = deployment(['fighter', 'fighter'])
assert.equal(refreshed.radar.allies.length, 1)
assert.equal(refreshed.radar.allies[0].hp, byType.fighter.hp)
assert.equal(refreshed.radar.allies[0].fired, 0)
assert.equal(refreshed.rewards.notice.refreshed, true)
const squad = deployment(['fighter', 'interceptor', 'bomber'])
squad.setParams({ ...calm, ammo: 0, missiles: 0 })
squad.setFire(true)
const launched = squad.did.launched
for (let i = 0; i < 60; i++) {
  squad.missile()
  advance(squad, 60)
  assert.equal(squad.radar.lock, -1)
  assert.equal(squad.hull, squad.hullMax)
  assert.deepEqual(squad.radar.allies.map(a => a.hp), [9, 7, 18])
}
squad.setFire(false)
for (const playerType of ['fighter', 'interceptor', 'bomber']) {
  squad.setParams({ ...calm, weather: 'clear', playerType })
  for (let s = 0; s < 90; s++) {
    squad.setKeys(0, 0, s >= 15 && s < 25)
    advance(squad, 60)
    const { me, allies } = squad.radar
    assert.equal(allies.length, 3)
    for (const a of allies) assert.ok(Math.hypot(a.x - me.x, a.y - me.y) < 1500, playerType + ' 归队 ' + a.type)
  }
}
squad.setParams(calm)
assert.ok(squad.did.launched > launched)
assert.ok(squad.did.rounds > 0)
rescue(squad)
assert.equal(squad.radar.allies.length, 3)
assert.equal(squad.rewards.items.length, 3)
squad.setParams({ ...calm, killRewards: false })
assert.equal(squad.radar.allies.length, 0)
assert.equal(squad.rewards, null)
console.log('通过机型切换与重生、巡航与武器配置、手动与自动炮塔、友军作战、误伤和碰撞验证')
