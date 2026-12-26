import assert from 'node:assert/strict'
import { defaults } from '../src/controls.js'
import { dogfight } from './encounter.mjs'
import { FOCUS_GAIN } from '../src/lib/eject/flight-controls.js'

const empty = { ...defaults, enemies: 0, interceptors: 0, bombers: 0, stunts: false }
function flight(options) {
  const scene = dogfight({ ...empty, ...options })
  scene.resize(270, 190)
  return scene
}

function checkRate() {
  const scene = flight({ ammo: 0 })
  scene.setFire(true)
  for (const fps of [20, 30, 60, 120]) {
    for (const gunRate of [1, 6, 18, 37, 60]) {
      scene.setParams({ ...empty, ammo: 0, gunRate })
      const start = scene.did.rounds
      for (let frame = 0; frame < fps * 2; frame++) scene.step(1 / fps)
      assert.equal(scene.did.rounds - start, gunRate * 2, `${gunRate} 发/秒，${fps} 帧/秒`)
      scene.render()
    }
  }
  scene.setParams({ ...empty, weapons: false })
  const before = scene.did.rounds
  for (let i = 0; i < 120; i++) scene.step(1 / 60)
  assert.equal(scene.did.rounds, before)
  assert.equal(scene.sight, null)
  scene.setFire(false)
  scene.setParams({ ...empty, gunSight: false })
  scene.step(1 / 60)
  assert.equal(scene.sight, null)
  scene.setParams(empty)
  assert.equal(scene.sight.target, -1)
  scene.setParams({ ...empty, gunRate: 1 })
  scene.setFire(true)
  scene.step(1 / 60)
  assert.equal(scene.did.rounds, before + 1)
  assert.equal(scene.audio.gun, 1)
  for (let i = 0; i < 59; i++) scene.step(1 / 60)
  assert.equal(scene.audio.gun, 0)
  scene.step(1 / 60)
  assert.equal(scene.did.rounds, before + 2)
  assert.equal(scene.audio.gun, 1)
}

function checkRoster() {
  const scene = flight(defaults)
  scene.step(1 / 60)
  const [fighter, interceptor, bomber] = scene.radar.foes
  assert.deepEqual(
    scene.radar.foes.map((f) => f.type),
    ['fighter', 'interceptor', 'bomber'],
  )
  assert.ok(Math.hypot(interceptor.vx, interceptor.vy) > 1.5 * Math.hypot(fighter.vx, fighter.vy))
  assert.ok(Math.hypot(bomber.vx, bomber.vy) < Math.hypot(fighter.vx, fighter.vy))
  assert.ok(bomber.hp > fighter.hp)
  assert.ok(fighter.leader && !interceptor.leader && !bomber.leader)
  scene.setParams({ ...defaults, enemies: 0 })
  const successor = { ...interceptor, leader: true }
  assert.deepEqual(scene.radar.foes, [successor, bomber])
  scene.setParams({ ...defaults, enemies: 2, interceptors: 3, bombers: 5 })
  assert.equal(scene.radar.foes.length, 10)
  assert.deepEqual(scene.radar.foes[2], successor)
  assert.deepEqual(scene.radar.foes[5], bomber)
  scene.setParams({ ...defaults, enemies: 7, interceptors: 8, bombers: 9 })
  assert.equal(scene.radar.foes.length, 10)
  scene.setParams({ ...empty, bombers: 10 })
  assert.equal(scene.radar.foes.filter((f) => f.type === 'bomber').length, 10)
  for (const view of ['cockpit', 'top', 'chase']) {
    scene.setParams({ ...empty, bombers: 10, view })
    for (let i = 0; i < 120; i++) scene.step(1 / 60)
    assert.equal(scene.view, view)
    assert.equal(scene.render().length, 270 * 190 * 4)
  }
  scene.drill('target')
  assert.deepEqual(
    scene.radar.foes.map((f) => f.type),
    ['fighter'],
  )
  scene.drill('')
  assert.equal(scene.radar.foes.filter((f) => f.type === 'bomber').length, 10)
  scene.setParams(empty)
  scene.step(1 / 60)
  assert.equal(scene.radar.foes.length, 0)
  assert.equal(scene.threat, 99)
  scene.setParams({ ...empty, bombers: 1 })
  const before = scene.radar.foes[0]
  scene.setParams({ ...empty, enemies: 1, bombers: 1 })
  const [added, kept] = scene.radar.foes
  assert.deepEqual(kept, before)
  assert.ok(Math.hypot(added.x - kept.x, added.y - kept.y) > 10)
  checkCombinations(scene)
}

