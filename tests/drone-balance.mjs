import pkg from '../package.json' with { type: 'json' }
import assert from 'node:assert/strict'
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads'
import { lockTimes } from '../src/lib/aircraft.js'
import { stock } from '../src/lab/tuning.js'
import { schedule, experiments, runCount } from '../src/lab/series.js'
import { runTrial } from '../src/lab/simulation.js'

function check(result) {
  const { pair, nodes, droneShots, samShots, enemyFire, cause, deaths, lost, lives, deployed, carrierHp } = result
  assert.equal(deaths, lost.length)
  assert.equal(lives + deaths, 5)
  assert.equal(result.rank, 10)
  assert.equal(droneShots + samShots, enemyFire)
  assert.ok(deployed <= 80 && droneShots <= deployed)
  if (pair.variant === 'cannons') assert.equal(droneShots, 0)
  if (cause === 'victory') {
    assert.equal(nodes, 5)
    assert.equal(carrierHp, 0)
    assert.ok(lives >= 1)
  } else {
    assert.ok(carrierHp > 0)
    if (cause !== 'timeout') assert.equal(lives, 0)
  }
}

if (!isMainThread) {
  for (const t of workerData) {
    const result = runTrial(t)
    check(result)
    parentPort.postMessage(result)
  }
} else {
  const rounds = Number(process.argv[2] ?? 10)
  const workers = Number(process.argv[3] ?? 4)
  const seed = Number(process.argv[4] ?? 854123)
  assert.ok(Number.isSafeInteger(rounds) && rounds > 0)
  assert.ok(Number.isSafeInteger(workers) && workers >= 1 && workers <= 16)
  assert.ok(Number.isSafeInteger(seed) && seed >= 0 && seed < 2 ** 32)
  const out = process.argv[5]
  const pairs = experiments('drones', lockTimes.interceptor, stock, 'carrier')
  const config = { version: pkg.version, mode: 'drones', scenario: 'carrier', seed, duration: 600, rounds, pairs }
  const pool = Array.from({ length: Math.min(workers, rounds) }, () => [])
  for (const trial of schedule(config)) pool[(trial.round - 1) % pool.length].push(trial)
  const total = runCount(config)
  const start = performance.now()
  const id = r => [r.type, r.level, r.pair.variant, r.trialSeed].join('/')
  const store = new Map()
  const counts = new Map()
  let seen = 0, missed = 0
  await Promise.all(pool.map(tasks => new Promise((resolve, reject) => {
    const worker = new Worker(new URL(import.meta.url), { workerData: tasks })
    worker.on('message', result => {
      const key = [result.type, result.level, result.pair.variant].join('/')
      const tag = id(result)
      assert.ok(!store.has(tag))
      store.set(tag, result)
      const group = counts.get(key) ?? { n: 0, fired: 0, gun: 0, sam: 0 }
      group.fired += result.droneShots
      group.gun += result.droneRounds
      group.sam += result.samShots
      group.n++
      counts.set(key, group)
      if (!out) console.log(JSON.stringify(result))
      if (result.cause === 'timeout') missed++
      if (++seen % 90 === 0 || seen === total) console.error(seen, '/', total, Math.round((performance.now() - start) / 1000), '秒')
    })
    worker.on('error', reject)
    worker.on('exit', code => code ? reject(new Error('试飞线程退出 ' + code)) : resolve())
  })))
  assert.equal(seen, total)
  assert.equal(counts.size, 18)
  for (const [key, group] of counts) {
    assert.equal(group.n, rounds)
    if (rounds >= 10) {
      assert.ok(group.gun > 0 && group.sam > 0)
      assert.equal(group.fired > 0, key.endsWith('/missiles'))
    }
  }
  if (out) {
    const results = Array.from(schedule(config), t => store.get(id(t)))
    assert.ok(results.every(Boolean))
    mkdirSync(dirname(out), { recursive: true })
    writeFileSync(out, JSON.stringify({ config, results }))
  }
  console.error('完成', total, '局，超时', missed)
}
