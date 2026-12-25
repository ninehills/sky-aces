import assert from 'node:assert/strict'
import { defaults } from '../src/controls.js'
import { generateMap } from '../src/lib/eject/world.js'
import { createScene } from '../src/lib/eject/scene.js'
import { weatherNames } from '../src/lib/weather/climate.js'

const base = {
  ...defaults, seed: 2, terrain: 'ocean', timeOfDay: 'day', weather: 'thunder', autoRepair: false,
  playerType: 'fighter', enemies: 0, interceptors: 0, bombers: 0, foeFire: false, stunts: false,
  intro: false, followPointer: false, cloudCut: true, grain: 0,
}
const map = generateMap(base)
function sortie(options, reward, terrain) {
  const choose = pool => pool.find(effect => effect.id === reward)
  const scene = createScene({ ...base, ...options }, choose, undefined, terrain ?? map)
  scene.resize(320, 190)
  scene.setKeys(0.1, 0, false)
  scene.setKeys(0, 0, false)
  return scene
}

function cruise(scene, duration, hz) {
  for (let i = 0; i < Math.round(duration * hz); i++) {
    scene.step(1 / hz)
    scene.takeSounds()
  }
}

function forecast() {
  const params = { ...base, weather: 'auto', weatherInterval: 15 }
  const scene = sortie(params, null)
  const visited = new Set()
  const air = scene.weather
  let raining = false, drying = false
  for (let i = 0; i < 4400; i++) {
    const previous = air.rain, cover = air.threshold
    scene.step(0.05)
    scene.takeSounds()
    assert.ok(Math.abs(air.rain - previous) < 0.01)
    assert.ok(Math.abs(air.threshold - cover) < 0.007)
    if (air.rain > 0.5 && air.wet < air.rain) raining = true
    if (air.rain < 0.01 && air.wet > 0.05) drying = true
    if (!visited.has(air.name)) {
      const pixels = scene.render()
      assert.equal(pixels.length, 320 * 190 * 4)
      assert.ok(new Uint32Array(pixels.buffer).every(c => c >>> 24 === 255))
      visited.add(air.name)
    }
  }
  assert.deepEqual(visited, new Set(Object.keys(weatherNames)))
  assert.ok(raining && drying)
  scene.setParams({ ...base, clouds: 0 })
  cruise(scene, 3, 60)
  assert.equal(air.electric + air.mist + air.gust + air.rainHere + air.fog + air.whiteout, 0)
  scene.setParams(base)
  scene.drill('calm')
  cruise(scene, 4, 60)
  assert.equal(air.name, 'clear')
  assert.equal(air.bolt, null)
  scene.drill('')
  cruise(scene, 0.2, 60)
  assert.equal(air.name, 'thunder')
}

function cover() {
  const scene = sortie({ enemies: 3, foeFire: true, killRewards: false }, null)
  cruise(scene, 11.3, 60)
  const pursuing = scene.radar.foes.filter(f => f.visible && f.ai.target != null).map(f => f.slot)
  assert.ok(pursuing.length)
  cruise(scene, 0.7, 60)
  assert.equal(scene.weather.whiteout, 1)
  assert.equal(scene.radar.lock, -1)
  assert.equal(scene.sight.target, -1)
  const active = scene.radar.foes.filter(f => f.state === 0)
  assert.ok(active.every(f => !f.visible && f.ai.target == null))
  const search = active.filter(f => pursuing.includes(f.slot))
  assert.ok(search.length && search.every(f => f.ai.mode === 'search'))
  assert.equal(scene.kills, 0)
  const pixels = scene.render()
  assert.ok(new Set(new Uint32Array(pixels.buffer).subarray(0, 320 * 34)).size > 2)
  cruise(scene, 4, 60)
  assert.equal(scene.weather.whiteout, 0)
  assert.ok(scene.radar.foes.some(f => f.visible && f.ai.target != null))
}

function visibility() {
  const desert = { ...map, matMap: new Uint8Array(map.matMap.length).fill(7) }
  const ocean = sortie({}, null), land = sortie({}, null, desert)
  for (const [seconds, blind] of [[1, false], [11, true], [2, false]]) {
    for (const scene of [ocean, land]) {
      cruise(scene, seconds, 60)
      assert.equal(scene.weather.whiteout === 1, blind)
    }
    const a = ocean.render(), b = land.render()
    let differences = 0
    for (let i = 0; i < a.length; i += 4) if (a[i] !== b[i]) differences++
    if (blind) assert.equal(differences, 0)
    else assert.ok(differences > 1500)
  }
}

function lightning(hz, reward) {
  const scene = sortie({ bombers: reward ? 2 : 0, foeFire: reward === 'armor' }, reward)
  const air = scene.weather
  let fired = false, received = false, entered = -1, hit = -1, echo = -1, crack = -1
  let expected = Infinity
  for (let i = 0; i < hz * 15; i++) {
    const hull = scene.hull
    scene.step(1 / hz)
    if (reward && !fired && scene.radar.locked) {
      scene.missile()
      fired = true
    }
    if (reward && !received && scene.kills) {
      assert.equal(scene.rewards.notice.effect.id, reward)
      scene.setParams(base)
      received = true
    }
    if (air.bolt && !air.bolt.local && !isFinite(expected)) {
      assert.ok(air.bolt.points.length >= 20)
      expected = air.tick + 0.075 + air.bolt.distance / 342
    }
    if (air.charge > 0.5 && entered < 0) entered = air.tick
    for (const event of scene.takeSounds()) {
      if (event.name === 'rumble' && echo < 0) echo = air.tick
      if (event.name === 'crack' && hit >= 0) crack = air.tick
      if (event !== 'arc') continue
      assert.equal(hit, -1)
      assert.ok(air.charge > 0 && air.bolt.local && air.flash > 0)
      hit = air.tick
      assert.ok(hit - entered > 0.22)
      const loss = reward === 'shield' || reward === 'immune' ? 0 : 3
      assert.equal(hull, scene.hullMax)
      assert.equal(scene.hull, hull - loss)
      assert.equal(air.strikeLoss, loss)
      assert.equal(air.strikeGuard, loss ? '' : reward)
      assert.ok(air.bolt.points.some(p => p.order === 2))
      assert.ok(air.bolt.points.some(p => p.order === 1 && p.power < 0.2))
      if (reward === 'shield') assert.equal(scene.rewards.extra, 1)
    }
  }
  assert.ok(hit > 0 && entered > 0 && crack > hit)
  assert.ok(Math.abs(echo - expected) <= 1 / hz + 1e-6)
  assert.equal(scene.rescuing, false)
  assert.equal(scene.kills, Number(!!reward))
  return hit
}

forecast()
cover()
visibility()
const strikes = []
for (const hz of [30, 60, 120, 144]) {
  for (const reward of [null, 'armor', 'shield', 'immune']) strikes.push(lightning(hz, reward))
}
assert.ok(Math.max(...strikes) - Math.min(...strikes) <= 1 / 30 + 1e-8)
console.log('通过七种天气连续变化、穿云与脱离、AI 搜索、雷声传播以及四种帧率的雷击和防护验证')
