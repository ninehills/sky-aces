import { clamp, wrapAngle } from '../eject/math.js'
import { mount, FALL_TIME, CARRIER_POINTS, MISSILE_DAMAGE } from '../carrier/layout.js'
import { armament, createRay, openCore, alert } from './armament.js'
import {
  tactics, BEAST_Z, CORE_Z, EMITTER_Z, EMITTER_X, BEAST_HP, EMITTER_HP, CORE_HP, SHELL, INTERRUPT,
} from './rules.js'

export function createDragon(units, target) {
  const beasts = Array.from({ length: 4 }, (_, i) => ({
    ...target('beast', i, '导弹兽 ' + (i + 1), BEAST_HP),
    ground: true, phi: 0, radius: i % 2 ? 305 : 365, speed: i % 2 ? -15 : 17,
  }))
  const emitters = [-1, 1].map((side, i) => ({
    ...target('emitter', i + 4, (i ? '右' : '左') + '肩激光炮', EMITTER_HP),
    ground: true, side, ray: createRay(), scan: 'idle', timer: i ? 3.7 : 1.5,
  }))
  const body = target('zhulong', 6, '烛龙', CORE_HP)
  body.ground = true
  return {
    kind: 'zhulong', stage: 'withdraw', age: 0, clock: 0, arrival: -1, impact: false, impactAt: -1, fallBurst: 0,
    units, body, beasts, emitters, nodes: [...beasts, ...emitters], selected: -1, exposed: -1, tracking: -1,
    remaining: 6, live: 4, active: 0, phase: 1, skill: null, alert: '', alertUntil: -1, ripple: -1, rippleX: 0, broken: -1,
    mouth: {}, back: {}, ray: createRay(), action: 'rest', period: 6, left: 6, charge: 0, glow: 0, aim: 0,
    cover: -1, blocked: false, interceptions: 0, interrupts: 0, silo: 2.8, round: 0, turn: 0, series: 0,
    wave: -1, waveHits: 0, wavePassed: false, beams: 0, beamHits: 0, sweepHits: 0, salvos: 0, smokeAt: 0,
  }
}

function trackBeast(b, j, groundAt, dt) {
  const u = Math.sin(b.phi), v = Math.cos(b.phi)
  const old = b.j.z
  b.j.x = j.x + u * b.radius
  b.j.y = j.y - v * b.radius
  b.j.z = groundAt(b.j.x, b.j.y) + BEAST_Z
  b.j.vx = v * b.speed
  b.j.vy = u * b.speed
  b.j.yaw = b.phi + Math.sign(b.speed) * Math.PI / 2
  b.vz = dt ? clamp((b.j.z - old) / dt, -12, 12) : 0
}

function placeParts(c) {
  mount(c.body, c.mouth, 0, 53, 49)
  mount(c.body, c.back, 0, -21, 38)
  for (const g of c.emitters) mount(c.body, g.j, g.side * EMITTER_X, -2, EMITTER_Z)
}

export function startDragon(c, ctx) {
  const me = ctx.player.j, j = c.body.j
  ctx.sound?.('stomp')
  j.yaw = me.yaw + Math.PI
  j.x = me.x + Math.sin(me.yaw) * 1010
  j.y = me.y - Math.cos(me.yaw) * 1010
  j.z = ctx.groundAt(j.x, j.y) + CORE_Z
  c.base = j.z
  c.units = [...c.nodes, c.body]
  for (const u of c.units) u.state = 0
  for (const b of c.beasts) {
    b.phi = j.yaw + b.slot * Math.PI * 0.5 - 0.24
    trackBeast(b, j, ctx.groundAt, 0)
  }
  placeParts(c)
  c.age = c.arrival = 0
  c.stage = 'siege'
  c.skill = ctx.dragonSkill ?? tactics[ctx.difficulty]
}

function collapse(c, ctx) {
  if (c.age >= FALL_TIME) {
    c.stage = 'victory'
    return
  }
  const j = c.body.j
  const t = clamp((c.age - 1.2) / 3, 0, 1)
  j.z = c.base - t * t * 51
  j.pitch = -1.4 * t * t
  j.roll = t * 0.19
  c.fallBurst -= ctx.dt
  if (c.fallBurst <= 0 && !c.impact) {
    const u = c.age * 17
    ctx.blast(j.x + Math.sin(u) * 41, j.y + Math.cos(u) * 37, j.z + 23 * Math.cos(u * 2), 1.4 + 2 * t, 'blast')
    c.fallBurst = 0.14
  }
  if (t < 1 || c.impact) return
  c.impact = true
  c.impactAt = c.age
  for (let i = 0; i < 9; i++) {
    const x = j.x + Math.sin(i * 0.7) * 53, y = j.y + Math.cos(i * 0.7) * 53
    ctx.blast(x, y, ctx.groundAt(x, y) + 8, 6, 'blast')
  }
  ctx.sound('victory')
}

