import { run } from './run.mjs'

const suites = [
  'flight', 'combat', 'rewards', 'squadron', 'environment', 'weather',
  'campaign', 'progression', 'match', 'carrier', 'ai', 'engagement',
]

for (const name of suites) run(name)
