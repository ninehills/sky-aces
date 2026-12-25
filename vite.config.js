import { readFileSync } from 'node:fs'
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

export default defineConfig({
  plugins: [fontLicense, viteSingleFile()],
  build: { chunkSizeWarningLimit: 5500 },
})
