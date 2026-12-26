import { MISSILE_RANGE } from '../gunnery.js'
import { N } from './world-grid.js'
import { clamp } from './math.js'

export const RADAR_RANGE = N * Math.SQRT1_2
export const RADAR_FOCUS = 6

// 内圈保留近战分辨率，外圈压缩远距目标和对应地形。
export function radarScale(distance, radius) {
  return radius * (1 + RADAR_FOCUS) / (Math.max(RADAR_RANGE, distance) + RADAR_FOCUS * distance)
}

export function radarUnits(pixels, radius) {
  return RADAR_RANGE / (radius + RADAR_FOCUS * Math.max(0, radius - pixels))
}

export function airframeOpacity(lead, jet) {
  const range = Math.hypot(lead.x - jet.x, lead.y - jet.y, lead.z - jet.z)
  return clamp((MISSILE_RANGE - range) / 120, 0, 1)
}

export function visualContact(unit) {
  return (unit.friendly || unit.opacity > 0) && unit.visual >= 0.35
}

const offsets = []
for (let y = -12; y <= 12; y++) {
  for (let x = -12; x <= 12; x++) {
    const d = x * x + y * y
    if (d <= 144) offsets.push({ x, y, d })
  }
}
offsets.sort((a, b) => a.d - b.d)

export function createRadarPlot(radius) {
  const placed = [0, 0, 2]
  const bound = (radius + 0.5) ** 2
  const point = { x: 0, y: 0 }
  function free(x, y, size) {
    for (let i = 0; i < placed.length; i += 3) {
      const gap = placed[i + 2] + size + 2
      if ((placed[i] - x) ** 2 + (placed[i + 1] - y) ** 2 < gap * gap) return false
    }
    return true
  }

  function project(right, down, size) {
    const scale = radarScale(Math.hypot(right, down), radius)
    const x = Math.round(right * scale), y = Math.round(down * scale)
    point.x = x
    point.y = y
    if (!size) return point
    for (const offset of offsets) {
      const px = x + offset.x, py = y + offset.y
      if (px * px + py * py > bound || !free(px, py, size)) continue
      point.x = px
      point.y = py
      break
    }
    placed.push(point.x, point.y, size)
    return point
  }
  return { project, reset() { placed.length = 3 } }
}
