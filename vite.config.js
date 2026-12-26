import { existsSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vite'
import { viteSingleFile } from 'vite-plugin-singlefile'

const license = import.meta.resolve('@fontsource/fusion-pixel-12px-proportional-sc/LICENSE')
const fontLicense = {
  name: 'font-license',
  transformIndexHtml() {
    return [{
      tag: 'script',
      attrs: { type: 'text/plain', id: 'fusion-pixel-license' },
      children: readFileSync(fileURLToPath(license), 'utf8'),
      injectTo: 'head',
    }]
  },
}

function encodeResults(file) {
  const { config, results } = JSON.parse(readFileSync(file, 'utf8'))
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
    const files = ['dist/arena.json', 'dist/arena-a.json', 'dist/arena-b.json', 'dist/arena-roll.json', 'dist/arena-drones.json']
    const batches = files.filter(existsSync).map(encodeResults)
    return 'export default ' + JSON.stringify(batches)
  },
}

export default defineConfig(({ mode }) => ({
  plugins: [fontLicense, sample, viteSingleFile()],
  build: {
    chunkSizeWarningLimit: 5500,
    ...(mode === 'lab' ? { outDir: 'dist/lab', rollupOptions: { input: 'lab.html' } } : { emptyOutDir: false }),
  },
}))
