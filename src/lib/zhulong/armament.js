import { clamp } from '../eject/math.js'
import { aimRay, aimCannon, touchesBeam } from './beam.js'
import { BEAM_LENGTH, BEAM_DURATION, TRACK_TIME } from './rules.js'

const SWEEP_TIME = 1.45

function covers(ray, j, radius) {
  const x = j.x - ray.x, y = j.y - ray.y, z = j.z - ray.z
  const projection = ray.fx * x + ray.fy * y + ray.fz * z
  const offset = clamp(projection, 0, ray.length)
  return x*x + y*y + z*z + offset * (offset - 2 * projection) <= radius * radius
}

export function alert(c, message, seconds) {
  c.alert = message
  c.alertUntil = c.clock + seconds
}

function mode(c, action, seconds) {
  c.action = action
  c.left = c.period = seconds
}

export function openCore(c, ctx, reason) {
  const interrupted = reason === 'interrupted'
  mode(c, 'vent', c.skill.cool + (interrupted ? 3 : 0))
  c.inBeam = false
  c.charge = 0
  c.glow = 0.1
  c.exposed = c.body.slot
  if (interrupted) c.interrupts++
  const prefix = interrupted ? '蓄力中断' : '主炮过热'
  alert(c, prefix + ' · 核心暴露 ' + c.left + ' 秒', 2.25)
  ctx.sound('breach')
}

function cannon(c, ctx) {
  const { ray, skill } = c
  c.left -= ctx.dt
  if (c.left < 1e-9) c.left = 0
  if (c.action === 'rest') {
    c.glow = 0
    if (c.left > 0) return
    c.charge = 0
    mode(c, 'track', TRACK_TIME)
    ctx.sound('dragonCharge')
  }
  if (c.action === 'track') {
    aimCannon(c, ctx)
    c.glow = 0.66 - 0.48 * c.left / TRACK_TIME
    if (c.left > 0) return
    mode(c, 'lock', skill.lock)
    ctx.sound('dragonLock')
  }
  if (c.action === 'lock' || c.action === 'beam') {
    c.inBeam = touchesBeam(ray, ctx.player.j, ctx.span)
  }
  if (c.action === 'lock') {
    c.glow = 1 - 0.34 * c.left / c.period
    if (c.left > 0) return
    mode(c, 'beam', BEAM_DURATION)
    c.beams++
    ray.struck = false
    ctx.sound('dragonBeam')
  }
  if (c.action === 'beam') {
    if (c.left <= 0) {
      if (!ray.struck) c.beamEvades++
      openCore(c, ctx, 'cooling')
      return
    }
    if (ray.struck || !c.inBeam) return
    ray.struck = true
    c.beamHits++
    ctx.hit(skill.beam, ray.fx, ray.fy, 'beam', c.body.serial)
    return
  }
  if (c.left > 0) return
  c.exposed = -1
  mode(c, 'rest', skill.rest * (1 - 0.12 * (c.phase - 1)))
}

function sweep(c, ctx, gun, active) {
  const { ray, side, j } = gun
  const { skill } = c
  const me = ctx.player.j
  gun.timer -= ctx.dt
  if (gun.scan === 'idle') {
    if (!active || gun.timer > 0) return
    if (c.action === 'track' && c.left < skill.warning + 0.25 + SWEEP_TIME) return
    const dx = me.x - j.x, dy = me.y - j.y
    if (Math.hypot(dx, dy, me.z - j.z) > 1330) return
    gun.scan = 'warn'
    gun.timer = skill.warning + 0.25
    const lead = (gun.timer + 0.7) * skill.tracking
    const x = dx + me.vx * lead, y = dy + me.vy * lead
    gun.angle = Math.atan2(x, -y)
    gun.pitch = Math.atan2(me.z + ctx.player.vz * lead - j.z, Math.hypot(x, y))
    ray.struck = false
    ctx.sound('laserWarn')
  }
  if (gun.timer <= 0) {
    if (gun.scan === 'sweep') {
      gun.scan = 'idle'
      gun.timer = skill.scan
      return
    }
    gun.scan = 'sweep'
    gun.fired++
    gun.timer = SWEEP_TIME
    ctx.soundAt('laserSweep', j.x, j.y, j.z)
  }
  const start = gun.scan === 'warn'
  const offset = start ? 0 : 1 - gun.timer * 2 / SWEEP_TIME
  aimRay(ray, j, gun.angle + offset * side * 0.44, gun.pitch + offset * 0.1, 0, ctx.groundAt, 1440)
  if (start || ray.struck || !covers(ray, me, 8 + ctx.span * 0.55)) return
  ray.struck = true
  if (me.stunt >= 0 && me.stunt <= 0.6) {
    ctx.sound('evade')
    return
  }
  c.sweepHits++
  ctx.hit(skill.sweep, ray.fx, ray.fy, 'laser', gun.serial)
}

function salvo(c, ctx) {
  const { skill, beasts, body } = c
  c.silo -= ctx.dt
  if (c.silo > 0 || !ctx.clouds.visible(body.j, ctx.player.j)) return
  if (c.tracking < 0) {
    const alive = beasts.filter(b => !b.state)
    c.series = skill.salvos
    const source = alive.length ? alive[c.turn++ % alive.length] : body
    c.tracking = source.slot
    c.silo = skill.warning
    c.round = 0
    ctx.soundAt('acquire', source.j.x, source.j.y, source.j.z)
    return
  }
  const source = c.units[c.tracking]
  if (!source.state) {
    const origin = source === body ? c.back : source.j
    const n = Math.floor(skill.missiles / skill.salvos) + Number(c.round < skill.missiles % skill.salvos)
    const wave = { settled: false, damage: skill.missileDamage, terminalTurn: skill.terminalTurn }
    for (let i = 0; i < n; i++) ctx.launch(source, origin, ctx.player, wave, i - (n - 1) / 2)
    source.launched += n
    c.salvos++
    c.round++
    if (c.round < c.series) {
      c.silo = skill.gap
      return
    }
  }
  c.tracking = -1
  c.silo = skill.interval * (1 + (4 - c.live) * 0.16) * (1 - (c.phase - 1) * 0.085)
}

export function armament(c, ctx) {
  if (!ctx.active || ctx.player.state) {
    if (c.action === 'vent') cannon(c, ctx)
    else {
      mode(c, 'rest', Math.max(2.4, c.action === 'rest' ? c.left : 0))
      c.inBeam = false
      c.glow = c.charge = 0
    }
    c.tracking = -1
    c.silo = Math.max(1, c.silo)
    for (const gun of c.emitters) gun.scan = 'idle'
    return
  }
  const me = ctx.player.j, body = c.body.j
  const d = Math.hypot(me.x - body.x, me.y - body.y, me.z - body.z)
  if (c.action !== 'rest' || d < BEAM_LENGTH) cannon(c, ctx)
  if (c.action === 'lock' || c.action === 'beam') {
    for (const gun of c.emitters) gun.scan = 'idle'
    return
  }
  if (c.phase >= 2) for (const gun of c.emitters) if (!gun.state) sweep(c, ctx, gun, d < 1460)
  if (d < 1700 && (c.action !== 'track' || c.left >= 1.6)) salvo(c, ctx)
}
