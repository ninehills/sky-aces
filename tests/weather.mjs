import assert from 'node:assert/strict'
import { defaults } from '../src/controls.js'
import { generateMap } from '../src/lib/eject/world.js'
import { dogfight } from './encounter.mjs'
import { DIAMETER } from '../src/lib/eject/radar.js'
import { weatherNames } from '../src/lib/weather/climate.js'

const base = {
  ...defaults, seed: 2, terrain: 'ocean', timeOfDay: 'day', weather: 'thunder', autoRepair: false,
  playerType: 'fighter', enemies: 0, interceptors: 0, bombers: 0, foeFire: false, stunts: false,
  intro: false, followPointer: false, cloudCut: true, grain: 0,
}
const map = generateMap(base)
function sortie(options, reward, terrain) {
  const choose = pool => pool.find(effect => effect.id === reward)
  const scene = dogfight({ ...base, ...options }, choose, undefined, terrain ?? map)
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
  const params = { ...base, weather: 'auto', initialWeather: 'cloudy', weatherInterval: 15, timeOfDay: 'auto', startHour: 5, dayLength: 4 }
  const scene = sortie(params, null)
  const visited = new Set()
  const transitions = {
    clear: ['cloudy', 'fog'], cloudy: ['overcast', 'clear', 'cells', 'fog'], overcast: ['cloudy', 'rain', 'fog', 'cells'],
    cells: ['rain', 'thunder'], thunder: ['rain'], rain: ['overcast', 'cells'], fog: ['clear', 'cloudy'],
  }
  const air = scene.weather
  let raining = false, drying = false
  for (let i = 0; i < 4400; i++) {
    const previous = air.rain, cover = air.threshold, name = air.name, light = air.direct
    scene.step(0.05)
    scene.takeSounds()
    assert.ok(Math.abs(air.rain - previous) < 0.01)
    assert.ok(Math.abs(air.direct - light) < 0.025)
    if (name !== air.name) {
      assert.ok(transitions[name].includes(air.name), name + ' → ' + air.name)
      if (air.name === 'fog') assert.ok(scene.hour < 9 || scene.hour > 20)
    }
    if (air.electric > 0.1) assert.ok(air.shade > 0.5 && air.deck > 0.69)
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

function daylightAndRain() {
  const cycle = { timeOfDay: 'auto', startHour: 5, dayLength: 1, weatherInterval: 180 }
  const morning = sortie({ ...cycle, weather: 'auto', initialWeather: 'fog' }, null)
  const fixed = sortie({ ...cycle, weather: 'fog' }, null)
  const haze = fixed.weather.fog
  assert.equal(morning.weather.fog, haze)
  for (let i = 0; i < 120 * 30; i++) {
    const prior = morning.weather.fog
    cruise(morning, 1 / 30, 30)
    cruise(fixed, 1 / 30, 30)
    assert.ok(Math.abs(prior - morning.weather.fog) < 0.02)
    assert.equal(fixed.weather.fog, haze)
    if (morning.hour >= 10 && morning.hour < 19) {
      assert.notEqual(morning.weather.name, 'fog')
      assert.ok(morning.weather.fog < 0.02)
    }
  }
  const fronts = [30, 120].map(hz => {
    const scene = sortie({ weather: 'auto', initialWeather: 'rain', weatherInterval: 15 }, null)
    const path = []
    for (let i = 0; i < 60; i++) {
      cruise(scene, 1, hz)
      const { name, sheet, showers, rainHere } = scene.weather
      if (path.at(-1) !== name) path.push(name)
      if (name === 'cells') assert.ok(sheet >= 0.32 && showers > 0.2 && rainHere > 0.3)
    }
    return path
  })
  assert.deepEqual(fronts[0], ['rain', 'cells', 'thunder', 'rain', 'overcast'])
  assert.deepEqual(fronts[1], fronts[0])
}

function sectors() {
  const clear = sortie({ weather: 'auto', weatherInterval: 15 }, null)
  const regions = new Set()
  for (let i = 0; i < 5200; i++) {
    clear.step(0.05)
    clear.takeSounds()
    assert.notEqual(clear.weather.name, 'fog')
    regions.add(clear.region)
  }
  assert.ok(regions.size > 2)
  for (const weather of Object.keys(weatherNames)) {
    const params = { weather, crash: false, autoRepair: false }
    const scene = sortie(params, null)
    const air = scene.weather
    const convection = weather === 'thunder' || weather === 'cells'
    const covered = convection || weather === 'overcast' || weather === 'rain'
    assert.equal(air.direct === 0, covered, weather)
    let local = 0, dry = false, charged = false, bolt = false, left = false
    for (let i = 0; i < 60 * 46; i++) {
      scene.step(1 / 60)
      scene.takeSounds()
      assert.equal(air.name, weather)
      if (air.charge > 0) assert.ok(air.mist > 0 && convection)
      if (air.bolt) bolt = true
      if (weather === 'rain') assert.ok(air.rainHere > 0.56)
      else if (!convection) assert.equal(air.rainHere + air.charge + air.electric, 0)
      if (air.rainHere === 0) dry = true
      if (air.charge > 0.12) charged = true
      local = Math.max(local, air.local)
      if (local > 0.3 && air.local === 0 && air.charge === 0) left = true
    }
    assert.equal(bolt, convection)
    assert.equal(charged, convection)
    assert.equal(left, convection)
    if (weather === 'cells') assert.ok(dry && local > 0.5)
    scene.setKeys(0, -0.7, false)
    cruise(scene, 13, 60)
    assert.ok(scene.radar.me.z > 600)
    assert.equal(air.rainHere + air.charge + air.whiteout + air.local, 0)
    assert.equal(scene.audio.rain + scene.audio.gust, 0)
  }
}

function stormCoverage() {
  for (const clouds of [0.05, 0.45, 1]) {
    const scene = sortie({ clouds }, null)
    const air = scene.weather
    let flashed = false
    for (let i = 0; i < 60 * 12; i++) {
      scene.step(1 / 60)
      scene.takeSounds()
      assert.equal(air.electric, 1)
      assert.equal(air.direct, 0)
      assert.equal(air.rainHere, scene.audio.rain)
      if (air.bolt) flashed = true
    }
    assert.ok(flashed)
    scene.setParams({ ...base, clouds: 0 })
    cruise(scene, 0.5, 60)
    assert.equal(air.bolt, null)
    assert.equal(air.rainHere + air.charge + air.electric + air.local + air.fog, 0)
    assert.equal(air.direct, 1)
  }
}

function cover() {
  const scene = sortie({ enemies: 3, killRewards: false }, null)
  cruise(scene, 9, 60)
  scene.setParams({ ...base, enemies: 3, foeFire: true, killRewards: false })
  cruise(scene, 2.3, 60)
  const pursuing = scene.radar.foes.filter(f => f.visible && f.ai.target != null).map(f => f.slot)
  assert.ok(pursuing.length)
  cruise(scene, 0.7, 60)
  assert.equal(scene.weather.whiteout, 1)
  assert.equal(scene.radar.lock, -1)
  assert.equal(scene.sight.target, -1)
  const active = scene.radar.foes.filter(f => f.state === 0)
  assert.ok(active.every(f => !f.visible && f.ai.target == null))
  assert.equal(scene.paintRadar(new Uint32Array(DIAMETER ** 2)).count, active.length)
  assert.equal(scene.radar.lock, -1)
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

function cloudTop(hz) {
  const scene = sortie({ altitude: 300, crash: false }, null)
  scene.setKeys(-0.7, 0, false)
  cruise(scene, 1.5, hz)
  scene.setKeys(0, 0, false)
  const air = scene.weather
  for (const [duration, inside] of [[6, false], [0.5, true], [0.5, true], [0.5, false]]) {
    cruise(scene, duration, hz)
    assert.ok(scene.did.z > air.ceiling + 20)
    assert.equal(air.whiteout === 1, inside)
    assert.equal(air.charge > 0.06, inside)
    assert.equal(air.rainHere > 0, inside)
    assert.equal(scene.audio.rain, air.rainHere)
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
daylightAndRain()
sectors()
stormCoverage()
cover()
visibility()
const strikes = []
for (const hz of [30, 60, 120, 144]) {
  cloudTop(hz)
  for (const reward of [null, 'armor', 'shield', 'immune']) strikes.push(lightning(hz, reward))
}
assert.ok(Math.max(...strikes) - Math.min(...strikes) <= 1 / 30 + 1e-8)
console.log('通过七种天气演变、晨雾消散、云底与云顶穿越、AI 搜索、雷声传播和四种帧率的雷击防护验证')
