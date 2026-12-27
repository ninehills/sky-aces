import assert from 'node:assert/strict'
import { defaults } from '../src/controls.js'
import { createCampaign, createScene } from '../src/lib/eject/scene.js'
import { deploy } from '../src/lib/eject/ingress.js'
import { balanced } from '../src/lib/perks.js'
import { selectPromotion } from '../src/lib/promotion.js'
import { createLeaderboard } from '../src/lib/leaderboard.js'
import { generateMap } from '../src/lib/eject/world.js'

const calm = {
  ...defaults, terrain: 'ocean', weather: 'clear', timeOfDay: 'day', clouds: 0,
  followPointer: false, stunts: false, foeFire: false, autoRepair: false,
  enemies: 0, interceptors: 0, bombers: 0, playerType: 'random', enemyDifficulty: 'hard',
}
const map = generateMap(calm)
function fly(scene, until, seconds) {
  for (let i = 0; i < seconds * 60 && !until(); i++) {
    scene.step(1 / 60)
    scene.takeSounds()
  }
  assert.ok(until(), '未在预期时间完成飞行阶段')
}

function completeRound(extra) {
  const campaign = createCampaign()
  let replacements = 0
  const scene = createScene({ ...calm, campaign }, undefined, planes => planes[++replacements % 3], map)
  scene.resize(320, 180)
  assert.equal(scene.score.lives, 5)
  scene.drill('calm')
  scene.setKeys(0, 1, false)
  fly(scene, () => scene.rescuing, 20)
  fly(scene, () => !scene.rescuing, 20)
  assert.equal(scene.match.difficulty, null)
  assert.equal(scene.score.lives, 5)
  scene.drill('')
  scene.setKeys(0, 0, false)
  scene.step(1 / 60)
  if (extra) {
    for (let rank = 1; rank <= 10; rank++) {
      for (let k = 0; k < 160 && !scene.promotion; k++) campaign.career.kill('fighter')
      const offered = [3, 6, 9].includes(rank)
      assert.equal(scene.promote('life'), offered)
      if (!offered) assert.equal(scene.promote(selectPromotion(scene.career, balanced)), true)
      assert.equal(scene.promote('life'), false)
      assert.equal(scene.score.lives, 5 + Math.floor(rank / 3))
      assert.equal(scene.hull, scene.hullMax)
    }
    assert.equal(scene.career.levels.life, 3)
    assert.equal(scene.match.extraLives, 3)
  }
  const limit = extra ? 8 : 5
  scene.setParams({ ...calm, enemyDifficulty: 'medium' })
  scene.step(1 / 60)
  scene.setParams(calm)
  const rank = scene.career.rank
  for (let i = 0; i < limit; i++) {
    for (const source of ['cannon', 'missile', 'ally', 'bonus']) campaign.score.credit(source)
    scene.step(1 / 60)
    assert.equal(scene.score.total, 4)
    assert.equal(scene.match.points, 310 * (i + 1))
    assert.equal(scene.match.best, 4)
    const remaining = limit - i - 1
    scene.setKeys(0, 1, false)
    fly(scene, () => scene.rescuing, 30)
    scene.setKeys(0, 0, false)
    assert.equal(scene.score.lives, remaining)
    assert.equal(scene.score.total, 0)
    assert.equal(scene.score.chain, 0)
    assert.equal(scene.score.banner.points, 310)
    assert.equal(scene.score.banner.lives, remaining)
    assert.equal(scene.match.total, (i + 1) * 4)
    assert.equal(scene.match.points, (i + 1) * 310)
    assert.equal(scene.career.rank, rank)
    if (remaining) {
      fly(scene, () => !scene.rescuing, 20)
      assert.equal(scene.hull, scene.hullMax)
      assert.equal(scene.ended, false)
    }
  }
  assert.equal(replacements, limit - 1)
  assert.equal(scene.hull, 0)
  fly(scene, () => scene.ended, 3)
  const result = scene.match
  assert.equal(result.difficulty, 'medium')
  assert.equal(result.chainPoints, limit * 10)
  scene.drill('calm')
  scene.roll()
  for (let frame = 0; frame < 720; frame++) scene.step(1 / 60)
  assert.ok(scene.ended)
  assert.deepEqual(scene.match, result)
  assert.equal(scene.render().length, 320 * 180 * 4)
  return result
}

