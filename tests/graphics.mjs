import { weatherNames } from '../src/lib/weather/climate.js'
import { defaults } from '../src/controls.js'
import { bossPractice } from '../src/lib/carrier/practice.js'
import { createScene } from '../src/lib/eject/scene.js'
import { generateMap } from '../src/lib/eject/world.js'
import { prepareGraphics } from '../src/lib/gpu/device.js'
import { createRenderer } from '../src/lib/gpu/renderer.js'
import { simulate } from '../src/lib/frame-clock.js'
import { dogfight } from './encounter.mjs'

const canvas = document.querySelector('canvas')
const report = document.querySelector('#report')
const tile = document.createElement('canvas')
tile.width = 640
tile.height = 360
const probe = tile.getContext('2d', { willReadFrequently: true })
probe.imageSmoothingEnabled = false

function check(ok, message) {
  if (!ok) throw new Error(message)
}

function compare(scene, renderer) {
  const { width, height } = scene
  scene.render(renderer)
  probe.drawImage(canvas, 0, 0, width, height)
  const pixels = probe.getImageData(0, 0, width, height).data
  const soft = scene.render()
  let sum = 0, large = 0
  for (let i = 0; i < soft.length; i += 4) {
    const diff = (Math.abs(soft[i] - pixels[i]) + Math.abs(soft[i + 1] - pixels[i + 1]) + Math.abs(soft[i + 2] - pixels[i + 2])) / 3
    sum += diff
    if (diff > 32) large++
  }
  const error = sum / (width * height)
  check(error < 4 && large < width * height * 0.02, '两种渲染结果差异过大 ' + error.toFixed(2))
  return +error.toFixed(2)
}

async function run(driver, renderer, scene, count) {
  const queue = driver.device.queue
  const times = []
  let simulation = 0, submission = 0, waiting = 0
  const frame = () => {
    simulate(scene, 1 / 120)
    scene.takeSounds()
    scene.render(renderer)
  }
  for (let i = 0; i < 48; i++) {
    frame()
    await queue.onSubmittedWorkDone()
  }
  const started = performance.now()
  for (let i = 0; i < count; i++) {
    if (i === 60) scene.roll()
    const t = performance.now()
    simulate(scene, 1 / 120)
    scene.takeSounds()
    const simulated = performance.now()
    scene.render(renderer)
    const sent = performance.now()
    await queue.onSubmittedWorkDone()
    const complete = performance.now()
    simulation += simulated - t
    submission += sent - simulated
    waiting += complete - sent
    times.push(complete - t)
  }
  const elapsed = performance.now() - started
  check(driver.healthy, '图形设备发生错误')
  times.sort((a, b) => a - b)
  const ms = p => +times[Math.ceil(times.length * p) - 1].toFixed(2)
  return {
    frames: count, fps: +(count * 1000 / elapsed).toFixed(2),
    simulation: +(simulation / count).toFixed(4), submission: +(submission / count).toFixed(4),
    waiting: +(waiting / count).toFixed(4), overBudget: times.filter(t => t > 1000 / 120).length,
    p50: ms(0.5), p95: ms(0.95), p99: ms(0.99), max: ms(1),
    long: times.filter(t => t > 1000 / 60).length,
  }
}

function compareWeather(renderer) {
  const base = { ...defaults, seed: 2, terrain: 'ocean', weather: 'thunder', playerType: 'fighter', enemies: 0, interceptors: 0, bombers: 0,
    timeOfDay: 'day', intro: false, stunts: false, followPointer: false, grain: 0 }
  const map = generateMap(base)
  const results = []
  for (const view of ['chase', 'cockpit', 'top']) {
    const scene = createScene({ ...base, view }, undefined, undefined, map)
    scene.resize(tile.width, tile.height)
    scene.setKeys(0.1, 0, false)
    scene.setKeys(0, 0, false)
    for (let i = 1; i <= 860; i++) {
      scene.step(1 / 60)
      scene.takeSounds()
      if (i === 738) check(scene.weather.bolt?.local && scene.hull === scene.hullMax - 3, '航线未遭到雷击')
      if (i === 720) check(scene.weather.whiteout === 1, '航线未进入浓云')
      if (i === 60 || i === 109 || i === 697 || i === 720 || i === 738 || i === 860) {
        try {
          results.push(compare(scene, renderer))
        } catch (error) {
          throw new Error(view + ' 雷暴第 ' + i + ' 帧 ' + error.message)
        }
      }
    }
  }
  const high = createScene({ ...base, altitude: 300, crash: false, view: 'chase' }, undefined, undefined, map)
  high.resize(tile.width, tile.height)
  high.setKeys(-0.7, 0, false)
  const samples = new Set([195, 320, 450, 480, 540])
  for (let i = 1; i <= 540; i++) {
    high.step(1 / 60)
    high.takeSounds()
    if (i === 90) high.setKeys(0, 0, false)
    if (!samples.has(i)) continue
    check(high.did.z > high.weather.ceiling, '航线低于层云高度')
    check((high.weather.charge > 0.06) === (i === 480), '积雨云顶部的雷击风险范围错误')
    results.push(compare(high, renderer))
  }
  return results
}

