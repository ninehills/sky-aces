import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { defaults, sections } from '../src/controls.js'
import { createScene } from '../src/lib/eject/scene.js'
import { createTutorial } from '../src/lib/eject/tutorial.js'

const { assets } = JSON.parse(readFileSync(new URL('../project.json', import.meta.url)))
for (const { logicalPath, byteSize, sha256 } of assets) {
  const bytes = readFileSync(new URL('../' + logicalPath, import.meta.url))
  assert.equal(bytes.length, byteSize)
  assert.equal(createHash('sha256').update(bytes).digest('hex'), sha256, logicalPath)
}
assert.equal(assets.length, 32)
assert.equal(sections.flatMap(s => s.controls).length, Object.keys(defaults).length)

const scene = createScene(defaults)
scene.resize(270, 190)
const tick = frames => {
  for (let i = 0; i < frames; i++) scene.step(1 / 60)
}
const render = () => {
  const frame = scene.render()
  assert.equal(frame.length, scene.width * scene.height * 4)
  assert.ok(new Set(new Uint32Array(frame.buffer)).size > 100)
  return createHash('sha256').update(frame).digest('hex')
}

const views = new Set()
for (const view of ['chase', 'cockpit', 'top']) {
  tick(100)
  assert.equal(scene.view, view)
  views.add(render())
  scene.toggleView()
}
assert.equal(views.size, 3)
scene.setKeys(0.25, -0.1, true)
tick(40)
assert.ok(scene.did.boost > 0.9)
scene.setKeys(0, 0, false)
scene.press()
scene.release()
tick(60)
assert.equal(scene.did.rolls, 1)
scene.setParams({ ...defaults, ammo: 10, missiles: 1, reload: 1.5, foeFire: false })
scene.setFire(true)
scene.missile()
tick(45)
scene.setFire(false)
assert.equal(scene.did.rounds, 10)
assert.equal(scene.did.launched, 1)
assert.ok(scene.ammo.missileLoad > 0 && scene.ammo.gunLoad > 0)
tick(100)
assert.equal(scene.ammo.rounds, 10)
assert.equal(scene.ammo.missiles, 1)
assert.ok(scene.takeSounds().includes('reload'))

let card
const tutor = createTutorial(scene, { change: step => { card = step }, chime() {} })
tutor.setFlyer('pointer')
tutor.start({ armed: true, crash: true })
assert.equal(card.count, 14)
for (let i = 0; i < card.count; i++) {
  assert.equal(card.index, i)
  tick(10)
  tutor.tick(1 / 60)
  render()
  if (card.id === 'cannon') assert.equal(scene.radar.foes.length, 1)
  tutor.skip()
}
assert.equal(card.phase, 'end')
tutor.stop()
assert.equal(card, null)
assert.equal(scene.radar.foes.length, 3)
scene.setParams({ ...defaults, weapons: false, enemies: 0, wingmen: 2, timeOfDay: 'night', seed: 18 })
scene.resize(168, 320)
tick(60)
scene.setFire(true)
scene.missile()
tick(30)
assert.equal(scene.ammo.rounds, defaults.ammo)
assert.equal(scene.ammo.missiles, defaults.missiles)
render()
console.log('通过素材校验、三视角渲染、飞行、弹药装填、14 步教程切换和竖屏场景验证')
