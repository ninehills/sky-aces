import { clamp, hash8 } from './math.js'
import { N, NM, terrains, indexOf, distanceTo } from './world-grid.js'
import { SURFACE as M } from './terrain-materials.js'

const BLOCK = 56

function construction({ heightMap, matMap }) {
  function rect(x, y, w, d, z, m) {
    for (let dy = 0; dy < d; dy++) {
      for (let dx = 0; dx < w; dx++) {
        const at = indexOf(x + dx, y + dy)
        heightMap[at] = z
        matMap[at] = m
      }
    }
  }
  function tower(x, y, w, d, h, m, seed) {
    rect(x, y, w, d, h, m)
    if (w < 8 || d < 8) return
    const pad = h >= 35 && (seed & 7) === 0
    if (pad) {
      rect(x + 2, y + 2, w - 4, d - 4, h, M.deck)
      const midX = x + (w >> 1)
      const midY = y + (d >> 1)
      rect(midX - 3, midY - 3, 2, 7, h, M.helipad)
      rect(midX + 2, midY - 3, 2, 7, h, M.helipad)
      rect(midX - 1, midY, 3, 1, h, M.helipad)
    } else {
      rect(x + 2, y + 2, w >> 2, d >> 2, h + 2, M.vent)
      if (seed & 1) rect(x + 2, y + (d >> 1), w >> 2, d >> 2, h + 1, M.deck)
    }
    if (h > 44) rect(x + w - 3, y + 2, 2, 2, h + 3, M.signal)
  }
  return { rect, tower }
}

function city(grid, tools, center, radius, seed) {
  const { heightMap, matMap } = grid
  const { rect, tower } = tools
  const { x, y } = center
  for (let r = -radius; r <= radius; r++) {
    for (let c = -radius; c <= radius; c++) {
      const tile = (r + 30) * 631 + (c + 30) * 877 + seed
      const urban = Math.hypot(c * 0.94, r * 1.06) / radius
      if (urban > 0.93 + hash8(tile) / 1300) continue
      const ox = x + c * BLOCK
      const oy = y + r * BLOCK
      const at = indexOf(ox + 25, oy + 25)
      if (urban > 0.56 && (matMap[at] < M.foam || heightMap[at] > 21)) continue
      const park = hash8(tile + 704) < 30
      rect(ox, oy, BLOCK, BLOCK, 3, M.road)
      rect(ox + 6, oy + 6, BLOCK - 6, BLOCK - 6, 4, park ? M.meadow : M.pavement)
      for (let offset = 8; offset < BLOCK; offset += 10) {
        rect(ox + 3, oy + offset, 1, 5, 3, M.stripe)
        rect(ox + offset, oy + 3, 5, 1, 3, M.stripe)
      }
      rect(ox + 6, oy + 6, 2, 2, 5, M.lamp)
      rect(ox + 50, oy + 6, 2, 2, 5, M.lamp)
      if (park) {
        for (let j = 0; j < 70; j++) {
          const tx = ox + 8 + hash8(tile + j) % 43
          const ty = oy + 8 + hash8(tile + j * 7) % 43
          rect(tx, ty, 4, 4, 6, M.grove)
          rect(tx + 1, ty + 1, 2, 2, 8, M.crown)
        }
        rect(ox + 28, oy + 6, 4, 50, 4, M.beach)
        continue
      }
      const count = hash8(tile + 4) > 156 ? 3 : 2
      const size = count === 3 ? 16 : 24
      for (let k = 0; k < count * count; k++) {
        const n = tile + k * 19
        const tall = hash8(n + 9)
        if (tall < 24) continue
        const w = size - 3 - (hash8(n + 3) & 3)
        const d = size - 4 - (hash8(n + 4) & 3)
        const bx = ox + 9 + k % count * size
        const by = oy + 9 + Math.floor(k / count) * size
        const h = 9 + Math.floor(tall * tall / 65535 * (48 - 36 * urban)) + (hash8(n + 7) % 7)
        const material = M.chalk + hash8(n + 100) % 6
        const step = h > 36 && w >= 12
        tower(bx, by, w, d, step ? h - 12 : h, material, tall)
        if (step) tower(bx + 2, by + 2, w - 4, d - 4, h, material, tall)
      }
    }
  }
  const peak = radius > 5 ? 76 : 61
  tower(x + 14, y + 13, 34, 34, peak - 32, M.steel, 7)
  tower(x + 19, y + 18, 24, 24, peak - 12, M.blue, 2)
  tower(x + 23, y + 22, 16, 16, peak, M.glass, 3)
  rect(x + 29, y + 28, 4, 4, peak + 8, M.vent)
  rect(x + 30, y + 29, 2, 2, peak + 11, M.signal)
}

