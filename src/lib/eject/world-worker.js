import { finishMap } from './world.js'
import { renderBand } from './bands.js'
import { geography } from './geography.js'

self.onmessage = ({ data }) => {
  const { task, seed, land, field, index } = data
  if (task === 'geography') {
    const plan = geography(seed, land)
    const transfer = [plan.regions, plan.height, plan.biome, plan.forest, plan.rugged]
    self.postMessage({ task, plan }, transfer.map(a => a.buffer))
  } else if (task === 'band') {
    const band = renderBand(field, index, seed)
    self.postMessage({ task, band }, [band.heightMap.buffer, band.matMap.buffer])
  } else {
    const chart = finishMap(data.settings, data.grid, field)
    const transfer = [chart.heightMap, chart.matMap, chart.nz, chart.volume, chart.regions, chart.relief, chart.overview]
    self.postMessage({ task, chart }, transfer.map(a => a.buffer))
  }
}
