import { pack } from '../palette.js'
import { JET_ENGINE_A, JET_ENGINE_Y, JET_NOZZLE_K, JET_PIVOT_K, JET_PIVOT_Y } from '../jet-model.js'
import { byType } from '../aircraft.js'
import { clamp } from './math.js'

export const nozzles = {
  fighter: [JET_ENGINE_A, JET_PIVOT_K - JET_NOZZLE_K, JET_ENGINE_Y - JET_PIVOT_Y],
  interceptor: [4, -29, -1],
}

function palette(colors) {
  const flame = Uint32Array.from(colors, c => pack(...c))
  return { flame, nozzle: Uint32Array.of(flame[5], flame[4], flame[3], flame[2], flame[0]) }
}

const cruise = palette([[211, 251, 255], [100, 225, 255], [47, 166, 255], [35, 101, 243], [35, 63, 178], [31, 35, 104]])
const boost = palette([[255, 239, 199], [255, 154, 90], [255, 76, 42], [237, 39, 32], [178, 26, 33], [97, 20, 40]])

export const exhaustGlow = [cruise, boost].flatMap(({ flame }) =>
  [0, 1, 2, 3].map(i => [flame[i], 1 - i * 0.18]))

export function exhaustPalette(thrust) {
  return thrust > 0.18 ? boost : cruise
}

export function paintExhaust(palette, thrust) {
  const { nozzle, flame } = exhaustPalette(thrust)
  for (const row of palette) row.set(nozzle, 49)
  palette[2].set(flame, 64)
}

export function enginePower(jet, type, state) {
  if (jet === state.lead) return state.boost
  const nominal = state.p.speed * byType[type].speed / byType.fighter.speed
  return clamp((Math.hypot(jet.vx, jet.vy) / nominal - 1.15) * 3.5, 0, 1)
}
