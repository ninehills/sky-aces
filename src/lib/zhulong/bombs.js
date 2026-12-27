import { clamp } from '../eject/math.js'
import { firstContact } from './terrain.js'
import { BOMB_COUNT, BOMB_RADIUS } from './rules.js'

const gravity = 19
const shape = [[-1, -1], [1, -0.5], [0, 0], [-1, 0.5], [1, 1]]

export function pointOnArc(b, t, out) {
  out.x = b.x + t * b.vx
  out.y = b.y + t * b.vy
  out.z = b.z + t * (b.vz - gravity * t * 0.5)
  return out
}

function impact(b, groundAt) {
  const hit = b.hit
  hit.t = firstContact(groundAt, b.x, b.y, b.z, b.vx, b.vy, b.vz, gravity, Infinity)
  pointOnArc(b, hit.t, hit)
  hit.z = groundAt(hit.x, hit.y)
}

function predict(j, vz, groundAt, path, index) {
  const [side, along] = shape[index]
  const r = Math.cos(j.yaw), f = Math.sin(j.yaw)
  path.x = j.x + side * 7 * r + along * 3 * f
  path.y = j.y + side * 7 * f - along * 3 * r
  path.z = j.z - 2.5
  path.vx = j.vx + side * 3 * r + along * 7.5 * f
  path.vy = j.vy + side * 3 * f - along * 7.5 * r
  path.vz = clamp(vz * 0.74, -50, 38) - 3
  impact(path, groundAt)
}

function power(hit, unit, damage) {
  const r = Math.hypot(hit.x - unit.j.x, hit.y - unit.j.y)
  const radius = BOMB_RADIUS + (unit.type === 'zhulong' ? 35 : 13)
  return Math.round(damage * clamp((radius - r) / 42, 0, 1))
}

export function bombBay(groundAt, reload, bombPower) {
  const arcs = shape.map(() => ({ hit: {} }))
  const airborne = []
  const marker = { t: 0, x: 0, y: 0, z: 0, slot: -1, radius: BOMB_RADIUS }
  const mid = Math.floor(BOMB_COUNT / 2)
  let remaining = 0, duration = 0, last = -1
  let lastImpact = null, result = null

  function sight(j, vz, time, targets) {
    if (last === time) return marker
    last = time
    for (let i = 0; i < arcs.length; i++) predict(j, vz, groundAt, arcs[i], i)
    Object.assign(marker, arcs[mid].hit)
    marker.slot = -1
    let best = Infinity
    for (const unit of targets) {
      if (unit.state || !unit.ground || unit.type === 'emitter' || unit.visual < 0.35) continue
      const offset = Math.hypot(unit.j.x + unit.j.vx * marker.t - marker.x, unit.j.y + unit.j.vy * marker.t - marker.y)
      if (offset > (unit.type === 'zhulong' ? 68 : 43) || offset >= best) continue
      best = offset
      marker.slot = unit.slot
    }
    return marker
  }

  function drop(j, vz, time, targets, modifier, sound) {
    if (remaining > 0) {
      sound('empty')
      return false
    }
    sight(j, vz, time, targets)
    const volley = { left: BOMB_COUNT, hits: 0, damage: 0, visible: 0 }
    for (let i = 0; i < arcs.length; i++) {
      const arc = arcs[i]
      airborne.push({ ...arc, hit: { ...arc.hit }, age: 0, index: i, position: {}, volley })
    }
    remaining = duration = reload * modifier
    sound('bombs')
    return true
  }

  function step(dt, reloadDt, targets, ctx) {
    if (result) {
      result.visible -= dt
      if (result.visible <= 0) result = null
    }
    if (remaining > 0) {
      remaining = Math.max(0, remaining - reloadDt)
      if (!remaining) ctx.sound('reload')
    }
    for (let i = airborne.length - 1; i >= 0; i--) {
      const b = airborne[i]
      b.age += dt
      if (b.age < b.hit.t) continue
      airborne.splice(i, 1)
      const { x, y, z } = b.hit
      ctx.blast(x, y, z + 2, 2.7, 'blast')
      let damage = 0
      for (const unit of targets) {
        if (unit.state || !unit.ground || unit.type === 'emitter') continue
        const loss = power(b.hit, unit, bombPower)
        if (!loss) continue
        const before = unit.hp
        ctx.hit(unit.slot, loss, 'bomb')
        damage += before - unit.hp
      }
      if (damage) {
        ctx.did.bombHits++
        b.volley.hits++
        b.volley.damage += damage
      }
      ctx.did.bombDamage = Math.round((ctx.did.bombDamage + damage) * 10) / 10
      if (--b.volley.left === 0) {
        result = b.volley
        result.damage = Math.round(result.damage * 10) / 10
        result.visible = 1.8
      }
      if (b.index === mid) lastImpact = { ...b.hit }
    }
  }

  function reset() {
    airborne.length = remaining = 0
    last = -1
    lastImpact = result = null
  }
  return {
    sight, drop, step, reset, arcs, airborne,
    get result() { return result },
    get eta() {
      if (!airborne.length) return 0
      const first = airborne[0]
      return Math.max(0, first.hit.t - first.age)
    },
    get remaining() { return remaining },
    get progress() { return remaining > 0 ? Math.max(0.001, 1 - remaining / duration) : 0 },
    get impact() { return lastImpact },
  }
}