function checkCombinations(scene) {
  const counts = Array.from({ length: 11 }, (_, n) => n)
  const pairs = counts.flatMap((fighters) => counts.map((interceptors) => [fighters, interceptors]))
  let combinations = 0
  for (const [enemies, interceptors] of pairs) {
    for (let bombers = 0; bombers <= 10 - enemies - interceptors; bombers++) {
      scene.setParams({ ...empty, enemies, interceptors, bombers })
      scene.step(1 / 60)
      const { foes } = scene.radar
      const count = (type) => foes.filter((f) => f.type === type).length
      assert.equal(foes.length, enemies + interceptors + bombers)
      assert.equal(foes.filter(f => f.leader).length, Number(foes.length > 0))
      assert.deepEqual([count('fighter'), count('interceptor'), count('bomber')], [enemies, interceptors, bombers])
      combinations++
    }
  }
  assert.equal(combinations, 286)
}

function checkTurrets() {
  const scene = flight({ bombers: 1, playerType: 'fighter', terrain: 'ocean', weather: 'clear', clouds: 0, autoRepair: false })
  scene.setKeys(0.44, 0, false)
  const counts = [0, 0, 0, 0, 0]
  assert.deepEqual(
    scene.radar.foes[0].turrets.map((t) => t.name),
    ['nose', 'tail', 'belly', 'left', 'right'],
  )
  let hits = 0,
    ejected = false,
    rescued = false
  for (let frame = 0; frame < 90 * 60; frame++) {
    scene.step(1 / 60)
    const { foes, inbound } = scene.radar
    assert.equal(inbound.length, 0)
    const events = scene.takeSounds()
    assert.ok(!events.includes('foeMissile'))
    hits += Number(events.includes('hit'))
    if (scene.did.out) ejected = true
    else if (ejected) rescued = true
    const forward = foes[0].turrets.filter(t => t.forward)
    assert.equal(forward.length, 3)
    assert.ok(forward.every(t => t.fired === forward[0].fired && Math.abs(t.yaw) < 0.16))
    foes[0].turrets.forEach((t, i) => (counts[i] = Math.max(counts[i], t.fired)))
    if (frame % 120 === 0) scene.render()
  }
  assert.ok(
    counts.every((c) => c > 0),
    '五座炮塔均应有射击记录',
  )
  assert.ok(hits > 0 && ejected && rescued, '应发生受击、弹射及救援')
  const passive = flight({ bombers: 10, foeFire: false })
  for (let frame = 0; frame < 30 * 60; frame++) {
    passive.step(1 / 60)
    assert.ok(passive.radar.foes.every((f) => f.turrets.every((t) => t.fired === 0)))
    assert.equal(passive.radar.inbound.length, 0)
  }
}

