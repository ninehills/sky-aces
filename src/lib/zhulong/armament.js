import { clamp, wrapAngle } from '../eject/math.js'
import { firstContact } from './terrain.js'
import { BEAM_LENGTH, BEAM_DURATION, SHADOW_HEIGHT, SHADOW_RADIUS, FREEZE, WAVE_SPEED, WAVE_RANGE } from './rules.js'

export function createRay() {
  return { x: 0, y: 0, z: 0, fx: 0, fy: 0, fz: 0, length: 0, struck: false }
}

function point(ray, origin, yaw, pitch) {
  ray.x = origin.x
  ray.y = origin.y
  ray.z = origin.z
  ray.fx = Math.sin(yaw) * Math.cos(pitch)
  ray.fy = -Math.cos(yaw) * Math.cos(pitch)
  ray.fz = Math.sin(pitch)
}

function trace(ray, groundAt, range) {
  return firstContact(groundAt, ray.x, ray.y, ray.z, ray.fx, ray.fy, ray.fz, 0, range)
}

function covers(ray, j, radius) {
  const x = j.x - ray.x, y = j.y - ray.y, z = j.z - ray.z
  const projection = ray.fx * x + ray.fy * y + ray.fz * z
  const offset = clamp(projection, 0, ray.length)
  return x*x + y*y + z*z + offset * (offset - 2 * projection) <= radius * radius
}

function interceptor(c, ray) {
  const length2 = ray.fx * ray.fx + ray.fy * ray.fy
  if (length2 < 0.05) return -1
  let slot = -1
  for (const beast of c.beasts) {
    if (beast.state) continue
    const x = beast.j.x - ray.x, y = beast.j.y - ray.y
    const d = (ray.fx * x + ray.fy * y) / length2
    if (d <= 0 || d >= ray.length) continue
    const height = ray.z + d * ray.fz - beast.j.z
    if (height < -14 || height > SHADOW_HEIGHT) continue
    if ((ray.fx * y - ray.fy * x) ** 2 > SHADOW_RADIUS ** 2 * length2) continue
    ray.length = d
    slot = beast.slot
  }
  return slot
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
  const held = reason === 'interrupted'
  const bonus = held || c.blocked
  mode(c, 'vent', c.skill.cool + (bonus ? 3 : 0))
  c.cover = -1
  c.charge = 0
  c.exposed = c.body.slot
  if (held) c.interrupts++
  if (!bonus) {
    c.wave = 0
    c.wavePassed = false
    ctx.sound('pulse')
  }
  const prefix = held ? '蓄力中断' : c.blocked ? '导弹兽挡下主炮' : '主炮过热'
  alert(c, prefix + ' · 核心暴露 ' + c.left + ' 秒', 2.25)
  ctx.sound('breach')
}

function track(c, ctx) {
  const me = ctx.player.j
  const { mouth, ray, body } = c
  const dx = me.x - mouth.x, dy = me.y - mouth.y
  const u = clamp(1 - c.left / FREEZE, 0, 1)
  const turn = Math.atan2(dx, -dy)
  body.j.yaw += clamp(wrapAngle(turn - body.j.yaw), -2.7 * ctx.dt, 2.7 * ctx.dt)
  c.aim = clamp(Math.atan2(me.z - mouth.z, Math.hypot(dx, dy)), -1.3, 1.38)
  point(ray, mouth, turn, c.aim)
  ray.length = trace(ray, ctx.groundAt, BEAM_LENGTH)
  const original = ray.length
  c.cover = interceptor(c, ray)
  if (c.cover >= 0 && ray.length > Math.hypot(dx,dy,me.z-mouth.z) - 8) {
    c.cover = -1
    ray.length = original
  }
  c.glow = 0.18 + 0.48 * u
}

function beginBeam(c, ctx) {
  const { ray, beasts } = c
  mode(c, 'beam', BEAM_DURATION)
  c.beams++
  ray.struck = false
  c.blocked = c.cover >= 0 && !beasts[c.cover].state
  if (c.blocked) {
    c.interceptions++
    ctx.damage(c.cover, beasts[c.cover].hp, 'beam')
    alert(c, '主炮击毁导弹兽 · 过热延长 3 秒', 1.6)
  } else {
    ray.length = trace(ray, ctx.groundAt, BEAM_LENGTH)
  }
  ctx.sound('dragonBeam')
}

