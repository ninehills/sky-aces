import { generateMap } from './world.js'

self.onmessage = ({ data }) => {
  const chart = generateMap(data)
  const transfer = [chart.heightMap, chart.matMap, chart.nz, chart.cloudN].map(array => array.buffer)
  self.postMessage(chart, transfer)
}