function engage(type, fps) {
  const scene = flight({ [type]: 1, foeFire: false, invertY: false, gunRate: 30, killRewards: false })
  let lastYaw = scene.radar.me.yaw,
    lastError,
    turnRate = 0,
    tracked = false
  for (let frame = 0; frame < fps * 12 && !scene.did.downed; frame++) {
    const {
      me,
      foes: [foe],
    } = scene.radar
    const { x, y, z, yaw, pitch } = me
    const yawRate = (yaw - lastYaw) * fps
    lastYaw = yaw
    const { impact, bore, time, aim } = scene.sight
    let error = Math.atan2(foe.x - x, -(foe.y - y)) - yaw
    let elevation = Math.atan2(foe.z - z, Math.hypot(foe.x - x, foe.y - y))
    let aligned = false
    if (impact) {
      const dx = impact.x - bore.x,
        dy = impact.y - bore.y,
        dz = impact.z - bore.z
      const travel = time * 620
      error = (dx * Math.cos(yaw) + dy * Math.sin(yaw)) / travel
      elevation = pitch + dz / travel
      aligned = !!aim
      if (Math.hypot(impact.x - foe.x, impact.y - foe.y) > 10) tracked = true
    }
    const nose = elevation - Math.abs(yawRate) * 0.08
    const climb = nose + Math.sign(nose) * 0.021
    error = Math.atan2(Math.sin(error), Math.cos(error))
    if (lastError !== undefined) {
      const rate = Math.max(-1.5, Math.min(1.5, (error - lastError) * fps + yawRate))
      turnRate += (rate - turnRate) * (1 - Math.exp(-12 / fps))
    }
    lastError = error
    const gain = aligned ? FOCUS_GAIN : 1
    scene.setKeys(
      (error * 9 + turnRate + (turnRate - yawRate) * 2.2) / defaults.agility / gain,
      climb / gain / (climb > 0 ? 1.4 : 0.62),
      false,
    )
    scene.setFire(aligned)
    scene.step(1 / fps)
    if (frame % 10 === 0) scene.render()
  }
  assert.ok(tracked)
  assert.equal(scene.did.downed, 1, `${type}，${fps} 帧/秒`)
  assert.equal(scene.did.launched, 0)
  assert.equal(scene.kills, 1)
  assert.ok(scene.did.rounds > 0)
  assert.equal(scene.ammo.rounds, defaults.ammo - scene.did.rounds)
  assert.equal(scene.sight.target, -1)
  scene.setFire(false)
  for (let i = 0; i < fps * 10; i++) scene.step(1 / fps)
  assert.equal(scene.radar.foes[0].state, 0)
  assert.equal(scene.radar.foes[0].type, { enemies: 'fighter', interceptors: 'interceptor', bombers: 'bomber' }[type])
}

function checkAim() {
  for (const firing of [false, true]) {
    const scene = flight({})
    const start = scene.radar.me.yaw
    scene.setFire(firing)
    scene.setKeys(1, 0, false)
    scene.pointerMove(10, 100)
    for (let i = 0; i < 6; i++) scene.step(1 / 60)
    scene.setKeys(0, 0, false)
    for (let i = 0; i < 60; i++) scene.step(1 / 60)
    const angle = (scene.radar.me.yaw - start) * 180 / Math.PI
    assert.ok(Math.abs(angle - (firing ? 0.67 : 1.68)) < 0.05)
    assert.ok(firing ? scene.magnification > 1.15 : scene.magnification === 1)
    scene.setFire(false)
    for (let i = 0; i < 60; i++) scene.step(1 / 60)
    assert.equal(scene.magnification, 1)
  }
  for (const aimAssist of [0, 2, 5]) {
    const scene = flight({ enemies: 1, foeFire: false, killRewards: false, aimAssist })
    scene.setKeys(-1, 0, false)
    for (let i = 0; i < 140; i++) {
      if (i === 18) scene.setKeys(0, 0, false)
      if (i === 29) {
        assert.equal(!!scene.sight.aim, aimAssist === 5)
        scene.setFire(true)
      }
      if (i === 60) scene.setFire(false)
      scene.step(1 / 60)
    }
    assert.equal(scene.did.rounds, 10)
    assert.equal(scene.kills, aimAssist === 5 ? 1 : 0)
  }
}

checkAim()
checkRate()
checkRoster()
checkTurrets()
for (const fps of [20, 30, 60, 120]) {
  for (const type of ['enemies', 'interceptors', 'bombers']) engage(type, fps)
}
console.log('通过射速、编队、五座炮塔、禁射、弹射救援以及 12 组机炮跟踪击落和重生验证')
