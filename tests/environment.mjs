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

let original
for (const terrain of terrains) {
  const p = { ...settings, terrain }
  const map = generateMap(p)
  assert.equal(map.matMap.length, N * N)
  assert.ok(map.heightMap.every(height => height <= map.top))
  assert.ok(map.matMap.every(surface => surface < materials.length))
  const types = new Set(map.matMap)
  if (terrain === 'forest') assert.ok(types.has(SURFACE.larch) && types.has(SURFACE.fir))
  if (terrain === 'ocean') assert.ok(types.has(SURFACE.ship) && types.has(SURFACE.reef))
  if (terrain === 'alpine') assert.ok(types.has(SURFACE.snow) && map.heightMap.includes(90))
  if (terrain === 'city' || terrain === 'mixed') assert.ok(types.has(SURFACE.glass) && types.has(SURFACE.cable))
  if (terrain === settings.terrain) original = hash(map.matMap)
  world.install(map, { x: -300, y: 3179 })
  assert.equal(world.groundAt(-300, 3179), map.heightMap[map.spawn.x + N * map.spawn.y])
  assert.equal(world.groundAt(120, -1), world.groundAt(120 + N, N - 1))

  const before = scene.radar.me
  scene.setParams(p, map)
  const current = scene.radar.me
  assert.deepEqual([current.x, current.y, current.type], [before.x, before.y, before.type])
  for (let i = 0; i < 60; i++) scene.step(1 / 60)
  images.add(image())
}
assert.equal(images.size, terrains.length)
assert.equal(hash(generateMap(settings).matMap), original)
const other = generateMap({ ...settings, seed: -4 })
assert.notEqual(hash(other.matMap), original)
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
console.log('通过六种地形、地图种子、飞行中换图、完整昼夜循环和固定时段验证')
