import { overDeck } from '../weather/ceiling.js'
import { pack, newPalette } from '../palette.js'
import { clamp } from './math.js'
import { blend } from './pixels.js'

const cold = pack(173, 210, 246)
const gold = pack(255, 202, 72)
const spark = pack(255, 132, 57)
const steel = pack(24, 37, 57)

export function createPaint() {
  const tones = newPalette()
  const layers = newPalette()
  let hx, hy, hz, glass, wet, light, ambient

  function prepare(frame, state) {
    const { sunlight } = state
    const { sunX, sunY } = sunlight
    const eye = 1 / Math.hypot(1, frame.vTan)
    const sun = 1 / Math.hypot(sunX, sunY, 1.1)
    hx = -sunX * sun + frame.vSin * eye
    hy = -sunY * sun + frame.vCos * eye
    hz = 1.1 * sun + frame.vTan * eye
    const norm = 1 / Math.max(0.001, Math.hypot(hx, hy, hz))
    hx *= norm
    hy *= norm
    hz *= norm
  }

  function illuminate(state, j) {
    const { air, sunlight, clouds, lead } = state
    const { visibility, night } = sunlight
    wet = j === lead ? air.rainHere : clouds.rainAt(j.x, j.y, j.z)
    const fog = j === lead ? air.mist : clouds.density(j.x, j.y, j.z)
    const deck = 1 - overDeck(air, j.z)
    ambient = (1 - air.shade * deck * 0.8) * (1 - fog * 0.92)
    light = visibility * (1 - 0.64 * night) * ambient * (1 - (1 - air.direct) * deck)
    glass = blend(sunlight.glass, cold, Math.round(185 * wet))
  }

  function shade(row, palette, mix, normal, state, j) {
    const center = palette[1]
    const side = palette[mix < 0 ? 0 : 2]
    const diffuse = Math.round(256 * Math.min(1, Math.abs(mix)))
    const shine = Math.max(0, normal)
    const specular = shine ** 18 * light * (1 + wet * 1.1)
    const sheen = Math.round(47 * specular + 13 * wet)
    const pane = Math.round(108 * specular + 28 * wet)
    const guard = j === state.lead ? state.guard : 0
    const amount = Math.round((wet * 25) + (1 - ambient) * 15)
    const glow = Math.round(Math.abs(j.condition.grade) === 3 ? 24 + 14 * Math.sin(19 * state.time) : 0)
    row.set(center)
    for (let i = 1; i <= 38; i++) {
      if (!center[i]) continue
      let color = blend(center[i], side[i], diffuse)
      if (amount) color = blend(color, steel, amount)
      if (guard) color = blend(color, guard > 0 ? gold : cold, Math.abs(guard))
      const strength = i >= 33 ? pane : i <= 3 ? sheen >> 2 : sheen
      row[i] = strength ? blend(color, glass, strength) : color
    }
    if (glow) row[57] = blend(center[57], spark, glow)
  }

  function stack(ax, palette, state, j) {
    illuminate(state, j)
    const { sunlight } = state
    const norm = 1 / (Math.hypot(sunlight.sunX, sunlight.sunY, 1.1) * Math.hypot(1, 0.4))
    const offset = 0.77 - 0.21 * sunlight.night
    for (let i = 0; i < 2; i++) {
      const side = i ? 0.4 : -0.4
      const x = ax.ux + side * ax.rx, y = ax.uy + side * ax.ry, z = ax.uz + side * ax.rz
      const brightness = (1.1 * z - x * sunlight.sunX - y * sunlight.sunY) * norm
      const diffuse = clamp((brightness - offset) * 4.1, -1, 1) * (0.45 + 0.55 * ambient)
      shade(layers[i], palette, diffuse, (x * hx + y * hy + z * hz) / 1.07703, state, j)
    }
    return layers
  }

  function shell(ax, palette, state, j) {
    illuminate(state, j)
    const up = ax.ux * hx + ax.uy * hy + ax.uz * hz
    for (let i = 0; i < 3; i++) {
      shade(tones[i], palette, (i - 1) * (0.52 + 0.48 * ambient), up * (0.34 + i * 0.33), state, j)
    }
    return tones
  }
  return { prepare, stack, shell }
}
