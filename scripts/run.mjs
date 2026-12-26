import { spawnSync } from 'node:child_process'

export function run(name, ...args) {
  const path = 'tests/' + name + '.mjs'
  console.log('▶', path, ...args)
  const result = spawnSync(process.execPath, [path, ...args.map(String)], { stdio: 'inherit' })
  if (result.error) throw result.error
  if (result.signal) throw new Error(path + ' 收到信号 ' + result.signal)
  if (result.status) process.exit(result.status)
}
