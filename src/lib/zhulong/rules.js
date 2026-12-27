export const CORE_HP = 400
export const BEAST_HP = 30
export const EMITTER_HP = 18
export const INTERRUPT = 24
export const SHELL = 0.2
export const TRACK_TIME = 3
export const BEAM_DURATION = 1.2
export const BEAM_LENGTH = 2050
export const BEAM_WIDTH = 120
export const BEAM_FLARE = 96
export const MUZZLE_RATIO = 0.18
export const HEAD_FORWARD = 22
export const HEAD_HEIGHT = 49
export const MUZZLE_OFFSET = 33
export const CORE_Z = 61
export const EMITTER_X = 58
export const EMITTER_Z = 24
export const BEAST_Z = 17
export const BOMB_COUNT = 5
export const BOMB_RADIUS = 54
export const BOMB_RELOAD = 6
export const BOMB_POWER = 12

export const FAST_COUNTER_SPEED = 120

export function counterDamage(speed, tactics) {
  return speed >= FAST_COUNTER_SPEED ? tactics.fastCounter : tactics.counter
}

export const tactics = {
  easy: {
    salvos: 1, missiles: 6, interval: 8.8, gap: 1.9, warning: 1.5, missileDamage: 2, terminalTurn: 2.8,
    lock: 3.6, cool: 9, rest: 6.5, beam: 5, width: BEAM_WIDTH, sweep: 1, scan: 9.6, tracking: 0.28, counter: 6, fastCounter: 9,
  },
  medium: {
    salvos: 2, missiles: 10, interval: 0.78, gap: 0.91, warning: 1.05, missileDamage: 6, terminalTurn: 3.45,
    lock: 3.2, cool: 6.5, rest: 4.2, beam: 8, width: BEAM_WIDTH, sweep: 7, scan: 2.6, tracking: 0.66, counter: 6, fastCounter: 11.75,
  },
  hard: {
    salvos: 3, missiles: 14, interval: 0.82, gap: 0.93, warning: 0.9, missileDamage: 8, terminalTurn: 3.45,
    lock: 2.6, cool: 5.15, rest: 3, beam: 10, width: BEAM_WIDTH, sweep: 8, scan: 1.9, tracking: 0.87, counter: 8, fastCounter: 8.5,
  },
}
