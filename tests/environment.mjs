import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { defaults, sections } from '../src/controls.js'
import { createScene } from '../src/lib/eject/scene.js'
import { createWorld, generateMap, N } from '../src/lib/eject/world.js'
import { SURFACE, materials } from '../src/lib/eject/terrain-materials.js'

const settings = {
  ...defaults, terrain: 'mixed', enemies: 0, bombers: 0, interceptors: 0, foeFire: false,
  stunts: false, dayLength: 1, grain: 0,
}
const hash = bytes => createHash('sha256').update(bytes).digest('hex')
const terrains = sections.flatMap(s => s.controls).find(c => c.prop === 'terrain').options.filter(type => type !== 'shuffle')
const scene = createScene(settings)
const world = createWorld()
const images = new Set()
scene.resize(320, 190)
scene.setKeys(0.1, 0, false)
scene.setKeys(0, 0, false)

function image() {
  const bytes = scene.render()
  assert.equal(bytes.length, 320 * 190 * 4)
  const pixels = new Uint32Array(bytes.buffer)
  assert.ok(pixels.every(pixel => pixel >>> 24 === 255))
  assert.ok(new Set(pixels).size > 90)
  return hash(bytes)
}

const base = generateMap(settings)
const original = hash(base.matMap)
assert.equal(base.matMap.length, N * N)
assert.equal(base.heightMap.length, N * N)
const present = new Uint8Array(materials.length)
for (let i = 0; i < base.heightMap.length; i++) {
  if (base.heightMap[i] > base.top || base.matMap[i] >= present.length) assert.fail('高度或材质越界')
  present[base.matMap[i]] = 1
}
assert.ok(base.heightMap.includes(90))
for (const m of ['larch', 'fir', 'ship', 'reef', 'snow', 'glass', 'cable', 'mesa', 'dune', 'crops', 'glacier']) {
  assert.ok(present[SURFACE[m]], m)
}
const entryPoints = new Set()
for (const terrain of terrains) {
  const p = { ...settings, terrain }
  const map = generateMap(p)
  assert.equal(map.matMap, base.matMap)
  assert.equal(map.heightMap, base.heightMap)
  entryPoints.add(map.spawn)
  world.install(map, { x: -300, y: 3179 })
  assert.equal(world.region(-300, 3179), terrain)
  assert.equal(world.groundAt(-300, 3179), map.heightMap[map.spawn.x + N * map.spawn.y])
  assert.equal(world.groundAt(120, -1), world.groundAt(120 + N, N - 1))
  const before = scene.radar.me
  scene.setParams(p, map)
  const current = scene.radar.me
  assert.deepEqual([current.x, current.y, current.type], [before.x, before.y, before.type])
  assert.equal(scene.region, terrain)
  for (let i = 0; i < 60; i++) scene.step(1 / 60)
  images.add(image())
}
assert.equal(entryPoints.size, terrains.length)
assert.equal(images.size, terrains.length)
const other = generateMap({ ...settings, seed: -4 })
assert.notEqual(hash(other.matMap), original)
const repeat = generateMap(settings)
assert.equal(hash(repeat.matMap), original)
assert.deepEqual(repeat.starts, base.starts)
assert.equal(hash(repeat.heightMap), hash(base.heightMap))
assert.deepEqual(repeat.overview, base.overview)
assert.notEqual(hash(other.overview), hash(base.overview))
for (const terrain of terrains) {
  const options = { ...settings, altitude: 2, terrain }
  const game = createScene(options, undefined, undefined, generateMap(options))
  const loc = game.coordinates
  const ground = base.heightMap[loc.y * N + loc.x]
  assert.ok(game.radar.me.z >= ground + options.clearance)
}
scene.setParams({ ...settings, seed: -4 }, other)
const initialHour = scene.hour
const hours = []
for (let i = 0; i < 60 * 60; i++) {
  scene.step(1 / 60)
  if (i % 150 === 0) {
    hours.push(Math.floor(scene.hour))
    image()
  }
}
assert.equal(new Set(hours).size, 24)
assert.ok(Math.abs(initialHour - scene.hour) < 1e-6)
const fixed = new Set()
for (const timeOfDay of ['dawn', 'day', 'sunset', 'night']) {
  scene.setParams({ ...settings, seed: -4, timeOfDay })
  const hour = scene.hour
  for (let i = 0; i < 70; i++) scene.step(1 / 60)
  assert.equal(scene.hour, hour)
  fixed.add(image())
}
assert.equal(fixed.size, 4)
assert.equal(scene.rescuing, false)
function journey(terrain, initialWeather, startHour) {
  const options = { ...settings, initialWeather, startHour, terrain, intro: false, weather: 'auto',
    weatherInterval: 15, timeOfDay: 'auto', altitude: 132, followPointer: false, playerType: 'fighter' }
  const game = createScene(options, undefined, undefined, generateMap(options))
  game.resize(320, 180)
  game.setKeys(0.01, 0, false)
  game.setKeys(0, 0, false)
  assert.equal(game.weather.name, initialWeather)
  assert.equal(game.hour, startHour)
  assert.equal(game.region, terrain)
  const path = new Set([terrain])
  const skies = new Set([initialWeather])
  let prev = game.radar.me
  let seam = false
  for (let i = 0; i < 60 * 140; i++) {
    game.step(1 / 60)
    game.takeSounds()
    if (i % 12) continue
    const now = game.radar.me
    if (Math.floor(now.x / N) !== Math.floor(prev.x / N) || Math.floor(now.y / N) !== Math.floor(prev.y / N)) seam = true
    assert.ok(Math.hypot(now.x - prev.x, now.y - prev.y) < 30)
    assert.equal(game.rescuing, false)
    assert.equal(game.coordinates.x, Math.floor(now.x) & (N - 1))
    assert.equal(game.coordinates.y, Math.floor(now.y) & (N - 1))
    if (!path.has(game.region)) game.render()
    path.add(game.region)
    skies.add(game.weather.name)
    prev = now
  }
  assert.ok(seam)
  assert.ok(path.size >= 4 && skies.size >= 4)
  assert.ok(Math.abs((startHour + 8) % 24 - game.hour) < 0.001)
}
journey('ocean', 'thunder', 18)
journey('fjord', 'rain', 23)
journey('canyon', 'clear', 5)
console.log('通过十种起飞地形、跨区长途飞行、世界边界、种子复现、动态初始天气与昼夜流转验证')
