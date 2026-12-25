import { pack } from '../palette.js'
import { clamp } from '../eject/math.js'
import { mulberry32 } from '../eject/noise.js'

const corona = pack(102, 119, 235)
const edge = pack(160, 192, 255)
const ion = pack(222, 235, 255)
const core = pack(255, 255, 255)

function subdivide(a, b, spread, depth, path, roll) {
  if (depth === 0) {
    path.push(b)
    return
  }
  const t = 0.37 + 0.26 * roll()
  const middle = {
    x: a.x + t * (b.x - a.x) + (roll() - 0.5) * spread,
    y: a.y + t * (b.y - a.y) + (roll() - 0.5) * spread,
    z: a.z + t * (b.z - a.z) + (roll() - 0.5) * spread * 0.38,
  }
  subdivide(a, middle, spread * 0.56, depth - 1, path, roll)
  subdivide(middle, b, spread * 0.56, depth - 1, path, roll)
}

export function channel(top, end, seed, local, level, distance) {
  const roll = mulberry32(seed)
  const points = []
  const length = Math.max(18, top.z - end.z)
  function draw(a, b, width, depth, intensity, order) {
    const path = [a]
    subdivide(a, b, width, depth, path, roll)
    const n = path.length - 1
    for (let i = 1; i <= n; i++) {
      const power = order === 0 ? 1 : intensity * (1 - 0.82 * i / n)
      points.push({ a: path[i - 1], b: path[i], power, progress: i / n, order })
    }
    const count = order === 0 ? 7 + Math.floor(roll() * 4) : order === 1 ? 1 + Math.floor(roll() * 3) : 0
    const bearing = roll() * Math.PI * 2
    for (let i = 0; i < count; i++) {
      const t = (i + 0.28 + roll() * 0.46) / count
      const start = path[Math.min(n - 1, Math.ceil((0.09 + 0.81 * t) * n))]
      const angle = bearing + i * 2.4 + roll() * 1.4
      const range = (0.12 + roll() * 0.31) * (order ? 0.28 : 1) * length * (1 - t * 0.28)
      const tip = {
        x: start.x + Math.cos(angle) * range,
        y: start.y + Math.sin(angle) * range,
        z: Math.max(end.z + 0.8, start.z - range * (0.34 + roll() * 0.82)),
      }
      draw(start, tip, range * 0.57, depth - 2, intensity * (0.64 + 0.27 * roll()), order + 1)
    }
  }
  draw(top, end, length * 0.47, 6, 1, 0)
  return { ...end, top, points, local, level, distance, age: 0, repeatAt: 0.115 + roll() * 0.095, strength: 0, forks: 0 }
}

export function illuminate(air, dt, flash) {
  const bolt = air.bolt
  if (!bolt) return
  const age = bolt.age += dt
  const stroke = Math.exp(-Math.max(0, age - 0.038) * 24)
  const bounce = age - bolt.repeatAt
  const repeat = bounce < 0 ? 0 : Math.exp(-Math.max(0, bounce - 0.021) * 26)
  bolt.strength = Math.max(stroke, repeat * 0.81)
  bolt.forks = Math.max(Math.exp(-Math.max(0, age - 0.027) * 31), repeat * 0.33)
  const glow = Math.max(Math.exp(-Math.max(0, age - 0.032) * 12), repeat * 0.58)
  air.flash = (0.43 + 0.42 * bolt.level) * glow * clamp(flash, 0, 1)
  if (age > 0.49) {
    air.bolt = null
    air.flash = 0
  }
}

export function projectFlash(frame, air) {
  const light = air.light
  light.intensity = 0
  if (!air.bolt || !air.flash) return
  const { top, local } = air.bolt
  const point = frame.screenPoint(top)
  if (!point && !local) return
  const radius = local ? frame.frameH * 0.91 : clamp(point.scale * 124, 22, frame.frameH * 0.62)
  light.x = local ? frame.vCx : point.x
  light.y = local ? frame.vCy - frame.frameH * 0.27 : point.y
  light.scale = 1 / (radius * radius)
  light.intensity = air.flash
}

function stroke(frame, a, b, depth, k, color, radius) {
  const u = Math.abs(a.y - b.y) >= Math.abs(a.x - b.x) ? radius : 0
  const v = u ? 0 : radius
  frame.thread(a.x - u, a.y - v, b.x - u, b.y - v, color, depth, k)
  frame.thread(a.x + u, a.y + v, b.x + u, b.y + v, color, depth, k)
}

export function drawBolt(frame, air, flash) {
  const bolt = air.bolt
  if (!bolt || bolt.strength < 0.052 || (air.whiteout === 1 && !bolt.local)) return
  const { thread, screenPoint, vK, colLo, colHi, rowLo, rowHi } = frame
  const full = 0.52 + 0.48 * clamp(flash, 0, 1)
  for (let i = bolt.points.length - 1; i >= 0; i--) {
    const piece = bolt.points[i]
    const main = piece.order === 0
    const power = piece.power * full * (main ? bolt.strength : bolt.forks)
    if (power < 0.052) continue
    if (!main && bolt.age < 0.018 && piece.progress > bolt.age / 0.018) continue
    const a = screenPoint(piece.a), b = screenPoint(piece.b)
    if (!a || !b || Math.max(a.x, b.x) < colLo || Math.min(a.x, b.x) >= colHi ||
      Math.max(a.y, b.y) < rowLo || Math.min(a.y, b.y) >= rowHi) continue
    if (Math.abs(a.x - b.x) + Math.abs(a.y - b.y) > 4096) continue
    const k = Math.round(256 * power)
    const depth = bolt.local ? -19 - 46 * vK : Math.min(a.distance, b.distance) - 2
    if (main && a.scale > 0.42) {
      const close = a.scale > 1.18
      stroke(frame, a, b, depth, k * (close ? 0.22 : 0.12), corona, 3)
      stroke(frame, a, b, depth, k * (close ? 0.54 : 0.27), edge, 2)
      stroke(frame, a, b, depth, k * (close ? 0.92 : 0.55), ion, 1)
    } else if (!main && k > 105 && a.scale > 1) {
      stroke(frame, a, b, depth, k * 0.34, edge, 1)
    }
    thread(a.x, a.y, b.x, b.y, main ? core : piece.order === 1 ? ion : edge, depth, k)
  }
}
