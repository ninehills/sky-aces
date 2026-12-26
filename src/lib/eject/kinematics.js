import { MAX_STAMINA, standardRoll } from './roll.js'
import { createCondition } from './condition.js'

export const TRAIL_N = 160
export const ROLL_T = 0.85
export const ROLL_BUFFER = 0.2
export const LOOP_T = 3.6 // seconds a loop takes

export function makeJet(x, y, z, yaw, rollProfile = standardRoll) {
  return {
    rollProfile, staminaMax: MAX_STAMINA, stamina: MAX_STAMINA, rollRest: 0,
    x, y, z, yaw, yawRate: 0, roll: 0, pitch: 0, stunt: -1, stuntDir: 1, stuntDelay: 0, nextRoll: 0, loop: -1, loopDir: 1, loopDelay: 0, vx: 0, vy: 0,
    trail: [new Float32Array(TRAIL_N * 4), new Float32Array(TRAIL_N * 4)],
    condition: createCondition(),
    trailHead: 0, trailLen: 0, g: 0, lastTrailX: x, lastTrailY: y,
    lid: 0, glass: true, away: false, flashL: -1, flashR: -1, gunSide: 1,
  }
}

/** how far through a full roll a jet is, as an angle (0 when it is not rolling) */
export function spinOf(j) {
  if (j.stunt < 0 || j.stuntDelay > 0) return 0
  const t = j.stunt
  return j.stuntDir * Math.PI * 2 * (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2)
}
/** how far round a loop a jet is, rad (0 when it is not in one): slow into it, quickest over the top, slow out */
export function loopOf(j) {
  if (j.loop < 0 || j.loopDelay > 0) return 0
  return j.loopDir * (Math.PI * 2 * j.loop - Math.sin(Math.PI * 2 * j.loop))
}
/** a jet's bank angle, including any roll it is half-way through */
function rollOf(j) {
  return j.roll + spinOf(j)
}

// the jet's own axes in the world (x right, y down the map, z up)
export function axes(j) {
  const cs = Math.cos(j.yaw)
  const sn = Math.sin(j.yaw)
  const roll = rollOf(j)
  const cr = Math.cos(roll)
  const sr = Math.sin(roll)
  // right wing dips for a positive roll
  const rx = cs * cr
  const ry = sn * cr
  const rz = -sr
  const u2x = cs * sr
  const u2y = sn * sr
  const u2z = cr
  const cp = Math.cos(j.pitch)
  const sp = Math.sin(j.pitch)
  const fx = sn * cp + u2x * sp
  const fy = -cs * cp + u2y * sp
  const fz = u2z * sp
  const ux = u2x * cp - sn * sp
  const uy = u2y * cp + cs * sp
  const uz = u2z * cp
  return { rx, ry, rz, fx, fy, fz, ux, uy, uz, cr }
}
