import assert from 'node:assert/strict'
import { defaults } from '../src/controls.js'
import { strikePilot } from '../src/lab/assault.js'
import { MAX_RANK } from '../src/lib/career.js'
import { bossPractice, finalApproach } from '../src/lib/carrier/practice.js'
import { createScene } from '../src/lib/eject/scene.js'
import { mulberry32 } from '../src/lib/eject/noise.js'
import { DIAMETER } from '../src/lib/eject/radar.js'
import { generateMap } from '../src/lib/eject/world.js'

const hz = 60
const width = 320, height = 180
const route = [0, 4, 1, 3, 2]
const settings = { ...defaults, terrain: 'ocean', weather: 'clear', clouds: 0, timeOfDay: 'day', followPointer: false }
const map = generateMap(settings)
const scope = new Uint32Array(DIAMETER ** 2)
const rounds = Number(process.argv[2] ?? 1)
assert.ok(Number.isInteger(rounds) && rounds >= 1)

function sortie(campaign, seed, options) {
  const random = mulberry32(seed)
  const choose = list => list[Math.floor(random() * list.length)]
  const scene = createScene({ ...settings, ...options, campaign }, choose, undefined, map)
  scene.resize(width, height)
  return scene
}

function advance(scene, seconds, ready, pilot) {
  for (let n = 0; n < seconds * hz && !ready(); n++) {
    pilot(n)
    scene.step(1 / hz)
    scene.takeSounds()
  }
  assert.ok(ready(), '未在时限内到达指定阶段 ' + JSON.stringify(scene.boss))
}

function checkBattle(scene, battle, stopped) {
  const { stage, nodes, active, deployed, drones, exposed, remaining, body } = battle
  assert.ok(active >= 0 && active <= 10 && active <= deployed && deployed <= 80)
  assert.equal(active, drones.filter(drone => !drone.state).length)
  if (stage === 'withdraw' || stage === 'arrival') return
  assert.equal(nodes.length, 5)
  assert.equal(remaining, nodes.filter(n => n.hp > 0).length)
  assert.equal(exposed, route[5 - remaining] ?? -1)
  assert.equal(nodes.filter(n => n.state === 0).length, Number(remaining > 0))
  if (remaining) {
    assert.equal(body.hp, body.hpMax)
    assert.notEqual(body.state, 0)
    assert.equal(nodes[exposed].state, 0)
  }
  for (const n of nodes) {
    assert.equal(n.guns.length, 4)
    if (n.hp) {
      assert.ok(!stopped.has(n.slot))
      if (n.slot !== exposed) assert.equal(n.hp, n.hpMax)
      continue
    }
    assert.equal(n.state, 2)
    assert.equal(n.launcher.lock, 0)
    assert.ok(n.guns.every(g => !g.remaining && !g.flash))
    const fired = n.fired + n.launched
    if (!stopped.has(n.slot)) stopped.set(n.slot, fired)
    assert.equal(fired, stopped.get(n.slot))
  }
  assert.equal(scene.match.objectivePoints, 500 * (5 - remaining) + (body.hp ? 0 : 5000))
}

function fly(type, level, seed) {
  const campaign = finalApproach()
  const scene = sortie(campaign, seed, { playerType: type, enemyDifficulty: level })
  assert.equal(scene.promotion, 10)
  assert.ok(scene.promote('recovery'))
  const battle = campaign.encounter
  assert.equal(battle.stage, 'withdraw')
  assert.ok(battle.units.length && battle.units.every(f => f.state === 3 && !f.atk))
  const pilot = strikePilot(seed)
  const disabled = new Map(), seen = new Set(), events = new Set()
  let last = -1, breach = 0, tick = 0, peak = 0
  for (let frame = 0; frame < 240 * hz && !scene.ended; frame++) {
    if (!scene.movie) pilot(scene, tick++, hz)
    scene.step(1 / hz)
    for (const s of scene.takeSounds()) events.add(s.name ?? s)
    checkBattle(scene, battle, disabled)
    peak = Math.max(peak, battle.active)
    const { stage, remaining } = battle
    if (stage !== 'shield' && stage !== 'exposed') continue
    if (last === remaining) continue
    last = remaining
    seen.add(remaining)
    if (!remaining) breach = tick / hz
    const hud = scene.objective
    assert.equal(hud.guns, remaining * 4)
    assert.equal(hud.launchers, remaining)
    assert.equal(hud.deployed + hud.stock, 80)
    const radar = scene.paintRadar(scope)
    assert.equal(radar.sector, battle.exposed)
    assert.equal(radar.drones, battle.active)
    assert.equal(radar.count, (remaining || 1) + battle.active)
    if (rounds === 1) assert.equal(scene.render().length, width * height * 4)
  }
  assert.ok(scene.ended)
  const result = scene.match
  assert.equal(result.difficulty, level)
  assert.equal(result.rank, MAX_RANK)
  for (const cue of ['carrier', 'enginePass', 'chargeField', 'shieldReady']) assert.ok(events.has(cue), cue)
  if (result.victory) {
    assert.deepEqual([...seen], [5, 4, 3, 2, 1, 0])
    assert.equal(result.objectivePoints, 7500)
    assert.equal(battle.stage, 'victory')
    assert.ok(battle.impact)
    assert.ok(!battle.active)
    for (const cue of ['sector', 'breach', 'collapse', 'victory']) assert.ok(events.has(cue), cue)
  } else assert.equal(result.lives, 0)
  assert.ok(result.points >= result.objectivePoints)
  assert.ok(scene.did.enemyRounds > 0 && scene.did.enemyMissiles > 0)
  assert.ok(result.shots > 0)
  assert.equal(scene.did.enemyMissiles, battle.droneShots + battle.nodes.reduce((s, n) => s + n.launched, 0))
  assert.ok(battle.droneShots <= battle.deployed)
  if (type === 'bomber') assert.equal(scene.did.launched, 0)
  else assert.ok(scene.did.launched > 0)
  scene.step(0.05)
  assert.deepEqual(scene.match, result)
  return {
    type, level, seed, win: result.victory, secs: +(tick / hz).toFixed(2), lives: result.lives,
    breach: Math.round(breach), nodes: battle.remaining, hp: battle.body.hp, kills: result.total, score: result.points,
    droneMissiles: battle.droneShots, refused: scene.did.rollDenied, rolls: scene.did.rolls,
    enemyMissiles: scene.did.enemyMissiles, enemyRounds: scene.did.enemyRounds, shots: result.shots,
    launched: scene.did.launched, high: peak, deployed: battle.deployed, auto: scene.did.autoRolls,
  }
}

