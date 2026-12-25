import { hash8 } from '../eject/math.js'

const humid = new Set(['forest', 'valley', 'fjord', 'islands', 'ocean'])
const dry = new Set(['dunes', 'canyon'])

export function nextWeather(from, previous, region, hour, seed, stage) {
  const roll = hash8(seed * 2971 + stage * 283 + 163) / 256
  const warm = hour >= 11 && hour < 19
  const cooled = hour >= 22 || hour < 8
  const lowCloud = cooled && !dry.has(region) && (humid.has(region) || previous === 'rain')
  switch (from) {
    case 'clear':
      return lowCloud && previous !== 'fog' && roll < 0.43 ? 'fog' : 'cloudy'
    case 'fog':
      return (hour >= 6 && hour < 14) || roll < 0.38 ? 'clear' : 'cloudy'
    case 'cloudy':
      if (previous === 'overcast' || previous === 'fog') return 'clear'
      if (lowCloud && roll < 0.3) return 'fog'
      if (warm && roll > (dry.has(region) ? 0.9 : 0.72)) return 'cells'
      return roll < (dry.has(region) ? 0.48 : 0.12) ? 'clear' : 'overcast'
    case 'overcast':
      if (previous === 'rain' || previous === 'cells') return lowCloud && roll < 0.74 ? 'fog' : 'cloudy'
      if (warm && roll > 0.78) return 'cells'
      return roll < 0.18 ? 'cloudy' : 'rain'
    case 'rain':
      if (previous === 'thunder' || previous === 'cells') return 'overcast'
      return roll < (warm ? 0.63 : 0.38) ? 'cells' : 'overcast'
    case 'cells':
      return roll < 0.78 ? 'thunder' : 'rain'
    case 'thunder':
      return 'rain'
  }
}