export function cannon(c, ctx) {
  const { ray, skill } = c
  c.left -= ctx.dt
  if (c.action === 'rest') {
    c.glow = 0
    if (c.left > 0) return
    c.charge = 0
    c.blocked = false
    mode(c, 'track', FREEZE)
    ctx.sound('dragonCharge')
  }
  if (c.action === 'track') {
    track(c, ctx)
    if (c.left > 0) return
    mode(c, 'lock', skill.lock)
    ctx.sound('dragonLock')
    return
  }
  if (c.action === 'lock') {
    c.glow = 0.66 + 0.34 * (1 - c.left / skill.lock)
    if (c.cover >= 0 && c.beasts[c.cover].state) {
      c.cover = -1
      ray.length = trace(ray, ctx.groundAt, BEAM_LENGTH)
    }
    if (c.left > 0) return
    beginBeam(c, ctx)
  }
  if (c.action === 'beam') {
    c.glow = 1
    if (!c.blocked && !ray.struck && covers(ray, ctx.player.j, 20 + ctx.span)) {
      ray.struck = true
      c.beamHits++
      ctx.hit(skill.beam, ray.fx, ray.fy, 'beam', c.body.serial)
    }
    if (c.left <= 0) openCore(c, ctx, 'cooling')
    return
  }
  c.glow = 0.1
  if (c.left > 0) return
  c.exposed = -1
  mode(c, 'rest', skill.rest * (1 - 0.12 * (c.phase - 1)))
}

function sweep(c, ctx, gun, active, overlap) {
  const { ray, side, j } = gun
  const { skill } = c
  const me = ctx.player.j
  gun.timer -= ctx.dt
  if (gun.scan === 'idle') {
    if (!active || overlap || gun.timer > 0) return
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
    gun.timer = 1.45
    ctx.soundAt('laserSweep', j.x, j.y, j.z)
  }
  const start = gun.scan === 'warn'
  const offset = start ? 0 : 1 - gun.timer * 2 / 1.45
  point(ray, j, gun.angle + offset * side * 0.44, gun.pitch + offset * 0.1)
  ray.length = trace(ray, ctx.groundAt, 1440)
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

function pulse(c, ctx, active) {
  if (c.wave < 0) return
  const j = ctx.player.j, core = c.body.j
  c.wave += WAVE_SPEED * ctx.dt
  if (c.wave > WAVE_RANGE) c.wave = -1
  const dx = j.x - core.x, dy = j.y - core.y
  if (c.wavePassed || c.wave < Math.hypot(dx, dy) - ctx.span) return
  c.wavePassed = true
  if (!active || j.z - ctx.groundAt(j.x, j.y) > c.skill.ceiling || (j.stunt >= 0 && j.stunt <= 0.6)) return
  c.waveHits++
  ctx.hit(c.skill.pulse, dx, dy, 'pulse', c.body.serial)
}

export function armament(c, ctx) {
  const d = Math.hypot(ctx.player.j.x - c.body.j.x, ctx.player.j.y - c.body.j.y, ctx.player.j.z - c.body.j.z)
  const active = ctx.active && !ctx.player.state
  pulse(c, ctx, active)
  if (!active) {
    if (c.action === 'vent') cannon(c, ctx)
    else {
      mode(c, 'rest', Math.max(2.4, c.action === 'rest' ? c.left : 0))
      c.cover = -1
      c.glow = 0
    }
    c.tracking = -1
    c.silo = Math.max(1, c.silo)
    for (const gun of c.emitters) gun.scan = 'idle'
    return
  }
  if (c.action !== 'rest' || d < BEAM_LENGTH) cannon(c, ctx)
  const overlap = c.action === 'lock' || c.action === 'beam' || (c.action === 'track' && c.left < 1.6)
  if (c.phase >= 2) for (const gun of c.emitters) if (!gun.state) sweep(c, ctx, gun, d < 1460, overlap)
  if (d < 1700 && !overlap) salvo(c, ctx)
}
