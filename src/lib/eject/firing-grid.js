import { shotBounds } from '../gunnery.js'

const cell = 64
const side = 32
const index = (x, y) => (x & (side - 1)) + (y & (side - 1)) * side

export function createFiringGrid() {
  const bins = new Uint32Array(side * side)
  let all = 0
  let indexed = false

  function prepare(foes, count, scale, dt) {
    all = (1 << foes.length) - 1
    indexed = foes.length > 3 && count > 24
    if (!indexed) return
    bins.fill(0)
    for (let i = 0; i < foes.length; i++) {
      const { j, type, state } = foes[i]
      if (state && type !== 'carrier') continue
      const reach = shotBounds(type, scale)
      const x = j.x - j.vx * dt, y = j.y - j.vy * dt
      const left = Math.floor((Math.min(j.x, x) - reach) / cell)
      const right = Math.floor((Math.max(j.x, x) + reach) / cell)
      const top = Math.floor((Math.min(j.y, y) - reach) / cell)
      const bottom = Math.floor((Math.max(j.y, y) + reach) / cell)
      for (let v = top; v <= bottom; v++) {
        for (let u = left; u <= right; u++) bins[index(u, v)] |= 1 << i
      }
    }
  }

  function candidates(x0, y0, x1, y1) {
    if (!indexed) return all
    const a = Math.floor(x0 / cell), b = Math.floor(y0 / cell)
    const c = Math.floor(x1 / cell), d = Math.floor(y1 / cell)
    if (a === c && b === d) return bins[index(a, b)]
    const right = Math.max(a, c), bottom = Math.max(b, d)
    let mask = 0
    for (let v = Math.min(b, d); v <= bottom; v++) {
      for (let u = Math.min(a, c); u <= right; u++) mask |= bins[index(u, v)]
    }
    return mask
  }

  return { prepare, candidates }
}
