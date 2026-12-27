export const CORE_HP = 400
export const BEAST_HP = 30
export const EMITTER_HP = 18
export const INTERRUPT = 24
export const SHELL = 0.2
export const FREEZE = 3
export const BEAM_DURATION = 0.9
export const BEAM_LENGTH = 2050
export const SHADOW_HEIGHT = 126
export const SHADOW_RADIUS = 49
export const WAVE_SPEED = 268
export const WAVE_RANGE = 1220
export const CORE_Z = 61
export const EMITTER_X = 58
export const EMITTER_Z = 24
export const BEAST_Z = 17
export const BOMB_COUNT = 5
export const BOMB_RADIUS = 54
export const BOMB_RELOAD = 6
export const BOMB_POWER = 12

export const FAST_COUNTER_SPEED = 120
export const COUNTER_DAMAGE = 6

export function counterDamage(speed, tactics) {
  return speed >= FAST_COUNTER_SPEED ? tactics.fastCounter : COUNTER_DAMAGE
}

export const tactics = {
  easy: {
    salvos: 1, missiles: 6, interval: 8.8, gap: 1.9, warning: 1.5, missileDamage: 2, terminalTurn: 2.8,
    lock: 2.8, cool: 9, rest: 6.5, beam: 5, pulse: 1, ceiling: 104, sweep: 1, scan: 9.6, tracking: 0.28, fastCounter: 9,
  },
  medium: {
    salvos: 2, missiles: 10, interval: 1, gap: 1.015, warning: 1.075, missileDamage: 6, terminalTurn: 3.45,
    lock: 2.2, cool: 6.5, rest: 4.2, beam: 8, pulse: 5, ceiling: 146, sweep: 4, scan: 3.2, tracking: 0.61, fastCounter: 9,
  },
  hard: {
    salvos: 3, missiles: 14, interval: 1.3, gap: 1.06, warning: 0.95, missileDamage: 7, terminalTurn: 3.45,
    lock: 1.8, cool: 5.15, rest: 3, beam: 10, pulse: 8, ceiling: 176, sweep: 5, scan: 2.8, tracking: 0.8, fastCounter: 6.5,
  },
}