function compareSkies(renderer, base, map) {
  const settings = {
    ...base, intro: false, enemies: 0, interceptors: 0, bombers: 0, playerType: 'fighter',
    followPointer: false, stunts: false, crash: false, view: 'chase', grain: 0,
  }
  const frames = []
  for (const [weather, name] of Object.entries(weatherNames)) {
    const scene = createScene({ ...settings, weather, timeOfDay: 'day' }, undefined, undefined, map)
    scene.resize(tile.width, tile.height)
    scene.setKeys(0, -0.75, false)
    for (let i = 0; i < 570; i++) {
      simulate(scene, 1 / 60)
      scene.takeSounds()
      if (i === 280) scene.setKeys(0, 0, false)
      if (i === 493) check(scene.did.z > scene.weather.ceiling, name + ' 未爬升至云层上方')
      if (i !== 4 && i !== 142 && i !== 493) continue
      try {
        frames.push(compare(scene, renderer))
      } catch (error) {
        throw new Error(name + ' 高度 ' + Math.round(scene.did.z) + ' ' + error.message)
      }
    }
  }
  return frames
}

function compareRescue(renderer, base, map) {
  const scene = createScene({ ...base, playerType: 'fighter', view: 'top', weather: 'clear', timeOfDay: 'day',
    intro: false, enemies: 0, interceptors: 0, bombers: 0, stunts: false, grain: 0, crash: true }, undefined, undefined, map)
  scene.resize(tile.width, tile.height)
  scene.setKeys(0, 1, false)
  for (let i = 0; i < 1800 && !scene.rescuing; i++) simulate(scene, 1 / 120)
  check(scene.rescuing, '战斗机未弹射')
  scene.setKeys(0, 0, false)
  const frames = []
  for (let i = 0; i < 2400 && scene.rescuing; i++) {
    simulate(scene, 1 / 120)
    if (i % (scene.did.out ? 24 : 6) !== 0) continue
    try {
      frames.push(compare(scene, renderer))
    } catch (error) {
      throw new Error('弹射后第 ' + i + ' 帧 ' + error.message)
    }
  }
  check(!scene.rescuing, '飞行员未回舱')
  frames.push(compare(scene, renderer))
  return frames
}

function compareCabin(renderer, base, map) {
  const scene = createScene({ ...base, playerType: 'bomber', weather: 'rain', timeOfDay: 'sunset',
    view: 'chase', intro: false, enemies: 0, interceptors: 0, bombers: 0, stunts: false, grain: 0 }, undefined, undefined, map)
  scene.resize(tile.width, tile.height)
  scene.setKeys(0.21, -0.19, true)
  const samples = new Set([5, 13, 21, 30, 39, 53, 68, 83, 93, 103, 115, 127, 151, 165, 172, 182, 194, 207, 229])
  const results = []
  scene.toggleView()
  for (let i = 0; i < 230; i++) {
    if (i === 76) scene.roll()
    if (i === 160) scene.toggleView()
    simulate(scene, 1 / 120)
    if (!samples.has(i)) continue
    try {
      results.push(compare(scene, renderer))
    } catch (error) {
      throw new Error('座舱过渡第 ' + i + ' 帧 ' + error.message)
    }
  }
  return results
}

function compareCannon(renderer, base, map) {
  const frames = []
  const samples = new Set([815, 1080, 1200, 1439, 1518, 1568, 1632, 1660])
  for (const view of ['chase', 'cockpit', 'top']) {
    const campaign = bossPractice('zhulong')
    const scene = createScene({
      ...base, campaign, view, playerType: 'bomber', enemyDifficulty: 'easy',
      timeOfDay: 'day', weather: 'clear', clouds: 0, stunts: false, followPointer: false, grain: 0,
    }, undefined, undefined, map)
    scene.resize(tile.width, tile.height)
    scene.step(1 / 120)
    scene.skipFilm()
    const actions = new Set()
    for (let frame = 1; frame <= 1660; frame++) {
      if (frame === 1130 && view === 'chase') scene.setKeys(1, 0, false)
      simulate(scene, 1 / 120)
      scene.takeSounds()
      if (!samples.has(frame)) continue
      const state = scene.boss.action
      actions.add(state)
      try {
        frames.push(compare(scene, renderer))
      } catch (error) {
        throw new Error('烛龙主炮 ' + view + ' ' + state + ' 第 ' + frame + ' 帧 ' + error.message)
      }
    }
    check(['track', 'lock', 'beam', 'vent'].every(s => actions.has(s)), '主炮时序不完整 ' + view)
  }
  return frames
}

