import { clamp } from '../eject/math.js'
import { axes } from '../eject/kinematics.js'
import { chord } from './layout.js'

export const ARRIVAL_TIME = 7.6
export const CHARGE = [4.24, 3.5, 2.76, 3.13, 3.87]
const smooth = u => {
  const t = clamp(u, 0, 1)
  return t * t * (3 - 2 * t)
}

export function film(carrier) {
  if (!carrier) return ''
  if (carrier.arrival >= 0) return 'arrival'
  return carrier.stage === 'fall' ? 'fall' : ''
}

export function skipFilm(carrier, sound) {
  if (carrier?.arrival >= 0) carrier.arrival = -1
  else if (carrier?.stage === 'fall') {
    if (!carrier.impact) sound('victory')
    carrier.impact = true
    carrier.stage = 'victory'
    carrier.age = 0
  }
}

export function stepArrival(carrier, dt, sound) {
  const t = carrier.arrival
  const next = t + dt
  const dragon = carrier.kind === 'zhulong'
  if (t < 2.1 && next >= 2.1) sound(dragon ? 'stomp' : 'enginePass')
  if (t < CHARGE[2] && next >= CHARGE[2]) sound(dragon ? 'dragonCharge' : 'chargeField')
  if (t < 4.46 && next >= 4.46) sound(dragon ? 'dragonBeam' : 'shieldReady')
  if (t < 5.8 && next >= 5.8) sound('acquire')
  carrier.arrival = next >= ARRIVAL_TIME - 1e-8 ? -1 : next
}

export function coating(carrier) {
  if (carrier.kind === 'zhulong') return 0
  const { arrival, nodes } = carrier
  let mask = 0
  for (let i = 0; i < nodes.length; i++) {
    if (nodes[i].hp && (arrival < 0 || arrival >= CHARGE[i])) mask |= 1 << i
  }
  return mask
}

function approach(t) {
  if (t < 2.1) {
    const u = t / 2.1
    return [2.88 - u * 0.47, 0.035 + 0.17 * u, 0.63 + u * u * 0.78, 760 - 190 * u, 0.49, 24 - u * 52]
  }
  if (t < 4.46) {
    const u = (t - 2.1) / 2.36
    return [-0.7 + u * 0.82, 0.36 + u * 0.39, 2.7 - 0.9 * u, 520, 0.54, -74 + u * 190]
  }
  const u = (t - 4.46) / (ARRIVAL_TIME - 4.46)
  return [0.65 - u * 0.56, 0.57 - 0.24 * u, 1.23 - 0.23 * smooth(u), 676, 0.45, 0]
}

function sinking(carrier, t) {
  if (t < 1.55) {
    const u = t / 1.55
    return [-0.84 + 0.29 * u, 0.63 - 0.29 * u, 1.96 - 0.6 * u, 640, 0.55, 86 - 156 * u]
  }
  const u = smooth((t - 1.55) / 2.9)
  const v = carrier.impact ? smooth((t - carrier.impactAt) / 2.55) : 0
  return [2.72 - 0.46 * u, 0.33 - 0.19 * u + 0.09 * v, 1.09 - 0.22 * u - 0.19 * v,
    840 + 140 * u, 0.5 + 0.13 * u, 0]
}

function dragonShot(intro, t) {
  if (!intro) {
    const u = smooth(t/4.35)
    return [2.6 - u * 1.16, 0.21 + u * 0.38, 2.12 - 1.06*u, 450 + 260*u, 0.54 + 0.08*u, 0]
  }
  if (t < 2.1) {
    const u = t/2.1
    return [-1.2 - u*0.8, 0.24 - 0.12*u, 1.53 + u*0.43, 563, 0.53 + u*0.04, 0]
  }
  if (t < 4.46) {
    const u = (t-2.1)/2.36
    return [3.78 - 0.56*u, 0.21 - 0.22*u, 2.3 + u*0.95, 481, 0.65 + u*0.11, 0]
  }
  const u = smooth((t-4.46)/(ARRIVAL_TIME-4.46))
  return [3.08 - u*0.55, 0.05 + u*0.49, 1.75 - u*1.06, 635 + u*360, 0.47 - u*0.03, 0]
}

export function cameraShot(carrier, width, height, shake) {
  const intro = carrier.arrival >= 0
  const t = intro ? carrier.arrival : carrier.age
  const shot = carrier.kind === 'zhulong' ? dragonShot(intro,t) : intro ? approach(t) : sinking(carrier, t)
  const [angle, tilt, zoom, range, line, side] = shot
  const j = carrier.body.j, a = axes(j)
  const along = side ? chord(side) : 0
  const yaw = angle - j.yaw
  const scale = Math.min(width / 733, height / 403)
  const hit = carrier.impact ? t - carrier.impactAt : -1
  const shakeAt = hit >= 0 ? 11 * Math.exp(-3.1 * hit) : intro ? 0 : 1.2 + Math.cos(22 * t)
  const power = scale * shake * shakeAt
  const flash = intro ? 0.23 * Math.exp(-10 * Math.abs(t - 4.46)) : hit >= 0 ? 1.05 * Math.exp(-4.7 * hit) : 0.17 * Math.exp(-5 * t)
  return {
    x: j.x + side * a.rx + along * a.fx, y: j.y + side * a.ry + along * a.fy,
    alt: j.z + side * a.rz + along * a.fz, yaw, tilt, q: 1 / range, scale: scale * zoom,
    cx: Math.round(width * 0.5 + Math.cos(t * 109) * power), cy: Math.round(height * line + Math.sin(t * 141) * power),
    flash,
  }
}
