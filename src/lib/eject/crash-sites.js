import { pack } from '../palette.js'
import { clamp, hash8 } from './math.js'
import { BAYER, blend } from './pixels.js'

const CAPACITY = 18
const hot = pack(255, 179, 39)
const fire = pack(255, 73, 12)
const metal = pack(53, 58, 75)
const char = pack(23, 19, 29)
const dashes = Array.from({ length: 160 }, (_, i) => {
  const angle = (i + hash8(i * 17) * 0.0014) * Math.PI / 80
  return { x: Math.cos(angle), y: Math.sin(angle), offset: hash8(i * 41) / 128 - 1 }
})

function fleck(frame, x, y, z, size, color, alpha) {
  const { W, H, project, trails, fb, zbuf } = frame
  const point = project(x, y, z)
  if (!point) return
  const radius = Math.min(5, Math.floor(point.scale * size))
  const cx = Math.floor(point.x), cy = Math.floor(point.y)
  if (cx < -radius || cx >= W + radius || cy < -radius || cy >= H + radius) return
  const dist = point.distance - 1.6
  for (let row = Math.max(0, cy - radius); row <= Math.min(H - 1, cy + radius); row++) {
    for (let col = Math.max(0, cx - radius); col <= Math.min(W - 1, cx + radius); col++) {
      const k = row * W + col
      if (zbuf[k] < dist) continue
      if (radius > 1 && BAYER[((row & 3) << 2) + (col & 3)] < 4) continue
      fb[k] = blend(fb[k], color, alpha)
      trails?.pixel(col, row, dist)
    }
  }
}

function ripple(frame, site, u, spread, world, tint) {
  const a = Math.round(205 * (1 - u) ** 1.2)
  if (a < 7) return
  const radius = (2 + spread * Math.sqrt(u)) * site.scale
  const count = u < 0.16 ? 2 : 1
  for (let i = 0; i < dashes.length; i += count) {
    const p = dashes[i]
    const seed = hash8(i * 7 + site.seed)
    if (seed < u * 180) continue
    const r = radius + p.offset * (0.6 + u)
    const x = site.x + r * p.x, y = site.y + r * p.y
    const at = world.at(x, y)
    if (world.matMap[at] >= 4) continue
    fleck(frame, x, y, world.heightMap[at] + 0.65, 0.65 + seed * 0.002, tint, a)
  }
}

function debris(frame, site, age, world, wet) {
  const fade = Math.min(1, (site.life - age) / 6)
  const glow = 1 - age * (1 + wet) / 12
  for (let i = 0; i < 32; i++) {
    const seed = hash8(i * 11 + site.seed)
    const dir = dashes[(seed + 13 * i) % dashes.length]
    const r = (0.9 + 11 * (i / 32) ** 2) * site.scale
    const x = site.x + dir.x * r
    const y = site.y + dir.y * r
    const at = world.at(x, y)
    if (world.matMap[at] < 4 || Math.abs(world.heightMap[at] - site.z) > 4) continue
    const size = 0.7 + (32 - i) * 0.055
    const z = world.heightMap[at] + 0.72
    fleck(frame, x, y, z, size, i % 4 ? char : metal, Math.round(208 * fade))
    if (i % 3 === 2 || i > 27 || glow < 0.04) continue
    const flicker = hash8(seed + (age * 14 | 0))
    const h = (1.4 + flicker / 31) * glow
    fleck(frame, x, y, z + h * 0.54, (size + 0.8) * glow, fire, Math.round(240 * Math.sqrt(glow)))
    fleck(frame, x + h * 0.1, y, z + h, (size + 0.2) * glow, hot, Math.round(256 * Math.sqrt(glow)))
  }
}

