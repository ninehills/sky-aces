import { run } from './run.mjs'
import { samples } from './samples.mjs'

const seed = 854123
for (const [mode, file] of Object.entries(samples)) {
  if (mode === 'drones') run('drone-balance', 500, 4, seed, file)
  else if (mode === 'zhulong') run('ground-balance', 1000, 6, seed, file)
  else run('arena', 40, 60, seed, file, mode)
}
