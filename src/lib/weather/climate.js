import { clamp, hash8 } from '../eject/math.js'
import { SIDE } from './field.js'
import { nextWeather } from './fronts.js'

export const weatherNames = {
  clear: '晴天', cloudy: '多云', overcast: '阴天', fog: '薄雾',
  rain: '降雨', cells: '积雨云', thunder: '雷暴',
}

const climates = {
  clear:    { threshold: 0.846, ceiling: 364, deck: 0,    convection: 0,    sheet: 0,    showers: 0,    fog: 0,    wind: 3.5, shade: 0,    electric: 0 },
  cloudy:   { threshold: 0.53,  ceiling: 339, deck: 0.32, convection: 0.03, sheet: 0,    showers: 0,    fog: 0,    wind: 7,   shade: 0.13, electric: 0 },
  overcast: { threshold: 0.402, ceiling: 268, deck: 0.96, convection: 0.1,  sheet: 0,    showers: 0,    fog: 0.13, wind: 9,   shade: 0.58, electric: 0 },
  fog:      { threshold: 0.59,  ceiling: 295, deck: 0.39, convection: 0.02, sheet: 0,    showers: 0,    fog: 0.89, wind: 3,   shade: 0.31, electric: 0 },
  rain:     { threshold: 0.368, ceiling: 229, deck: 1,    convection: 0.18, sheet: 0.63, showers: 0,    fog: 0.39, wind: 13,  shade: 0.71, electric: 0 },
  cells:    { threshold: 0.39,  ceiling: 299, deck: 0.9,  convection: 0.9,  sheet: 0,    showers: 0.88, fog: 0.19, wind: 19,  shade: 0.78, electric: 0.38 },
  thunder:  { threshold: 0.386, ceiling: 277, deck: 1,    convection: 1,    sheet: 0.32, showers: 0.68, fog: 0.38, wind: 27,  shade: 0.94, electric: 1 },
}
const embedded = { ...climates.cells, sheet: 0.39, showers: 0.49, fog: 0.34, deck: 1, ceiling: 254 }
const profile = (name, previous) => name === 'cells' && previous === 'rain' ? embedded : climates[name]
const properties = Object.keys(climates.clear)
const ease = t => t * t * (3 - 2 * t)
const hold = 0.32
const stageLength = (seed, stage) => 0.84 + 0.32 * hash8(seed + stage * 47) / 255

function fogAt(hour) {
  return ease(clamp(Math.max((9.5 - hour) / 3, (hour - 20) / 2), 0, 1))
}

export function createClimate(p, hour, region) {
  let seed, previous, current, next, stage, phase, last, initial, tempo
  let elapsed = 0, started = 0
  let bearing = 0.47
  const air = {
    ...climates.cloudy,
    name: 'cloudy', next: 'cloudy', blend: 0, x: 0, y: 0, vx: 0, vy: 0, gust: 0, gustHere: 0,
    light: { x: 0, y: 0, scale: 0, intensity: 0 },
    motion: { time: 0, shift: 0, phase: 0, weight: 0, x: 0, y: 0 }, whiteout: 0, obscured: false,
    wet: 0, flash: 0, bolt: null, rain: 0, rainHere: 0, local: 0, direct: 1, mist: 0, core: 0, charge: 0, tick: 0,
  }
  function choose(options, hour, region) {
    const cycle = options.timeOfDay === 'auto' && !options.showcase
    const arrival = cycle ? (hour + options.weatherInterval * tempo * ((1 + hold) * 0.5 - phase) * 0.4 / options.dayLength) % 24 : hour
    next = nextWeather(current, previous, region, arrival, seed, stage)
  }
  function forecast(options, hour, region) {
    if (seed !== options.seed || last !== options.weather || initial !== options.initialWeather) {
      seed = options.seed
      stage = phase = 0
      started = elapsed
      initial = options.initialWeather
      last = options.weather
      previous = null
      current = last === 'auto' ? initial : last
      tempo = stageLength(seed, stage)
      next = current
    }
    if (last === 'auto' && phase < hold) choose(options, hour, region)
    const cloud = options.clouds
    const t = ease(clamp((phase - hold) / (1 - hold), 0, 1))
    const a = cloud > 0 ? profile(current, previous) : climates.clear
    const b = cloud > 0 ? profile(next, current) : climates.clear
    for (const key of properties) air[key] = a[key] + (b[key] - a[key]) * t
    air.name = cloud <= 0 ? 'clear' : t < 0.5 ? current : next
    air.next = cloud <= 0 ? 'clear' : next
    if (last === 'auto' && cloud > 0 && (current === 'fog' || next === 'fog')) {
      const hourSeconds = options.timeOfDay === 'auto' ? options.dayLength * 2.5 : 12
      const start = stage === 0 && current === 'fog' ? 1 - ease(Math.min(1, (elapsed - started) / Math.min(12, hourSeconds))) : 0
      const strength = Math.max(start, fogAt(hour))
      const lift = (1 - strength) * (current === 'fog' ? 1 - t : t)
      for (const key of properties) air[key] += (climates.cloudy[key] - climates.fog[key]) * lift
      if (strength < 0.5 && air.name === 'fog') air.name = 'cloudy'
      if (strength < 0.5 && air.next === 'fog') air.next = 'cloudy'
    }
    air.blend = t
    const density = cloud < 0.45 ? 0.46 + 1.2 * cloud : 1 + 0.52 * (cloud - 0.45)
    air.threshold = cloud <= 0 ? 1.1 : clamp(0.927 - (0.927 - air.threshold) * density, 0.316, 0.99)
    air.skyCover = Math.round(clamp((0.9 - air.threshold) * 26, 0, 16))
    if (next === 'cells' && current === 'cloudy' && cloud > 0) {
      const growth = 1 - (1 - t) ** 2
      air.deck = a.deck + (b.deck - a.deck) * growth
      air.shade = a.shade + (b.shade - a.shade) * growth
    }
    air.rain = air.sheet + air.showers
    air.electric *= ease(clamp((air.convection - 0.55) / 0.3, 0, 1))
    air.direct = (1 - ease(clamp((air.deck - 0.34) / 0.48, 0, 1))) * (1 - 0.86 * air.fog)
    air.wind *= 0.91 + 0.09 * Math.sin(elapsed * 0.31 + seed)
    air.vx = Math.cos(bearing) * air.wind
    air.vy = Math.sin(bearing) * air.wind
    air.gust = air.convection * (0.56 + 0.24 * Math.sin(elapsed * 1.7) + 0.2 * Math.sin(elapsed * 0.83 + seed))
  }
  function advance(dt, options, hour, region) {
    elapsed += dt
    if (options.weather === 'auto') {
      phase += dt / (options.weatherInterval * tempo)
      if (phase >= 1) {
        stage++
        previous = current
        current = next
        phase = (phase - 1) * tempo
        tempo = stageLength(seed, stage)
        phase /= tempo
      }
    }
    bearing = 0.47 + 0.52 * Math.sin(elapsed * 0.028) + 0.12 * Math.sin(elapsed * 0.087)
    forecast(options, hour, region)
    air.x = (air.x + air.vx * dt) % SIDE
    air.y = (air.y + air.vy * dt) % SIDE
    air.wet += (air.sheet - air.wet) * (1 - Math.exp(-dt / (air.sheet > air.wet ? 3 : 37)))
    air.tick = elapsed
  }
  forecast(p, hour, region)
  air.wet = air.sheet
  return { air, advance, forecast }
}