export function createCrashSites(world, addSmoke, addDebris, blastAt, rainAt) {
  const sites = []
  const falling = []

  function mark(x, y, z, time, scale) {
    const wet = world.matMap[world.at(x, y)] < 4
    const seed = hash8(Math.floor(x + y * 83))
    if (sites.length === CAPACITY) sites.shift()
    sites.push({ x, y, z, time, scale, wet, seed, due: 0, life: wet ? 10 : 27 + seed * 0.03 })
    return wet
  }

  function drop(f) {
    f.state = 1
    f.t = 0
    f.vz = 12
    f.j.glass = false
  }

  function descend(f, time, dt, sc) {
    const j = f.j
    f.vz -= 90 * dt
    const drag = Math.exp(-dt * 0.35)
    j.vx *= drag
    j.vy *= drag
    j.x += j.vx * dt
    j.y += j.vy * dt
    j.z += f.vz * dt
    j.pitch += (-1.05 - j.pitch) * (1 - Math.exp(-dt * 1.5))
    j.roll += 3.4 * dt
    f.t -= dt
    if (f.t <= 0) {
      f.t += 0.028
      addSmoke(j.x, j.y, j.z, 2 * sc + 1, 0, 0, 0.8, 1.5, 2)
      if (hash8(Math.floor(time * 36) + f.slot) & 1) addDebris(j.x, j.y, j.z, j.vx * 0.3, j.vy * 0.3, f.vz + 14, 4)
    }
    const ground = world.groundAt(j.x, j.y)
    if (j.z > ground + 1.5) return false
    const wet = mark(j.x, j.y, ground, time, f.type === 'bomber' ? 1.3 : 1)
    blastAt(j.x, j.y, ground + 1, 1.6, wet ? 'splash' : 'explosion')
    return true
  }

  function step(time, dt, sc, air) {
    for (let i = falling.length - 1; i >= 0; i--) {
      if (descend(falling[i], time, dt, sc)) falling.splice(i, 1)
    }
    for (let i = sites.length - 1; i >= 0; i--) {
      const s = sites[i]
      const age = time - s.time
      const rain = s.wet ? 0 : rainAt(s.x, s.y, s.z)
      s.life -= rain * dt * 0.47
      if (age >= s.life) {
        sites.splice(i, 1)
        continue
      }
      if (s.wet || age < s.due) continue
      const heat = clamp((s.life - age - 3) / s.life, 0, 1)
      s.due = age + 0.18 + (1 - heat) * 0.24
      if (!heat) continue
      const k = (hash8(s.seed + Math.floor(age * 17)) - 128) / 128
      const radius = (4.4 + 2.8 * heat + 1.4 * k) * s.scale
      const opacity = Math.sqrt(heat) * (0.96 - rain * 0.43)
      addSmoke(s.x + k * 4, s.y - k * 2, s.z + 6, radius,
        air.vx * 0.58 + k, air.vy * 0.58 - k, opacity, 2.4 + heat * 2, 3)
    }
  }

  function draw(frame, time, air, sunlight) {
    if (air.obscured) return
    for (const s of sites) {
      const age = time - s.time
      const p = frame.project(s.x, s.y, s.z)
      if (!p || p.distance > 1350) continue
      const radius = s.scale * (s.wet ? 56 : 16) * p.scale
      if (p.x + radius < 0 || p.x - radius >= frame.W || p.y + radius < 0 || p.y - radius >= frame.H) continue
      if (s.wet) {
        ripple(frame, s, age / s.life, 50, world, sunlight.foamCol)
        if (age > 0.6 && age < 7) ripple(frame, s, (age - 0.6) / 6.4, 31, world, sunlight.foamCol)
      } else debris(frame, s, age, world, rainAt(s.x, s.y, s.z))
    }
  }

  return {
    mark, drop, descend, step, draw, falling,
    lose(ally) {
      drop(ally)
      if (falling.length >= 3) falling.shift()
      falling.push(ally)
    },
    reset() { sites.length = falling.length = 0 },
    get sites() { return sites.map(({ wet, x, y, z, time, life }) => ({ wet, x, y, z, time, life })) },
  }
}