async function verify() {
  const driver = await prepareGraphics()
  check(driver?.healthy, '当前环境无法初始化 WebGPU')
  const renderer = createRenderer(driver, canvas)
  const count = 360
  const lines = ['3840 × 2160 / 640 × 360　近距离编队　逐帧等待 GPU 完成　每组 ' + count + ' 帧']
  const results = []
  const base = { ...defaults, terrain: 'city', enemies: 4, interceptors: 3, bombers: 3 }
  const map = generateMap(base)
  try {
    for (const playerType of ['fighter', 'interceptor', 'bomber']) {
      for (const view of ['chase', 'cockpit', 'top']) {
        const params = { ...base, playerType, view }
        const scene = dogfight({ ...params, grain: 0 }, undefined, undefined, map)
        scene.resize(tile.width, tile.height)
        for (let step = 0; step < 65; step++) simulate(scene, 1 / 120)
        check(scene.radar.foes.length === 10, '敌机编队数量错误')
        const error = compare(scene, renderer)
        scene.setParams(params)
        scene.setKeys(0.23, 0, true)
        scene.setFire(true)
        const stats = await run(driver, renderer, scene, count)
        results.push({ playerType, view, error, ...stats })
        lines.push([scene.aircraft.label, view, stats.fps + ' FPS', 'P95 ' + stats.p95 + ' ms', 'P99 ' + stats.p99 + ' ms'].join('　'))
        report.textContent = lines.join('\n')
      }
    }
    for (const view of ['chase', 'cockpit', 'top']) {
      const campaign = bossPractice('carrier')
      const params = {
        ...base, campaign, playerType: 'fighter', enemyDifficulty: 'hard', view, weather: 'clear', clouds: 0,
        timeOfDay: 'day', stunts: false, followPointer: false, grain: 0,
      }
      const scene = createScene({ ...params, foeFire: false }, undefined, undefined, map)
      scene.resize(tile.width, tile.height)
      scene.step(1 / 120)
      if (scene.movie) scene.skipFilm()
      for (let step = 0; step < 120 * (view === 'chase' ? 9 : 13); step++) simulate(scene, 1 / 120)
      check(scene.boss.stage === 'shield' && scene.boss.active >= 7 && !scene.rescuing, '母舰防区或无人机编队数据异常')
      const error = compare(scene, renderer)
      scene.setParams({ ...params, grain: defaults.grain })
      scene.setFire(true)
      const stats = await run(driver, renderer, scene, count)
      results.push({ playerType: 'carrier', view, error, ...stats })
      lines.push(['空中母舰', view, stats.fps + ' FPS', 'P95 ' + stats.p95 + ' ms', 'P99 ' + stats.p99 + ' ms'].join('　'))
      report.textContent = lines.join('\n')
    }
    for (const view of ['chase', 'cockpit', 'top']) {
      const params = {
        ...base, campaign: bossPractice('zhulong'), playerType: 'bomber', enemyDifficulty: 'medium', view,
        weather: 'clear', clouds: 0, timeOfDay: 'day', stunts: false, followPointer: false, grain: 0,
      }
      const scene = createScene(params, undefined, undefined, map)
      scene.resize(tile.width, tile.height)
      scene.step(1 / 120)
      scene.skipFilm()
      for (let step = 0; step < 120 * 9; step++) simulate(scene, 1 / 120)
      check(scene.boss.stage === 'siege' && scene.boss.active === 4 && !scene.rescuing, '烛龙或地面防区异常')
      const error = compare(scene, renderer)
      scene.setParams({ ...params, grain: defaults.grain })
      scene.setFire(true)
      scene.missile()
      const stats = await run(driver, renderer, scene, count)
      check(scene.did.bombs === 5 && scene.boss.beams > 0, '未完成投弹和发射主炮')
      results.push({ playerType: 'zhulong', view, error, ...stats })
      lines.push(['陆行要塞', view, stats.fps + ' FPS', 'P95 ' + stats.p95 + ' ms', 'P99 ' + stats.p99 + ' ms'].join('　'))
      report.textContent = lines.join('\n')
    }
    const laser = compareCannon(renderer, base, map)
    const comparison = compareWeather(renderer)
    const cabin = compareCabin(renderer, base, map)
    const rescue = compareRescue(renderer, base, map)
    lines.push('烛龙激光三视角对照 ' + laser.length + ' 帧　最大平均通道误差 ' + Math.max(...laser))
    lines.push('战斗机弹射回舱对照 ' + rescue.length + ' 帧　最大平均通道误差 ' + Math.max(...rescue))
    const skies = compareSkies(renderer, base, map)
    lines.push('七种天气爬升对照 ' + skies.length + ' 帧　最大平均通道误差 ' + Math.max(...skies))
    lines.push('进出座舱和滚转对照 ' + cabin.length + ' 帧　最大平均通道误差 ' + Math.max(...cabin))
    lines.push('雷暴穿云、雷击和出云对照 ' + comparison.length + ' 帧　最大平均通道误差 ' + Math.max(...comparison))
    report.textContent = lines.join('\n')
    report.dataset.results = JSON.stringify(results)
    check(results.every(row => row.fps >= 120), '部分组合的逐帧处理速度低于 120 FPS')
    report.dataset.status = 'passed'
  } finally {
    renderer.dispose()
  }
}

verify().catch(error => {
  report.dataset.status = 'failed'
  report.textContent += '\n' + error.message
})