function navigate(c, ctx) {
  const { body, action, age } = c
  const { dt, groundAt } = ctx
  const j = body.j, me = ctx.player.j
  if (action !== 'lock' && action !== 'beam' && action !== 'track') {
    const bearing = Math.atan2(me.x - j.x, j.y - me.y)
    j.yawRate = clamp(wrapAngle(bearing - j.yaw) * 2.4, -0.72, 0.72)
    j.yaw += dt * j.yawRate
    c.aim *= Math.exp(-dt * 4)
  } else j.yawRate = 0
  j.z = groundAt(j.x, j.y) + CORE_Z
  placeParts(c)
  for (const b of c.beasts) {
    if (b.state) continue
    if ((action === 'track' || action === 'lock') && c.cover === b.slot) {
      b.j.vx = b.j.vy = b.vz = 0
      continue
    }
    b.phi += dt * b.speed / b.radius
    trackBeast(b, j, groundAt, dt)
  }
  if (age < c.smokeAt) return
  c.smokeAt = age + 0.14
  for (const g of c.emitters) if (!g.hp) ctx.smoke(g.j.x, g.j.y, g.j.z, 4, 0, 0, 2, 2.4, 2)
  if (c.action === 'vent') for (const side of [-1, 1]) {
    ctx.smoke(j.x + side * 29 * Math.cos(j.yaw), j.y + side * 29 * Math.sin(j.yaw), j.z + 7, 5, 0, 0, 6, 1.35, 1)
  }
}

export function stepDragon(c, ctx) {
  if (c.stage === 'fall') return collapse(c, ctx)
  if (c.stage !== 'siege') return
  c.skill = ctx.dragonSkill ?? tactics[ctx.difficulty]
  navigate(c, ctx)
  armament(c, ctx)
}

export function cycleTarget(c) {
  if (c.stage !== 'siege') return
  for (let i = c.selected + 1; i < c.units.length; i++) {
    if (c.units[i].state) continue
    c.selected = i
    return
  }
  c.selected = -1
}

export function damageDragon(c, unit, amount, source, ctx) {
  if (unit.state || c.stage !== 'siege' || amount <= 0 || source === 'lightning' || source === 'collision') return
  const { j } = unit
  const main = unit === c.body
  const base = amount < 99 ? amount : source === 'missile' ? MISSILE_DAMAGE : MISSILE_DAMAGE / 2
  const closed = main && c.action !== 'vent'
  const loss = closed ? base * SHELL : base
  unit.hp = Math.max(0, Math.round((unit.hp - loss) * 10) / 10)
  unit.hitAt = ctx.time
  if (amount >= 99 || source === 'counter') ctx.blast(j.x, j.y, j.z, 1.5, 'blast')
  if (main && unit.hp) {
    const phase = unit.hp <= CORE_HP * 0.3 ? 3 : unit.hp <= CORE_HP * 0.65 ? 2 : 1
    if (phase > c.phase) {
      c.phase = phase
      alert(c, phase === 2 ? '肩炮启动 · 可单独摧毁' : '主炮失稳 · 蓄力时攻击核心可打断', 3.5)
      ctx.sound('sector')
    }
    if (phase === 3 && (c.action === 'track' || c.action === 'lock')) {
      c.charge += base
      if (c.charge >= INTERRUPT) openCore(c, ctx, 'interrupted')
    }
    if (c.action !== 'vent') c.ripple = c.clock
  }
  if (unit.hp) {
    ctx.soundAt('confirm', j.x, j.y, j.z)
    return
  }
  unit.state = 2
  ctx.blast(j.x, j.y, j.z, 2.7, 'kill')
  if (main) {
    c.age = 0
    c.stage = 'fall'
    c.glow = 0
    c.action = 'down'
    for (const n of c.nodes) n.state = 2
    ctx.score.objective(CARRIER_POINTS)
    ctx.sound('collapse')
    return
  }
  c.remaining--
  if (unit.type === 'beast') c.live--
  if (unit.slot === c.selected) c.selected = -1
  if (c.tracking === unit.slot) {
    c.tracking = -1
    c.silo = c.skill.interval
  }
  c.broken = unit.slot
  alert(c, unit.label + ' 已摧毁', 1.8)
  ctx.score.objective(unit.type === 'beast' ? 450 : 350)
  ctx.sound('sector')
}

export function dragonReport(c) {
  return {
    kind: c.kind, stage: c.stage, age: c.age, phase: c.phase, hp: c.body.hp, hpMax: CORE_HP,
    action: c.action, left: Math.max(0, c.left), period: c.period, charge: c.charge, interrupt: INTERRUPT,
    cover: c.cover, exposed: c.exposed, selected: c.selected, tracking: c.tracking, salvoIn: c.silo,
    active: c.live, remaining: c.remaining, launchers: c.live, guns: c.remaining - c.live,
    shield: c.action !== 'vent', interceptions: c.interceptions, interrupts: c.interrupts, beams: c.beams,
    wave: c.wave, safeHeight: c.skill?.ceiling ?? 0, waveHits: c.waveHits, wavePassed: c.wavePassed,
    beamHits: c.beamHits, sweepHits: c.sweepHits, salvos: c.salvos, scan: c.emitters.some(g => !g.state && g.scan === 'warn'),
    nodes: c.nodes.map(n => ({
      hp: n.hp, hpMax: n.hpMax, fired: n.fired, launched: n.launched, active: n.hp > 0, vulnerable: !n.state,
    })),
    samShots: c.beasts.reduce((n, unit) => n + unit.launched, c.body.launched),
  }
}
