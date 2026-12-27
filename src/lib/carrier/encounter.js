import { createDragon, startDragon, stepDragon, damageDragon, cycleTarget, dragonReport } from '../zhulong/encounter.js'
import { makeJet } from '../eject/kinematics.js'
import { clamp, wrapAngle } from '../eject/math.js'
import { baseline } from '../perks.js'
import { newPilot } from '../ai/awareness.js'
import {
  NODES, NODE_ORDER, DRONE_LIMIT, DRONE_STOCK, NODE_HP, CARRIER_HP, NODE_POINTS, CARRIER_POINTS,
  MISSILE_DAMAGE, WITHDRAW_TIME, FALL_TIME, tactics, mount, chord,
} from './layout.js'
import { placeBattery, defend, stopBattery } from './defenses.js'
import { stepDrones } from './drones.js'

function target(type, slot, label, hp) {
  const j = makeJet(0, 0, 0, 0)
  return {
    type, label, slot, j, serial: -slot - 1, structure: type !== 'drone',
    rank: 0, victories: 0, leader: false, mods: baseline, tiers: {}, brain: newPilot(slot, false),
    state: 2, visual: 1, opacity: 1, hp, hpMax: hp, hitAt: -Infinity, incomingAt: -Infinity,
    atk: false, vz: 0, fired: 0, launched: 0, missiles: 0, turrets: [], lookAt: -1,
  }
}

export function createEncounter(foes, kind) {
  const units = foes.filter(f => !f.state)
  for (const f of units) {
    f.state = 3
    f.atk = false
  }
  if (kind === 'zhulong') return createDragon(units, target)
  const nodes = NODES.map((_, i) => ({
    ...target('node', i, '护盾节点 ' + (i + 1), NODE_HP),
    guns: [], launcher: { j: {}, lock: 0, cool: 0, target: null }, smoke: 0,
  }))
  const body = target('carrier', nodes.length, '空中母舰', CARRIER_HP)
  const drones = Array.from({ length: DRONE_LIMIT }, (_, n) => target('drone', n + nodes.length + 1, '无人机', 2))
  return {
    kind: 'carrier', stage: 'withdraw', arrival: -1, impactAt: -1, clock: 0, age: 0, nodes, drones, body, units, remaining: nodes.length,
    active: 0, deployed: 0, drop: 0.8, exposed: -1, tracking: -1, nextSite: 2, cool: 1.85, selected: -1,
    nextLaunch: 0, nextDrone: 3, droneLock: null, droneShots: 0, droneRounds: 0,
    alert: '', alertUntil: 0, ripple: -1, rippleX: 0, broken: -1, fallBurst: 0, impact: false, strike: {},
  }
}

function changeStage(carrier, stage) {
  carrier.stage = stage
  carrier.age = 0
}

export function startCarrier(carrier, me, ceiling) {
  const { body, nodes, drones } = carrier
  const j = body.j
  const yaw = me.yaw
  j.yaw = yaw + 0.17
  j.x = me.x + Math.sin(yaw) * 1040
  j.y = me.y - Math.cos(yaw) * 1040
  j.z = Math.max(156, Math.min(me.z + 64, ceiling - 20))
  carrier.altitude = j.z
  carrier.course = j.yaw
  body.state = 3
  carrier.exposed = carrier.selected = NODE_ORDER[0]
  nodes.forEach((node, i) => {
    node.state = i === carrier.exposed ? 0 : 3
    placeBattery(body, node, NODES[i])
  })
  carrier.units = [...nodes, body, ...drones]
  carrier.arrival = 0
  changeStage(carrier, 'shield')
}

