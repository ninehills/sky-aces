import { aircraft, byType } from './aircraft.js'
import { mulberry32 } from './eject/noise.js'
import { LEAGUES } from './leaderboard.js'
import { weatherNames } from './weather/climate.js'

export const bosses = ['carrier', 'zhulong']
export const climates = Object.keys(weatherNames)
export const startFields = ['seed', 'startHour', 'initialWeather', 'enemyDifficulty', 'allyDifficulty']

const pick = (options, random) => options[Math.floor(random() * options.length)]
export const shuffled = (settings, field) => settings.randomStart?.includes(field) ?? false

export function chooseBoss(selection, trialSeed) {
  if (selection !== 'random') return selection
  return pick(bosses, trialSeed == null ? Math.random : mulberry32(trialSeed))
}

export function fixStart(settings, field) {
  if (!shuffled(settings, field)) return settings
  return { ...settings, randomStart: settings.randomStart.filter(key => key !== field) }
}

export function setChoice(options, key, value, cloudCover) {
  const next = { ...fixStart(options, key) }
  if (value === 'random' && startFields.includes(key)) next.randomStart = [...(next.randomStart ?? []), key]
  else next[key] = value
  if (key === 'startHour') next.timeOfDay = 'auto'
  if (key === 'initialWeather') {
    next.weather = 'auto'
    if (value !== 'clear' && !next.clouds) next.clouds = cloudCover
  }
  return next
}

export function rollAll(options, boss, cloudCover) {
  return {
    ...options, randomStart: startFields, terrain: 'shuffle', playerType: 'random', [boss]: 'random',
    weather: 'auto', timeOfDay: 'auto', clouds: options.clouds || cloudCover,
  }
}

export function prepareFlight(options, random) {
  const settings = { ...options }
  if (shuffled(options, 'seed')) settings.seed = Math.floor(random() * 1000000)
  if (shuffled(options, 'startHour')) settings.startHour = Math.floor(random() * 24)
  if (shuffled(options, 'initialWeather')) settings.initialWeather = pick(climates, random)
  for (const key of ['enemyDifficulty', 'allyDifficulty']) {
    if (shuffled(options, key)) settings[key] = pick(LEAGUES, random)
  }
  const firstAircraft = byType[settings.playerType]?.type ?? pick(aircraft, random).type
  return { settings, firstAircraft }
}
