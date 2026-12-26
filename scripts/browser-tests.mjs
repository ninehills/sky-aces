import { build } from 'vite'

for (const name of ['controller', 'graphics']) {
  await build({
    build: { rollupOptions: { input: 'tests/' + name + '.html' } },
  })
}
