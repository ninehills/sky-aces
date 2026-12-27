import assert from 'node:assert/strict'
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads'
import pkg from '../package.json' with { type: 'json' }
import { aircraft, lockTimes } from '../src/lib/aircraft.js'
import { MAX_RANK } from '../src/lib/career.js'
import { levels } from '../src/lab/tuning.js'
import { schedule, experiments, runCount } from '../src/lab/series.js'
import { runTrial } from '../src/lab/simulation.js'

if (!isMainThread) {
  for (const trial of workerData) parentPort.postMessage(runTrial(trial))
}

function runWorker(tasks, onResult) {
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL(import.meta.url), { workerData: tasks })
    worker.on('message', onResult)
    worker.on('error', reject)
    worker.on('exit', code => code ? reject(new Error('试飞线程退出 ' + code)) : resolve())
  })
}

export async function runBattles(mode, scenario, values, check, checkGroup) {
  const rounds = Number(process.argv[2] ?? 10)
  const workers = Number(process.argv[3] ?? 4)
  const seed = Number(process.argv[4] ?? 854123)
  const out = process.argv[5]
  assert.ok(Number.isSafeInteger(rounds) && rounds > 0)
  assert.ok(Number.isSafeInteger(workers) && workers >= 1 && workers <= 16)
  assert.ok(Number.isSafeInteger(seed) && seed >= 0 && seed < 2 ** 32)
  const pairs = experiments(mode, lockTimes.interceptor, values, scenario)
  const config = { version: pkg.version, mode, scenario, seed, duration: 600, rounds, pairs }
  const total = runCount(config)
  const pool = Array.from({ length: Math.min(workers, rounds) }, () => [])
  for (const trial of schedule(config)) pool[(trial.round - 1) % pool.length].push(trial)
  const start = performance.now()
  const id = r => [r.type, r.level, r.pair.variant, r.round].join('/')
  const store = new Map()
  let missed = 0
  function collect(result) {
    const tag = id(result)
    assert.ok(!store.has(tag))
    assert.equal(result.deaths, result.lost.length)
    assert.equal(result.lives + result.deaths, 5)
    assert.equal(result.rank, MAX_RANK)
    assert.equal(result.droneShots + result.samShots, result.enemyFire)
    if (result.cause === 'victory') assert.ok(result.lives > 0)
    else if (result.cause === 'timeout') missed++
    else assert.equal(result.lives, 0)
    check(result)
    store.set(tag, result)
    if (!out) console.log(JSON.stringify(result))
    if (store.size % 90 === 0 || store.size === total) console.error(store.size, '/', total, Math.round((performance.now() - start) / 1000), '秒')
  }
  await Promise.all(pool.map(tasks => runWorker(tasks, collect)))
  assert.equal(store.size, total)
  const results = Array.from(schedule(config), trial => store.get(id(trial)))
  assert.ok(results.every(Boolean))
  for (const pair of pairs) for (const { type } of aircraft) for (const level of Object.keys(levels)) {
    const group = results.filter(r => r.type === type && r.level === level && r.pair.variant === pair.variant)
    assert.equal(group.length, rounds)
    if (rounds >= 10) checkGroup(group)
    const wins = group.filter(r => r.cause === 'victory').length
    console.error([type, level, pair.variant].filter(Boolean).join('/'), wins + '/' + rounds, (100 * wins / rounds).toFixed(1) + '%')
  }
  if (out) {
    mkdirSync(dirname(out), { recursive: true })
    writeFileSync(out, JSON.stringify({ config, results }))
  }
  console.error('完成', total, '局，超时', missed)
}
