import { terrains, regionOf, indexOf, NM, TAKEOFF_HEADING, distanceTo, ALPINE, FJORD, FOREST, ISLANDS, DUNES, CANYON, VALLEY, CITY, OCEAN } from './world-grid.js'
import { SURFACE as M } from './terrain-materials.js'

const right = Math.cos(TAKEOFF_HEADING)
const forward = Math.sin(TAKEOFF_HEADING)
const samples = []
for (let d = 60; d <= 570; d += 42) {
  for (let a = -150; a <= 150; a += 30) {
    samples.push([Math.round(forward * d + right * a), Math.round(-right * d + forward * a), Math.abs(a) <= 60])
  }
}

function vista(grid, type, x, y) {
  const { heightMap, matMap } = grid
  let points = 0, land = 0, sea = 0, high = 0, channel = 0
  for (const [dx, dy, center] of samples) {
    const idx = indexOf(x + dx, y + dy)
    const h = heightMap[idx], m = matMap[idx]
    if (m < M.beach) {
      sea++
      if (center) channel++
    } else land++
    if (h > 40) high++
    if (type === ALPINE && (m === M.ice || m === M.snow)) points++
    if (type === FOREST && (m >= M.firTop && m <= M.larchDark || m >= M.crown && m <= M.grove)) points++
    if (type === DUNES && m >= M.drift && m <= M.ochre) points++
    if (type === CANYON && m >= M.clay && m <= M.rim) points++
    if (type === VALLEY && m >= M.wheat && m <= M.pasture) points++
  }
  if (type === FJORD) return Math.min(high, 45) * 1.6 + Math.min(sea, 44) + channel
  if (type === ISLANDS) return Math.min(land, sea) + Math.min(70, sea) * 0.4
  if (type === CANYON) return points + Math.min(sea, 12) * 3.5
  return points
}

export function sitesFor(grid, { regions, starts, anchors }) {
  for (const [type, name] of terrains.entries()) {
    const base = starts[name]
    const main = regions[regionOf(base.x, base.y)] === type
    if (main && (type === CITY || type === OCEAN)) continue
    let best = -Infinity
    const centers = type === FJORD ? anchors.filter(a => a.region === type).map(a => a.point) : [base]
    for (const p of centers) {
      for (let dy = -576; dy <= 576; dy += 48) {
        for (let dx = -576; dx <= 576; dx += 48) {
          const x = (p.x + dx) & NM, y = (p.y + dy) & NM
          if (regions[regionOf(x, y)] !== type || regions[regionOf(x + 76, y - 60)] !== type) continue
          const score = vista(grid, type, x, y) - Math.hypot(distanceTo(x, p.x), distanceTo(y, p.y)) * 0.043
          if (score <= best) continue
          best = score
          starts[name] = { x, y }
        }
      }
    }
    if (best === -Infinity) starts[name] = anchors.find(c => c.region === type).point
  }
}
