import { SIDE, GRID } from './field.js'
import { clamp } from '../eject/math.js'

const wrap = x => x - SIDE * Math.round(x / SIDE)
const unit = GRID / SIDE
const falloff = value => {
  const t = clamp(value, 0, 1)
  return t * t * (3 - 2 * t)
}

export function footprint(bank, dx, dy) {
  const distance = (dx * dx + dy * dy) / (bank.radius * bank.radius)
  return bank.size * bank.storm * falloff((1.18 - distance) / 0.96)
}

export function createShowers(air, banks, cloudMass) {
  const wetness = new Uint8Array(GRID * GRID)
  const wet = new Uint16Array(wetness.length)
  let count = 0
  let update = 0, revision = 0, damp = false

  function shower(x, y, z) {
    if (air.showers <= 0) return 0
    let value = 0
    for (const bank of banks) {
      if (!bank.on || bank.storm <= 0 || z >= bank.top) continue
      const dx = wrap(x - air.x - bank.cx), dy = wrap(y - air.y - bank.cy)
      if (Math.abs(dx) > bank.radius * 1.09 || Math.abs(dy) > bank.radius * 1.09) continue
      const rain = footprint(bank, dx, dy) * falloff((bank.top - z) / (bank.top - bank.base) * 1.4)
      if (rain <= value) continue
      const edge = z <= bank.base ? 0 : falloff((z - bank.base) / 18) * (1 - cloudMass(bank, dx, dy, z))
      value = Math.max(value, rain * (1 - edge))
    }
    return value
  }

  function intensity(z, local) {
    return air.sheet * falloff((air.ceiling - z) / 92) + air.showers * local
  }
  function rainAt(x, y, z) {
    return intensity(z, shower(x, y, z))
  }

  function reset() {
    wetness.fill(0)
    count = 0
    revision++
    update = 0
    damp = false
  }
  function soak(dt) {
    if (air.showers <= 0 && !damp) return
    update += dt
    if (update < 0.2) return
    update %= 0.2
    revision++
    damp = count > 0
    for (let k = count - 1; k >= 0; k--) {
      const i = wet[k]
      const water = wetness[i]
      wetness[i] = water - Math.ceil(water / 130)
      if (!wetness[i]) wet[k] = wet[--count]
    }
    if (!air.showers) return
    for (const bank of banks) {
      if (!bank.on || bank.storm <= 0) continue
      const x = (bank.cx + air.x) * unit
      const y = (bank.cy + air.y) * unit
      const r = bank.radius * 1.09 * unit
      for (let v = Math.ceil(y - r); v <= y + r; v++) {
        for (let u = Math.ceil(x - r); u <= x + r; u++) {
          const i = (u & 255) | ((v & 255) << 8)
          const water = air.showers * footprint(bank, (u - x) / unit, (v - y) / unit) * 255
          if (water <= wetness[i]) continue
          if (!wetness[i]) wet[count++] = i
          wetness[i] += Math.ceil((water - wetness[i]) * 0.15)
          damp = true
        }
      }
    }
  }
  return { shower, rainAt, intensity, wetness, reset, soak, get revision() { return revision } }
}
