import { clamp } from '../eject/math.js'
import { mulberry32 } from '../eject/noise.js'
import { channel, illuminate } from './lightning.js'
import { SIDE } from './field.js'

const wrap = x => x - SIDE * Math.round(x / SIDE)
export const LIGHTNING_DAMAGE = 3
const grace = 0.22
const rate = 0.38

function ambientCell(air, clouds, pilot, random) {
  let best = -Infinity, found = null
  const sn = Math.sin(pilot.yaw), cs = Math.cos(pilot.yaw)
  for (const cell of clouds) {
    if (!cell.on || cell.storm < 0.26 || cell.size < 0.35) continue
    const x = wrap(cell.cx + air.x - pilot.x), y = wrap(cell.cy + air.y - pilot.y)
    const d = Math.hypot(x, y)
    if (d < 115) continue
    const ahead = (x * sn - y * cs) / d
    const score = ahead * 2 + random() * 0.73 - Math.abs(d - 420) / 920
    if (score <= best) continue
    best = score
    found = { x: x + pilot.x, y: y + pilot.y, z: cell.base + 0.44 * (cell.top - cell.base) }
  }
  return found
}

export function createStorm(air, clouds, groundAt, sound, hit) {
  const echoes = []
  let random, hazard, exposures, next, seed

  function reset(current) {
    seed = current
    random = mulberry32(seed * 193 + 1335)
    hazard = mulberry32(seed + 1335)
    exposures = new WeakMap()
    next = 1.8
    air.bolt = null
    air.flash = 0
    air.light.intensity = 0
    air.struck = -Infinity
    air.strikeLoss = 0
    air.strikeGuard = ''
    echoes.length = 0
  }

  function strike(pilot, top, end, target) {
    const dx = end.x - pilot.x, dy = end.y - pilot.y
    const distance = Math.hypot(dx, dy, end.z - pilot.z)
    if (target) hit(target)
    const local = target === pilot
    if (local) {
      air.struck = air.tick
      sound('arc')
    }
    if (distance > 1450) return
    const pan = clamp((dx * Math.cos(pilot.yaw) + dy * Math.sin(pilot.yaw)) / Math.max(distance, 1), -0.9, 0.9)
    const level = 1 / (1 + (distance / 790) ** 2)
    echoes.push({ at: air.tick + 0.075 + distance / 342, name: distance < 490 ? 'crack' : 'rumble', pan, level })
    if (air.bolt && air.bolt.age < 0.32 && distance > air.bolt.distance) return
    const key = Math.round(air.tick * 30) + Math.imul(seed, 7933)
    air.bolt = channel(top, end, key, local, level, distance)
  }

  function expose(j, pilot, target, charge, dt) {
    const key = target === pilot ? pilot : target.brain
    let risk = exposures.get(key)
    if (charge < 0.06) {
      if (risk) risk.entered = air.tick
      return
    }
    if (!risk) {
      risk = { entered: air.tick - dt, cooldown: 0, remaining: -Math.log(1 - hazard()) }
      exposures.set(key, risk)
    }
    const start = Math.max(risk.entered + grace, risk.cooldown, air.tick - dt)
    if (air.tick <= start) return
    risk.remaining -= (air.tick - start) * rate * charge
    if (risk.remaining > 0) return
    risk.remaining = -Math.log(1 - hazard())
    risk.cooldown = air.tick + 3
    const top = { x: j.x + 68 * (random() - 0.5), y: j.y + 68 * (random() - 0.5), z: j.z + 76 + random() * 55 }
    strike(pilot, top, { x: j.x, y: j.y, z: j.z }, target)
  }

  function step(dt, options, pilot, vulnerable, allies, foes) {
    if (options.seed !== seed) reset(options.seed)
    if (air.electric < 0.01 && !air.bolt && !echoes.length) {
      if (next !== 1.8) {
        next = 1.8
        exposures = new WeakMap()
      }
      return
    }
    for (let i = echoes.length - 1; i >= 0; i--) {
      if (echoes[i].at > air.tick) continue
      sound(echoes[i])
      echoes.splice(i, 1)
    }
    if (air.electric > 0.01 && options.weapons) {
      if (vulnerable) expose(pilot, pilot, pilot, air.charge, dt)
      for (let i = allies.length - 1; i >= 0; i--) {
        const f = allies[i], { x, y, z } = f.j
        expose(f.j, pilot, f, air.electric * clouds.sample(x, y, z, true), dt)
      }
      for (const f of foes) {
        if (f.state !== 0 || f.structure) continue
        const { x, y, z } = f.j
        expose(f.j, pilot, f, air.electric * clouds.sample(x, y, z, true), dt)
      }
    }
    next -= dt * air.electric
    if (next <= 0) {
      const top = ambientCell(air, clouds.clouds, pilot, random)
      next = top ? 5 + random() * 7.5 : 1
      if (top) {
        const x = top.x + (random() - 0.5) * 109, y = top.y + (random() - 0.5) * 109
        strike(pilot, top, { x, y, z: groundAt(x, y) + 0.8 }, null)
      }
    }
    illuminate(air, dt, options.flash)
  }

  return { step, reset }
}

const stormDepth = (air, z) => clamp((air.ceiling + 190 * air.convection - z) / 115, 0, 1)
export function gustAt(air, z, local) {
  return air.gust * (1 - air.showers * (1 - local) * 0.5) * stormDepth(air, z)
}

export function crosswind(air, clouds, j, dt) {
  if (air.convection < 0.14) return
  const gust = gustAt(air, j.z, clouds.shower(j.x, j.y, j.z))
  const strength = dt * (stormDepth(air, j.z) * 0.09 * air.convection + 0.14 * gust)
  j.x += air.vx * strength
  j.y += air.vy * strength
}