function bridge({ rect }, x, y, span) {
  for (let i = 0; i < span; i++) {
    const t = i / span
    const h = 4 + Math.round(7 * Math.min(1, 4 * t, 4 - 4 * t))
    rect(x + i, y - 6, 1, 13, h, i % 10 < 5 ? M.road : M.deck)
    if (i % 10 < 6) rect(x + i, y, 1, 1, h, M.stripe)
    for (const side of [-1, 1]) {
      const dy = y + side * 6
      const cable = Math.abs(t - 0.5) * 4
      const high = Math.min(cable, 2 - cable)
      const z = h + 1 + Math.round(high * high * 25)
      rect(x + i, dy, 1, 1, z, M.cable)
      if (i % 24 === 0) rect(x + i, dy - side, 1, 1, h + 1, M.lamp)
    }
  }
  for (const t of [0.25, 0.75]) {
    const px = x + Math.floor(span * t)
    for (const sign of [-1, 1]) {
      const py = y + sign * 7
      rect(px - 3, py - 2, 6, 5, 42, M.bridge)
      rect(px - 1, py - 1, 2, 2, 43, M.signal)
    }
  }
}

function runway({ rect, tower }, x, y) {
  rect(x - 55, y - 159, 107, 318, 3, M.meadow)
  rect(x - 24, y - 152, 30, 304, 4, M.road)
  rect(x - 23, y - 152, 1, 304, 4, M.stripe)
  rect(x + 4, y - 152, 1, 304, 4, M.stripe)
  rect(x + 6, y - 92, 38, 176, 4, M.pavement)
  for (let i = -140; i < 140; i += 16) {
    rect(x - 10, y + i, 2, 10, 4, M.stripe)
    rect(x - 25, y + i, 2, 2, 5, M.beacon)
    rect(x + 5, y + i, 2, 2, 5, M.beacon)
  }
  for (const end of [-148, 135]) {
    for (let i = -21; i <= 2; i += 4) rect(x + i, y + end, 2, 13, 4, M.stripe)
  }
  for (let i = 0; i < 4; i++) tower(x + 22, y - 87 + i * 32, 20, 25, 14, M.chalk, i)
  tower(x + 25, y + 62, 8, 8, 30, M.steel, 7)
  tower(x + 22, y + 59, 14, 14, 35, M.glass, 0)
  rect(x + 28, y + 64, 2, 2, 41, M.signal)
}

function ship({ rect, tower }, x, y, carrier) {
  const w = carrier ? 23 : 11
  const l = carrier ? 92 : 42
  for (let i = -l; i < l; i++) {
    const taper = clamp((i + l + 3) / (l * 0.34), 0, 1)
    const hw = Math.round(w * taper)
    rect(x - hw, y + i, hw * 2 + 1, 6, 5, M.ship)
    if (hw > 3) rect(x - hw + 2, y + i, hw * 2 - 3, 2, 6, M.deck)
  }
  if (carrier) {
    rect(x - 15, y - l + 28, 1, 152, 6, M.stripe)
    rect(x + 4, y - l + 28, 1, 152, 6, M.stripe)
    for (let i = -70; i < 86; i += 14) rect(x - 6, y + i, 2, 8, 6, M.helipad)
    tower(x + 9, y + 13, 11, 33, 16, M.steel, 6)
    tower(x + 9, y + 18, 10, 14, 25, M.chalk, 7)
    rect(x + 14, y + 23, 2, 2, 33, M.signal)
    for (let i = 0; i < 3; i++) {
      rect(x + 6, y - 49 + i * 18, 12, 5, 8, M.ship)
      rect(x + 10, y - 56 + i * 18, 4, 13, 9, M.vent)
    }
  } else {
    tower(x - 8, y + 21, 16, 13, 14, M.chalk, 4)
    for (let i = 0; i < 6; i++) rect(x - 8 + i % 2 * 9, y - 20 + (i >> 1) * 14, 7, 12, 10, i & 2 ? M.freight : M.blue)
  }
}

