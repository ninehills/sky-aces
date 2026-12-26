import assert from 'node:assert/strict'
import { defaults } from '../src/controls.js'
import { byType } from '../src/lib/aircraft.js'
import { createScene } from '../src/lib/eject/scene.js'
import { generateMap } from '../src/lib/eject/world.js'

const base = { ...defaults, terrain: 'ocean', stunts: false, playerType: 'fighter', autoRepair: false }
const map = generateMap(base)
const levels = ['easy', 'medium', 'hard']
const hz = 120

function fly(config, roll) {
  const scene = createScene(config, roll, () => byType.fighter, map)
  scene.resize(320, 180)
  scene.setKeys(0.01, 0, false)
  scene.setKeys(0, 0, false)
  return scene
}

function sortie(scene, route) {
  const amplitude = (route % 4) * 0.21
  const frequency = 0.22 + Math.floor(route / 4) * 0.17
  let hits = 0, elapsed = 0, missiles = 0, peak = 0
  for (let i = 0; i < hz * 42; i++) {
    elapsed += 1 / hz
    if (i % 4 === 0) scene.setKeys(
      Math.sin(elapsed * frequency + route * 6.11) * amplitude,
      route >= 4 ? Math.sin(elapsed * 0.43 + route) * 0.095 : 0,
      route % 3 === 2 && elapsed % 9 < 2.7,
    )
    scene.step(1 / hz)
    const sounds = scene.takeSounds()
    if (sounds.includes('hit')) hits++
    for (const cue of sounds) if ((cue.name ?? cue) === 'foeMissile') missiles++
    if (i % 12 === 0) peak = Math.max(peak, scene.radar.inbound.length)
    if (scene.did.out) break
  }
  return { elapsed, hits, missiles, peak, loss: Number(scene.did.out) }
}

function duels(level) {
  const result = { sorties: 0, losses: 0, hits: 0, seconds: 0, missiles: 0, peak: 0 }
  for (const types of [[1, 0, 0], [0, 1, 0], [0, 0, 1], [1, 1, 1]]) {
    const [enemies, interceptors, bombers] = types
    const config = { ...base, enemies, interceptors, bombers, enemyDifficulty: level, killRewards: false }
    for (let route = 0; route < 12; route++) {
      const scene = fly(config, undefined)
      for (const f of scene.radar.foes) {
        assert.equal(f.hp, byType[f.type].hp)
        assert.equal(f.missiles, byType[f.type].missiles)
      }
      const { elapsed, hits, loss, missiles, peak } = sortie(scene, route)
      result.missiles += missiles
      result.peak = Math.max(peak, result.peak)
      result.losses += loss
      result.hits += hits
      result.seconds += elapsed
      result.sorties++
    }
  }
  result.seconds = Math.round(result.seconds)
  return result
}

function wingFlight() {
  const empty = { ...base, enemies: 0, interceptors: 0, bombers: 0, foeFire: false }
  const waiting = ['fighter', 'interceptor', 'bomber']
  const scene = fly(empty, pool => {
    const type = waiting.shift()
    return pool.find(r => r.ally === type)
  })
  while (waiting.length) {
    const before = waiting.length
    scene.setParams(empty)
    scene.setParams({ ...empty, bombers: 10 })
    for (let i = 0; i < 30 * hz && before === waiting.length; i++) {
      if (i % 90 === 0 && scene.radar.locked) scene.missile()
      scene.step(1 / hz)
    }
    assert.equal(waiting.length, before - 1)
  }
  scene.setParams(empty)
  return scene
}

function changeOrders() {
  const modes = new Set()
  const rates = { enemy: [], ally: [] }
  let divided = false
  for (const enemyDifficulty of levels) {
    const scene = wingFlight()
    for (const allyDifficulty of levels) {
      const config = { ...base, enemies: 4, interceptors: 3, bombers: 3, enemyDifficulty, allyDifficulty }
      const before = scene.radar
      scene.setParams(config)
      const deployed = scene.radar
      assert.deepEqual(deployed.allies, before.allies)
      if (before.foes.length) assert.deepEqual(deployed.foes, before.foes)
      for (let i = 0; i < hz; i++) scene.step(1 / hz)
      const { allies, foes } = scene.radar
      assert.ok(allies.length && foes.length === 10 + scene.score.reinforcements)
      const decisionRate = (units, start, level) => {
        const frequencies = []
        for (const unit of units) {
          assert.ok([unit.x, unit.y, unit.z, unit.vx, unit.vy, unit.vz, unit.yaw].every(Number.isFinite))
          if (unit.state) continue
          assert.equal(unit.ai.level, level)
          assert.equal(unit.missiles + unit.launched, byType[unit.type].missiles)
          modes.add(unit.ai.mode)
          const old = start.find(u => u.slot === unit.slot)
          if (old?.state || unit.ai.decisions < (old?.ai.decisions ?? 0)) continue
          frequencies.push(unit.ai.decisions - (old?.ai.decisions ?? 0))
        }
        assert.ok(frequencies.length)
        return frequencies.reduce((sum, v) => sum + v, 0) / frequencies.length
      }
      rates.ally.push(decisionRate(allies, deployed.allies, allyDifficulty))
      rates.enemy.push(decisionRate(foes, deployed.foes, enemyDifficulty))
      if (new Set(foes.filter(f => !f.state && f.ai.target != null).map(f => f.ai.target)).size > 1) divided = true
    }
  }
  assert.ok(divided && modes.has('gunRun') && modes.has('cover'))
  for (let i = 0; i < 3; i++) {
    assert.ok(rates.ally[i * 3] < rates.ally[i * 3 + 1] && rates.ally[i * 3 + 1] < rates.ally[i * 3 + 2])
    assert.ok(rates.enemy[i] < rates.enemy[3 + i] && rates.enemy[3 + i] < rates.enemy[6 + i])
  }
}

assert.equal(defaults.enemyDifficulty, 'medium')
assert.equal(defaults.allyDifficulty, 'medium')
changeOrders()
const results = levels.map(duels)
for (let i = 1; i < results.length; i++) {
  const last = results[i - 1], next = results[i]
  assert.ok(next.seconds < last.seconds)
  assert.ok(next.hits / next.seconds > last.hits / last.seconds)
  assert.ok(next.missiles / next.seconds > last.missiles / last.seconds)
  assert.ok(next.peak > last.peak)
}
console.log('通过双方难度独立切换、编队分工和实战回归', JSON.stringify(results))