function withdraw(carrier, ctx) {
  const { dt, player } = ctx
  for (const f of carrier.units) {
    const j = f.j
    const away = Math.atan2(j.x - player.j.x, player.j.y - j.y)
    j.yawRate = clamp(wrapAngle(away - j.yaw) * 2, -1.8, 1.8)
    j.yaw += dt * j.yawRate
    j.roll = j.yawRate * 0.44
    j.pitch = 0.27
    const velocity = 171 + 42 * carrier.age
    j.vx = Math.sin(j.yaw) * velocity
    j.vy = -Math.cos(j.yaw) * velocity
    j.x += j.vx * dt
    j.y += j.vy * dt
    j.z += 63 * dt
    f.opacity = Math.min(f.opacity, clamp((WITHDRAW_TIME - carrier.age) * 0.95, 0, 1))
  }
  if (carrier.age >= WITHDRAW_TIME && !ctx.player.state) {
    if (carrier.kind === 'zhulong') return startDragon(carrier, ctx)
    startCarrier(carrier, player.j, ctx.ceiling)
    ctx.sound('carrier')
  }
}

function navigate(carrier, ctx) {
  const { body, nodes, age } = carrier
  const { dt } = ctx
  const me = ctx.player.j, j = body.j
  const range = Math.hypot(me.x - j.x, me.y - j.y)
  if (range > 1640) carrier.course = Math.atan2(me.x - j.x, j.y - me.y)
  const bearing = carrier.course + 0.64 * Math.sin(age * 0.054)
  const k = carrier.remaining ? 1 : 0.58
  j.yawRate = clamp(wrapAngle(bearing - j.yaw), -0.066, 0.066) * k
  j.yaw += j.yawRate * dt
  j.vx = Math.sin(j.yaw) * 32 * k
  j.vy = -Math.cos(j.yaw) * 32 * k
  j.x += j.vx * dt
  j.y += j.vy * dt
  const cruise = Math.max(150, Math.min(carrier.altitude, me.z + 250)) + Math.sin(carrier.clock * 0.32) * 7
  body.vz = clamp(cruise - j.z, -16, 12)
  j.z += body.vz * dt
  for (let i = 0; i < nodes.length; i++) {
    const node = nodes[i]
    placeBattery(body, node, NODES[i])
    if (node.hp) continue
    node.smoke -= dt
    if (node.smoke <= 0) {
      node.smoke = 0.16
      const gun = node.guns[(Math.floor(carrier.clock * 6) + i) % node.guns.length]
      ctx.smoke(gun.j.x, gun.j.y, gun.j.z + 1, 4.6, -j.vx * 0.1, -j.vy * 0.1, 0.9, 2.8, 2)
    }
  }
}

function fall(carrier, ctx) {
  const { body, age } = carrier
  const j = body.j
  const t = Math.min(1, age / 4.2)
  if (carrier.impact) {
    if (age >= FALL_TIME) changeStage(carrier, 'victory')
    return
  }
  j.x += j.vx * ctx.dt
  j.y += j.vy * ctx.dt
  j.pitch = -0.58 * t * t
  j.roll = 0.08 * t + 0.56 * t ** 2
  const ground = ctx.groundAt(j.x, j.y)
  j.z = ground + 3 + Math.max(0, carrier.startHeight - ground - 3) * (1 - t * t)
  carrier.fallBurst -= ctx.dt
  if (carrier.fallBurst <= 0) {
    const n = Math.floor(age * 8)
    const x = Math.sin(n * 2.14) * 229
    const pt = mount(body, carrier.strike, x, chord(x) + Math.cos(n * 3.58) * 22, 13 - x * Math.sin(j.roll))
    ctx.blast(pt.x, pt.y, pt.z, 2 + t * 2, 'blast')
    carrier.fallBurst = 0.16
  }
  if (t < 1) return
  carrier.impact = true
  carrier.impactAt = age
  for (let k = -4; k <= 4; k++) {
    const p = mount(body, carrier.strike, k * 48, chord(k * 48), 0)
    ctx.blast(p.x, p.y, ctx.groundAt(p.x, p.y) + 2, 4.2 + 2.8 * Math.cos(k * 0.4), 'blast')
  }
  ctx.sound('victory')
}

