import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { defaults, fixed, sections } from '../src/controls.js'
import { createScene } from '../src/lib/eject/scene.js'
import { createTutorial } from '../src/lib/eject/tutorial.js'
import { generateMap } from '../src/lib/eject/world.js'

const { assets } = JSON.parse(readFileSync(new URL('../project.json', import.meta.url)))
for (const { logicalPath, byteSize, sha256 } of assets) {
  const bytes = readFileSync(new URL('../' + logicalPath, import.meta.url))
  assert.equal(bytes.length, byteSize)
  assert.equal(createHash('sha256').update(bytes).digest('hex'), sha256, logicalPath)
}
assert.equal(assets.length, 32)
const editable = sections.flatMap(s => s.controls.map(c => c.prop))
assert.deepEqual([...editable, ...Object.keys(fixed)].sort(), Object.keys(defaults).sort())
assert.ok(editable.includes('intro') && !defaults.intro)
assert.ok(Object.keys(fixed).every(prop => !editable.includes(prop)))

const controls = { ...defaults, playerType: 'fighter', terrain: 'ocean', weather: 'clear', clouds: 0, foeFire: false, stunts: false }
const ocean = generateMap(controls)
for (const view of ['chase', 'cockpit']) {
  for (const invertY of [true, false]) {
    const flight = createScene({ ...controls, view, invertY }, undefined, undefined, ocean)
    flight.resize(320, 180)
    flight.render()
    const start = flight.did.z
    flight.pointerMove(160, 12, 'mouse')
    for (let i = 0; i < 120; i++) flight.step(1 / 120)
    const high = flight.did.z
    assert.ok(high > start + 10, view + ' 鼠标向上爬升')
    flight.pointerMove(160, 172, 'mouse')
    for (let i = 0; i < 300; i++) flight.step(1 / 120)
    assert.ok(flight.did.z < high - 10, view + ' 鼠标向下俯冲')
  }
}

const scene = createScene({ ...defaults, foeFire: false })
scene.resize(270, 190)
const tick = (frames) => {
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
scene.roll()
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
const tutor = createTutorial(scene, {
  change: (step) => {
    card = step
  },
  chime() {},
})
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

function completeTraining() {
  const flight = createScene(defaults)
  flight.resize(270, 190)
  const finished = new Set()
  let lesson,
    loopStarted = false
  const course = createTutorial(flight, {
    change(next) {
      lesson = next
      if (next?.phase === 'done') finished.add(next.id)
    },
    chime() {},
  })
  course.setFlyer('pointer')
  course.start({ armed: true, crash: true })
  const count = lesson.count
  for (let frame = 0; frame < 60 * 120 && course.on; frame++) {
    const id = lesson.phase === 'do' ? lesson.id : ''
    const { height, threat, counterOpen, out } = flight.did
    let turn = 0,
      climb = 0
    if (id === 'turn') turn = 1
    if (id === 'climb') climb = -1
    if (id === 'dive' || (id === 'eject' && !out)) climb = 1
    if (id === 'view') flight.toggleView()
    if (id === 'roll') flight.roll()
    if (id === 'backflip') flight.loop(1)
    if (id === 'frontflip' && !loopStarted) {
      if (height < 220) climb = -1
      else {
        flight.loop(-1)
        loopStarted = true
      }
    }
    if (id === 'lock' || id === 'missile') {
      const {
        me,
        foes: [foe],
        locked,
      } = flight.radar
      const a = Math.atan2(foe.x - me.x, -(foe.y - me.y)) - me.yaw
      turn = Math.atan2(Math.sin(a), Math.cos(a)) * 2.2
      if (id === 'missile' && locked && !flight.did.launched) flight.missile()
    }
    if ((id === 'dodge' || id === 'counter') && threat < 0.34) flight.roll()
    if (id === 'counter' && counterOpen) flight.missile()
    flight.setKeys(turn, climb, id === 'thrust')
    flight.setFire(id === 'cannon')
    flight.step(1 / 60)
    course.tick(1 / 60)
    if (frame % 60 === 0) flight.render()
  }
  assert.equal(lesson, null)
  assert.equal(finished.size, count)
  assert.equal(flight.did.rounds, 24)
  assert.equal(flight.did.launched, 4)
  assert.equal(flight.did.downed, 2)
  assert.ok(flight.did.missileKills >= 1)
  assert.equal(flight.did.evades, 1)
  assert.equal(flight.did.counters, 1)
  assert.equal(flight.did.out, false)
  assert.deepEqual(
    flight.radar.foes.map((f) => f.type),
    ['fighter', 'interceptor', 'bomber'],
  )
}
completeTraining()
console.log('通过完整飞行教程，依次完成 14 项训练及三机型编队恢复')
