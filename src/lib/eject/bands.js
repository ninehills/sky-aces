import { N, REGION_N, REGION_SHIFT } from './world-grid.js'
import { mulberry32 } from './noise.js'
import { shapeLand, plantForest } from './landscape.js'

export const bandCount = 8
const height = N / bandCount
const margin = 1 << REGION_SHIFT
const rows = height + 2 * margin
const cells = REGION_N * (1 + (rows >> REGION_SHIFT))

export function bandSource(field, index) {
  const first = ((index * height - margin + N) >> REGION_SHIFT) % REGION_N
  const start = first * REGION_N
  function slice(input) {
    const copy = new input.constructor(cells)
    copy.set(input.subarray(start, start + cells))
    if (start + cells > input.length) copy.set(input.subarray(0, start + cells - input.length), input.length - start)
    return copy
  }
  return { height: slice(field.height), biome: slice(field.biome), forest: slice(field.forest), rugged: slice(field.rugged) }
}

export function renderBand(field, index, seed) {
  const grid = {
    start: index * height - margin, rows,
    heightMap: new Uint8Array(N * rows), matMap: new Uint8Array(N * rows),
  }
  shapeLand(grid, field, seed, mulberry32(Math.imul(seed, 2971) + 431))
  plantForest(grid, field, seed)
  const low = N * margin
  const high = low + N * height
  return {
    offset: index * height * N,
    heightMap: grid.heightMap.subarray(low, high),
    matMap: grid.matMap.subarray(low, high),
  }
}

export function createGrid() {
  return { heightMap: new Uint8Array(N * N), matMap: new Uint8Array(N * N) }
}

export function stitch(grid, band) {
  grid.heightMap.set(band.heightMap, band.offset)
  grid.matMap.set(band.matMap, band.offset)
}