function squadron() {
  const campaign = createCampaign()
  const settings = { ...calm, enemies: 1, interceptors: 1, bombers: 1, campaign }
  let roster
  const scene = createScene(settings, undefined, undefined, map, (...args) => {
    roster = args[3]
    deploy(...args)
  })
  scene.resize(320, 180)
  const credit = player => campaign.command.victory(roster, roster.at(-1).serial, player, scene.combatSeconds)
  for (let i = 0; i < 13; i++) credit(true)
  assert.equal(scene.command.generals, 1)
  assert.equal(scene.command.xp, 3)
  assert.deepEqual(scene.radar.foes.map(f => [f.rank, f.leader]), [[10, false], [1, true], [0, false]])
  for (let i = 0; i < 18; i++) credit(false)
  assert.deepEqual(scene.radar.foes.map(f => [f.rank, f.leader]), [[10, false], [10, false], [0, true]])
  for (let i = 0; i < 20; i++) credit(true)
  assert.equal(scene.command.totalXP, 225)
  assert.equal(scene.command.generals, 3)
  const first = scene.radar.foes
  assert.ok(first.every(f => f.rank === 10 && Object.keys(f.perks).length))
  scene.drill('target')
  assert.equal(scene.radar.foes[0].rank, 0)
  scene.drill('')
  assert.deepEqual(scene.radar.foes.map(f => f.perks), first.map(f => f.perks))
  assert.ok(scene.radar.foes.every((f, i) => f.serial !== first[i].serial))
  for (let rank = 1; rank <= 9; rank++) {
    for (let i = 0; i < 160 && !scene.promotion; i++) campaign.career.kill('fighter')
    assert.ok(scene.promote(selectPromotion(scene.career, balanced)))
    assert.equal(scene.command.rank, 0)
    assert.equal(scene.command.generals, rank + 2)
    for (let i = 0; i < 13; i++) credit(true)
    assert.equal(scene.command.generals, rank + 3)
    assert.equal(scene.command.totalXP, (rank + 3) * 75)
  }
  const expanded = { ...settings, enemies: 2 }
  scene.setParams(expanded)
  for (let i = 0; i < 13; i++) credit(true)
  assert.equal(scene.command.totalXP, 13 * 75)
  scene.setParams(calm)
  scene.setParams(expanded)
  assert.equal(scene.command.generals, 13)
  assert.ok(scene.radar.foes.every(f => f.rank === 10))
  console.log('通过敌方逐架晋升、溢出经验、训练切换、替补继承、扩编至 13 架上将验证')
}

function standings(result, other) {
  const data = new Map()
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
    getItem(key) { return data.get(key) ?? null },
    setItem(key, value) { data.set(key, value) },
  } })
  const board = createLeaderboard()
  assert.equal(board.enter(result, '   '), null)
  assert.equal(board.enter(result, '  王牌一号  ').place, 1)
  for (let i = 1; i < 10; i++) assert.equal(board.enter(result, '机组 ' + i).place, i + 1)
  assert.equal(board.enter(result, '同分').place, 0)
  assert.equal(board.enter(other, '更高分').place, 1)
  const restored = createLeaderboard()
  const list = restored.load('medium')
  assert.equal(list.length, 10)
  assert.equal(list[0].name, '更高分')
  assert.equal(list[1].name, '王牌一号')
  assert.equal(list[9].name, '机组 8')
  for (const difficulty of ['easy', 'hard']) {
    assert.equal(restored.load(difficulty).length, 0)
    assert.equal(restored.enter({ ...result, difficulty }, '长空').place, 1)
  }
  assert.deepEqual(restored.load('medium'), list)
  data.set('sky-aces.top10.v1.easy', '{')
  assert.deepEqual(restored.load('easy'), [])
  localStorage.setItem = () => { throw Error('不可写') }
  assert.equal(restored.enter({ ...result, difficulty: 'easy' }, '临时').saved, false)
  assert.equal(restored.load('easy')[0].name, '临时')
  console.log('通过三档独立计榜、前十名、同分顺序、重新读取与存储受限验证')
}

const first = completeRound(false)
const extended = completeRound(true)
console.log('通过五条命、三次加命、最后一次弹射、跨机型积分与难度、结束后冻结验证')
squadron()
standings(first, extended)