export function stepEncounter(carrier, ctx) {
  carrier.clock += ctx.dt
  carrier.age += ctx.dt
  if (carrier.stage === 'withdraw') return withdraw(carrier, ctx)
  if (carrier.kind === 'zhulong') return stepDragon(carrier, ctx)
  if (carrier.stage === 'fall') return fall(carrier, ctx)
  if (carrier.stage === 'victory') return
  ctx.skill ??= tactics[ctx.difficulty]
  navigate(carrier, ctx)
  defend(carrier, ctx)
  stepDrones(carrier, ctx)
}

export function damageStructure(carrier, f, damage, source, ctx) {
  if (carrier.kind === 'zhulong') return damageDragon(carrier, f, damage, source, ctx)
  if (f !== carrier.body && f.slot !== carrier.exposed) return
  if (f === carrier.body && carrier.remaining) return
  if (f.state || damage <= 0 || source === 'lightning' || source === 'collision') return
  const { j } = f
  const loss = damage < 99 ? damage : source === 'missile' ? MISSILE_DAMAGE : MISSILE_DAMAGE / 2
  f.hp = Math.max(0, f.hp - loss)
  f.hitAt = ctx.time
  if (damage >= 99) ctx.blast(j.x, j.y, j.z, 1.45, 'blast')
  if (f.hp) {
    ctx.soundAt('confirm', j.x, j.y, j.z)
    return
  }
  f.state = 2
  ctx.blast(j.x, j.y, j.z, 2.2, 'kill')
  if (f === carrier.body) {
    changeStage(carrier, 'fall')
    carrier.startHeight = j.z
    for (const drone of carrier.drones) drone.state = 2
    carrier.active = 0
    carrier.droneLock = null
    ctx.score.objective(CARRIER_POINTS)
    ctx.sound('collapse')
    return
  }
  stopBattery(f)
  if (carrier.tracking === f.slot) carrier.tracking = -1
  carrier.broken = f.slot
  carrier.remaining--
  carrier.exposed = NODE_ORDER[NODE_ORDER.length - carrier.remaining] ?? -1
  if (carrier.selected >= 0) carrier.selected = carrier.exposed
  if (carrier.remaining) carrier.nodes[carrier.exposed].state = 0
  carrier.alertUntil = carrier.clock + 2.4
  carrier.alert = '节点 ' + (f.slot + 1) + ' 摧毁  ·  4 座炮塔、1 套防空导弹停火'
  ctx.score.objective(NODE_POINTS)
  if (carrier.remaining) {
    ctx.sound('sector')
    return
  }
  carrier.body.state = 0
  changeStage(carrier, 'exposed')
  carrier.alert = '护盾解除  ·  集中攻击舰体'
  carrier.alertUntil = carrier.clock + 3.4
  ctx.sound('breach')
}

export function selectNode(carrier) {
  if (carrier?.kind === 'zhulong') return cycleTarget(carrier)
  if (!carrier || carrier.stage !== 'shield') return -1
  carrier.selected = carrier.selected >= 0 ? -1 : carrier.exposed
  return carrier.selected
}

export function encounterReport(c) {
  if (c.kind === 'zhulong') return dragonReport(c)
  return {
    kind: 'carrier',
    droneShots: c.droneShots, droneRounds: c.droneRounds, stage: c.stage, age: c.age, exposed: c.exposed, active: c.active, deployed: c.deployed, stock: DRONE_STOCK - c.deployed,
    remaining: c.remaining, hp: c.body.hp, hpMax: c.body.hpMax, selected: c.selected,
    guns: c.remaining * 4, launchers: c.remaining, tracking: c.tracking, shield: c.remaining > 0,
    nodes: c.nodes.map(n => ({
      hp: n.hp, hpMax: n.hpMax, fired: n.fired, launched: n.launched, active: n.hp > 0, vulnerable: n.state === 0,
      tracking: n.launcher.lock, guns: n.guns.map(g => g.fired),
    })),
  }
}
