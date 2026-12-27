import { isDeepStrictEqual } from 'node:util'
import { existsSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vite'
import { viteSingleFile } from 'vite-plugin-singlefile'
import { samples } from './scripts/samples.mjs'
import { trialRules } from './src/lab/rules.js'

const notices = {
  'fusion-pixel-license': import.meta.resolve('@fontsource/fusion-pixel-12px-proportional-sc/LICENSE'),
  'react-license': new URL('./node_modules/react/LICENSE', import.meta.url),
  'sky-aces-license': new URL('./LICENSE', import.meta.url),
}

const licenses = {
  name: 'offline-licenses',
  transformIndexHtml() {
    return Object.entries(notices).map(([id, file]) => ({
      tag: 'script',
      attrs: { type: 'text/plain', id },
      children: readFileSync(fileURLToPath(file), 'utf8'),
      injectTo: 'head',
    }))
  },
}

function encodeResults(file) {
  const { config, results } = JSON.parse(readFileSync(file, 'utf8'))
  if (config.version !== trialRules.version || !isDeepStrictEqual(config.effectSeconds, trialRules.effectSeconds) || !results.length) return null
  const keys = Object.keys(results[0])
  const ids = new Map(config.pairs.map((p, i) => [JSON.stringify(p), i]))
  const records = results.map(r => {
    const index = ids.get(JSON.stringify(r.pair))
    if (index == null) throw new Error('试飞方案与记录不一致 ' + file)
    return keys.map(k => k === 'pair' ? index : r[k])
  })
  return { config, count: results.length, keys, records: JSON.stringify(records) }
}

const sample = {
  name: 'arena-sample',
  resolveId(id) { if (id === 'virtual:arena-sample') return '\0arena-sample' },
  load(id) {
    if (id !== '\0arena-sample') return
    const files = Object.values(samples)
    const batches = files.filter(existsSync).map(encodeResults).filter(Boolean)
    return 'export default ' + JSON.stringify(batches)
  },
}

export default defineConfig(({ mode }) => ({
  plugins: [licenses, sample, viteSingleFile()],
  build: {
    chunkSizeWarningLimit: 5500,
    ...(mode === 'lab' ? { outDir: 'dist/lab', rollupOptions: { input: 'lab.html' } } : { emptyOutDir: false }),
  },
}))
