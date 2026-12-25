import { pack } from '../palette.js'
import { clamp } from './math.js'
import { rgb } from './terrain-materials.js'

export const fixedHours = { day: 14.3, sunset: 17.7, night: 23.4, dawn: 6.3 }
const lightKeys = [
  [0, 'night'], [4.5, 'night'], [6.3, 'dawn'], [9.5, 'day'], [14.8, 'day'],
  [17.7, 'sunset'], [20.3, 'night'], [24, 'night'],
]

function step(a, b, x) {
  const f = clamp((x - a) / (b - a), 0, 1)
  return f * f * (3 - 2 * f)
}

export function createDaylight(p) {
  let start = p.startHour
  let hour = start
  let last = -1
  let light
  function advance(dt, p) {
    if (p.startHour !== start) hour = start = p.startHour
    if (p.timeOfDay === 'auto' && !p.showcase) hour = (hour + dt * 24 / (60 * p.dayLength)) % 24
  }
  const current = p => fixedHours[p.timeOfDay] ?? hour
  function sample(p) {
    const tick = Math.floor(current(p) * 128) / 128
    if (last === tick) return light
    last = tick
    const k = lightKeys.findIndex(([h]) => h > tick)
    const [a, key] = lightKeys[k - 1]
    const [b, next] = lightKeys[k]
    const t = step(a, b, tick)
    const weight = name => (key === name ? 1 - t : 0) + (next === name ? t : 0)
    const night = weight('night')
    const dawn = weight('dawn')
    const dusk = weight('sunset')
    const warm = dawn + dusk
    const rise = 5.42
    const set = 18.96
    const moon = tick < rise || tick >= set
    const progress = moon ? (tick < rise ? tick + 24 - set : tick - set) / (24 + rise - set) : (tick - rise) / (set - rise)
    const elevation = Math.sin(progress * Math.PI)
    const tilt = Math.max(0.005, elevation * (moon ? 0.188 : 0.242))
    const bearing = moon ? 0.55 + progress * 1.8 : 0.504 + progress * 0.962
    const length = (0.43 + (1 - elevation) * 0.83) * step(0, 0.2, elevation)
    const sunX = -Math.sin(bearing) * length
    const sunY = Math.cos(bearing) * length
    const visibility = step(0, 0.18, elevation)
    const color = (day, sunset, midnight, sunrise = sunset) => {
      const choices = { day, sunset, night: midnight, dawn: sunrise }
      const ca = rgb(choices[key])
      const cb = rgb(choices[next])
      return pack(ca[0] + (cb[0] - ca[0]) * t, ca[1] + (cb[1] - ca[1]) * t, ca[2] + (cb[2] - ca[2]) * t)
    }
    light = {
      sunX, sunY, night, dusk, dawn, warm, tilt, visibility, moon, color,
      sunCol: moon ? pack(248, 248, 228) : color(0xfffee0, 0xfff2ae, 0xffbd9a, 0xfff8db),
      sunGlow: color(0xfff2ac, 0xffaf55, 0x8ab8fa, 0xffc6a9),
      haze: color(0xb5d9ee, 0xffbc81, 0x304475, 0xffc39e),
      sparkA: color(0x80c2eb, 0xf99760, 0x4267b4, 0xff9f74),
      sparkB: color(0xe3f7ff, 0xffe6ac, 0xb5d8ff, 0xffead6),
      foamCol: color(0xe9f9fa, 0xffe2d6, 0x657db5, 0xfff4ed),
      windowLit: color(0x90cee2, 0xffcb88, 0xffe59a, 0xffd7b0),
      windowDim: color(0x375f83, 0xcf7a6f, 0xf79456, 0xc37974),
      glass: color(0xfff5df, 0xffaa5c, 0x96beff, 0xffc3a9),
    }
    return light
  }
  return { advance, sample, current }
}
