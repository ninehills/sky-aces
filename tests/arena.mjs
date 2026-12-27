import pkg from '../package.json' with { type: 'json' }
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'
import { lockTimes } from '../src/lib/aircraft.js'
import { runTrial } from '../src/lab/simulation.js'
import { schedule, experiments, summarize, levels, modes } from '../src/lab/series.js'

const [count = '12', duration = '60', seed = '7531', out = 'dist/arena.json', mode = 'solo', scenario = 'patrol'] = process.argv.slice(2)
if (!Object.hasOwn(modes, mode)) throw Error('未知试飞方式')
if (!['patrol', 'carrier', 'zhulong'].includes(scenario)) throw Error('未知场景')
const config = { version: pkg.version, mode, scenario, rounds: Number(count), duration: Number(duration), seed: Number(seed), pairs: experiments(mode, lockTimes.interceptor, undefined, scenario) }
if (![config.rounds, config.duration, config.seed].every(Number.isSafeInteger) || config.rounds < 1 || config.duration < 1) throw Error('试飞参数无效')
mkdirSync(dirname(out), { recursive: true })
const results = []
const start = performance.now()
for (const trial of schedule(config)) {
  results.push(runTrial(trial))
  if (results.length % (config.pairs.length * 9) === 0) {
    console.log('完成第', trial.round, '轮，用时', Math.round((performance.now() - start) / 1000), '秒')
    writeFileSync(out, JSON.stringify({ config, results }))
  }
}
for (const pair of config.pairs) {
  for (const type of ['fighter', 'interceptor', 'bomber']) {
    const values = Object.keys(levels).map(level => {
      const r = summarize(results, pair, type, level)
      return [r.survived, r.seconds.toFixed(1), r.kills.toFixed(2), r.rewards.toFixed(2)].join('/')
    })
    console.log(pair.variant ?? pair.ai ?? 'current', pair.fighter, pair.interceptor, type, ...values)
  }
}