function practice() {
  const campaign = bossPractice('carrier')
  const scene = sortie(campaign, 6944, { playerType: 'fighter', foeFire: false, killRewards: false, stunts: false })
  assert.equal(scene.career.rank, MAX_RANK)
  assert.equal(scene.promotion, 0)
  assert.equal(scene.score.lives, 5)
  assert.equal(Object.values(scene.career.levels).reduce((a, b) => a + b), 10)
  const battle = campaign.encounter
  assert.equal(battle.units.length, 0)
  advance(scene, 12, () => battle.stage === 'shield', () => {})
  assert.equal(scene.movie, 'arrival')
  const beforeFilm = [scene.match, scene.combatSeconds, scene.rewards, scene.boss]
  for (let i = 0; i < 3 * hz; i++) scene.step(1 / hz)
  assert.deepEqual([scene.match, scene.combatSeconds, scene.rewards, scene.boss], beforeFilm)
  scene.skipFilm()
  assert.equal(scene.movie, '')
  assert.equal(scene.boss.selected, 0)
  scene.selectNode()
  assert.equal(scene.boss.selected, -1)
  scene.selectNode()
  advance(scene, 4, () => scene.radar.locked, () => {})
  assert.equal(scene.tracked.type, 'node')
  assert.equal(scene.radar.lock, 0)
  scene.missile()
  advance(scene, 5, () => battle.nodes[0].hp < battle.nodes[0].hpMax, () => {})
  assert.equal(battle.nodes[0].hp, battle.nodes[0].hpMax - 10)
  const pilot = strikePilot(6944)
  advance(scene, 52, () => battle.remaining < 5, tick => pilot(scene, tick, hz))
  const remaining = battle.remaining
  const before = battle.deployed
  scene.setFire(false)
  scene.setKeys(0, 1, false)
  advance(scene, 30, () => scene.rescuing, () => {})
  scene.setKeys(0, 0, false)
  advance(scene, 16, () => !scene.rescuing, () => {})
  assert.equal(scene.score.lives, 4)
  assert.equal(scene.boss.remaining, remaining)
  assert.equal(scene.boss.selected, route[5 - remaining])
  assert.ok(battle.deployed >= before)
  assert.ok(scene.match.objectivePoints >= 500)
  scene.drill('calm')
  assert.equal(scene.boss, null)
  scene.drill('')
  assert.equal(scene.boss.remaining, remaining)
  assert.equal(scene.score.lives, 4)
  assert.equal(scene.career.rank, 10)
  console.log('通过上将试飞、切换优先目标、导弹攻击、弹射及训练后恢复最终战验证')
}

function exhaust() {
  const campaign = bossPractice('carrier')
  const scene = sortie(campaign, 2058, {
    playerType: 'fighter', enemyDifficulty: 'hard', stunts: false, foeFire: false, killRewards: false, ammo: 0,
  })
  const battle = campaign.encounter
  scene.setKeys(0, 0.0001, false)
  advance(scene, 42, () => battle.active === 10, () => {})
  const serials = new Set()
  const run = () => {
    const { me } = scene.radar
    for (const drone of battle.drones) if (!drone.state) serials.add(drone.serial)
    const target = battle.drones.find(d => !d.state)
    if (target) {
      target.j.x = me.x + Math.sin(me.yaw) * 80
      target.j.y = me.y - Math.cos(me.yaw) * 80
      target.j.z = me.z
      target.j.yaw = me.yaw
    }
    scene.setFire(!!target)
    assert.ok(battle.active <= 10 && battle.deployed <= 80)
  }
  advance(scene, 240, () => battle.deployed === 80 && !battle.active, run)
  assert.equal(serials.size, 80)
  assert.equal(scene.boss.stock, 0)
  for (let i = 0; i < hz * 20; i++) scene.step(1 / hz)
  assert.equal(battle.active, 0)
  assert.equal(battle.deployed, 80)
  assert.equal(scene.boss.stock, 0)
  assert.ok(scene.match.cannon >= 60)
  console.log('通过无人机同时在空 10 架、累计 80 架、库存耗尽后停止出动验证')
}

const results = []
for (let n = 0; n < rounds; n++) {
  for (const type of ['fighter', 'interceptor', 'bomber']) for (const level of ['easy', 'medium', 'hard']) {
    const row = fly(type, level, 65537 + n * 73)
    results.push(row)
    if (rounds > 1) console.log(JSON.stringify(row))
  }
}
assert.ok(results.some(row => row.droneMissiles > 0))
assert.ok(results.some(row => row.win && row.type === 'bomber'))
assert.ok(results.some(row => row.win && row.type === 'fighter'))
assert.ok(results.some(row => row.win && row.type === 'interceptor'))
if (rounds === 1) {
  console.log('通过三种机型、三档难度、顺序破盾、防区停火、击沉结算及雷达显示验证')
  practice()
  exhaust()
}
