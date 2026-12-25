import { clamp, hash8 } from '../eject/math.js'

export const weatherNames = {
  clear: '晴天', cloudy: '多云', overcast: '阴天', fog: '薄雾',
  rain: '降雨', cells: '积雨云', thunder: '雷暴',
}
const climates = {
  clear:    { base: 67, height: 290, threshold: 0.846, convection: 0, rain: 0, fog: 0, wind: 3.5, shade: 0, electric: 0 },
  cloudy:   { base: 49, height: 286, threshold: 0.53, convection: 0.03, rain: 0, fog: 0, wind: 7, shade: 0.13, electric: 0 },
  overcast: { base: 44, height: 314, threshold: 0.402, convection: 0.1, rain: 0, fog: 0.16, wind: 9, shade: 0.56, electric: 0 },
  fog:      { base: 34, height: 255, threshold: 0.51, convection: 0.02, rain: 0, fog: 0.89, wind: 3, shade: 0.31, electric: 0 },
  rain:     { base: 39, height: 367, threshold: 0.368, convection: 0.26, rain: 0.63, fog: 0.39, wind: 13, shade: 0.71, electric: 0 },
  cells:    { base: 31, height: 480, threshold: 0.462, convection: 0.9, rain: 0.3, fog: 0.13, wind: 19, shade: 0.51, electric: 0.38 },
  thunder:  { base: 21, height: 562, threshold: 0.386, convection: 1, rain: 1, fog: 0.45, wind: 27, shade: 0.92, electric: 1 },
}
const properties = Object.keys(climates.clear)
const fronts = [
  ['cloudy', 'overcast', 'rain', 'cells', 'thunder', 'cells', 'rain', 'overcast', 'fog', 'cloudy', 'clear'],
  ['cloudy', 'cells', 'thunder', 'rain', 'overcast', 'cloudy', 'clear', 'fog', 'clear'],
  ['cloudy', 'overcast', 'fog', 'overcast', 'rain', 'overcast', 'cloudy', 'clear'],
]
const ease = t => t * t * (3 - 2 * t)

export function createClimate(p) {
  let seed = p.seed
  let route = 0
  let index = 0
  let phase = 0
  let elapsed = 0
  let bearing = 0.47
  let last, initial
  const air = {
    ...climates.cloudy,
    name: 'cloudy', next: 'cloudy', blend: 0, x: 0, y: 0, vx: 0, vy: 0, gust: 0,
    light: { x: 0, y: 0, scale: 0, intensity: 0 },
    motion: { time: 0, shift: 0, phase: 0, weight: 0, x: 0, y: 0 }, whiteout: 0, obscured: false,
    wet: 0, flash: 0, bolt: null, rainHere: 0, mist: 0, core: 0, charge: 0, tick: 0,
  }
  function forecast(options) {
    if (seed !== options.seed || last !== options.weather || initial !== options.initialWeather) {
      seed = options.seed
      route = phase = 0
      initial = options.initialWeather
      index = Math.max(0, fronts[route].indexOf(initial))
      last = options.weather
    }
    const current = fronts[route]
    const auto = options.weather === 'auto'
    const from = auto ? current[index] : options.weather
    const next = auto ? current[index + 1] ?? 'cloudy' : from
    const t = auto ? ease(clamp((phase - 0.38) / 0.62, 0, 1)) : 0
    const a = climates[from]
    const b = climates[next]
    for (const key of properties) air[key] = a[key] + (b[key] - a[key]) * t
    air.name = t < 0.5 ? from : next
    air.next = next
    air.blend = t
    const cloud = options.clouds
    const moisture = Math.min(1, cloud / 0.32)
    air.threshold = cloud <= 0 ? 1.1 : clamp(air.threshold + (0.45 - cloud) * 0.35, 0.345, 0.99)
    if (cloud <= 0) air.name = air.next = 'clear'
    air.skyCover = Math.round(clamp((0.9 - air.threshold) * 26, 0, 16))
    air.fog *= moisture
    air.convection *= moisture
    air.rain *= moisture
    air.electric *= moisture
    air.shade *= moisture
    air.wind = air.wind * (0.91 + 0.09 * Math.sin(elapsed * 0.31 + seed))
    air.vx = Math.cos(bearing) * air.wind
    air.vy = Math.sin(bearing) * air.wind
    air.gust = air.convection * (0.56 + 0.24 * Math.sin(elapsed * 1.7) + 0.2 * Math.sin(elapsed * 0.83 + seed))
  }
  function advance(dt, options) {
    elapsed += dt
    if (options.weather === 'auto') {
      const tempo = 0.84 + 0.32 * hash8(seed + index * 47 + route * 31) / 255
      phase += dt / (options.weatherInterval * tempo)
      if (phase >= 1) {
        phase %= 1
        index++
        if (index >= fronts[route].length) {
          index = 0
          route = (route + 1 + (hash8(seed + Math.floor(elapsed)) & 1)) % fronts.length
        }
      }
    }
    bearing = 0.47 + 0.52 * Math.sin(elapsed * 0.028) + 0.12 * Math.sin(elapsed * 0.087)
    forecast(options)
    air.x = (air.x + air.vx * dt) % 2048
    air.y = (air.y + air.vy * dt) % 2048
    air.wet += (air.rain - air.wet) * (1 - Math.exp(-dt / (air.rain > air.wet ? 3 : 37)))
    air.tick = elapsed
  }
  forecast(p)
  air.wet = air.rain
  return { air, advance, forecast }
}