function chooseSite(grid, cx, cy, water, extent) {
  let best = -Infinity
  const site = { x: cx, y: cy }
  for (let dx = -320; dx <= 320; dx += 32) {
    for (let dy = -320; dy <= 320; dy += 32) {
      const x = (cx + dx) & (N - 1)
      const y = (cy + dy) & (N - 1)
      let score = -Math.hypot(dx, dy) * 0.042
      for (let j = -extent; j <= extent; j += 24) {
        for (let i = -extent; i <= extent; i += 24) {
          const m = grid.matMap[indexOf(x + i, y + j)]
          if (water) score -= m >= M.beach ? 20 : 0
          else score += m >= M.beach && grid.heightMap[indexOf(x + i, y + j)] < 24 ? 1 : -0.68
        }
      }
      if (score <= best) continue
      best = score
      site.x = x
      site.y = y
    }
  }
  return site
}

function harbor(grid, tools, point, metro, seed) {
  const center = chooseSite(grid, point.x, point.y, false, 132)
  const radius = metro ? 6 : 4
  city(grid, tools, center, radius, seed)
  const span = (radius + 1) * BLOCK
  const canalY = center.y + (metro ? 94 : 54)
  for (let j = -span - 200; j < span + 200; j++) {
    const dist = Math.max(0, Math.abs(j) - span)
    const bend = Math.round(18 * Math.sin(j / 88) + dist * 0.43 * Math.sin(j / 138))
    const half = Math.round(44 * Math.sqrt(1 - dist / 200) * (1 + Math.sin(j / 56) * 0.12))
    const left = center.x - 66 + bend - half
    const y = center.y + j
    tools.rect(left, y, half * 2, 1, 0, M.water)
    tools.rect(left - 1, y, 2, 1, 0, M.reef)
    tools.rect(left + half * 2 - 1, y, 2, 1, 0, M.reef)
  }
  bridge(tools, center.x - 185, canalY, 220)
  if (metro) bridge(tools, center.x - 177, center.y - 186, 212)
  const airfield = chooseSite(grid, center.x - span - 225, center.y - 116, false, 94)
  if (Math.abs(distanceTo(airfield.x, center.x)) > span + 62) runway(tools, airfield.x, airfield.y)
  return center
}

export function settle(grid, field, seed) {
  const tools = construction(grid)
  const { anchors, starts } = field
  for (const [i, { region, point }] of anchors.entries()) {
    const type = terrains[region]
    if (type !== 'city' && type !== 'ocean' && type !== 'valley') continue
    const start = starts[type]
    const main = Math.abs(distanceTo(start.x + 175, point.x)) < 2 && Math.abs(distanceTo(start.y - 140, point.y)) < 2
    if (type === 'city') {
      const center = harbor(grid, tools, point, main, seed + i * 727)
      if (main) {
        start.x = (center.x - 356) & NM
        start.y = (center.y + 297) & NM
      }
    } else if (type === 'ocean') {
      const fleet = chooseSite(grid, point.x, point.y, true, 143)
      ship(tools, fleet.x, fleet.y, main || (hash8(i + seed) & 1))
      ship(tools, fleet.x - 101, fleet.y - 70, false)
      if (main) {
        ship(tools, fleet.x + 78, fleet.y + 100, false)
        start.x = (fleet.x - 269) & NM
        start.y = (fleet.y + 212) & NM
      }
    } else if (!main) {
      const site = chooseSite(grid, point.x, point.y, false, 107)
      runway(tools, site.x, site.y)
    }
  }
}
