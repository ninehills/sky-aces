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

const sample = {
  name: 'arena-sample',
  resolveId(id) { if (id === 'virtual:arena-sample') return '\0arena-sample' },
  load(id) {
    if (id !== '\0arena-sample') return
    const files = ['dist/arena.json', 'dist/arena-a.json', 'dist/arena-b.json', 'dist/arena-roll.json']
    const batches = files.filter(existsSync).map(file => JSON.parse(readFileSync(file, 'utf8')))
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
