import { clamp, wrapAngle } from '../eject/math.js'
import { cannonIntercept, SHOT_LIFE } from '../gunnery.js'
import { GUN_OFFSETS, mount, chord, thickness } from './layout.js'

export function placeBattery(carrier, node, x) {
  const y = chord(x)
  const h = thickness(x)
  mount(carrier, node.j, x, y, 0)
  node.vz = carrier.vz
  for (let n = 0; n < GUN_OFFSETS.length; n++) {
    const [right, forward, side] = GUN_OFFSETS[n]
    const gun = node.guns[n] ??= {
      yaw: carrier.j.yaw + Math.atan2(right, forward), pitch: side * 0.13, side, flash: 0, fired: 0,
      remaining: 0, cool: n * 0.25, delay: ((node.slot * 3 + n) % 7) * 0.076, tracking: false, j: {},
    }
    mount(carrier, gun.j, x + right, y + forward, (h + 4) * side)
  }
  mount(carrier, node.launcher.j, x, y - 25, h + 4)
}

function nearest(origin, targets, side, range) {
  let best = null
  for (const f of targets) {
    const dz = f.j.z - origin.z
    if (dz * side < -37) continue
    const d = Math.hypot(f.j.x - origin.x, f.j.y - origin.y, dz)
    if (d >= range) continue
    best = f
    range = d
  }
  return best
}

function stepGun(gun, node, ctx) {
  const { dt, skill, targets, clouds, fire } = ctx
  const { j } = gun
  gun.cool -= dt
  gun.flash = Math.max(0, gun.flash - dt)
  const target = nearest(j, targets, gun.side, 455)
  if (!target) {
    gun.tracking = false
    return
  }
  const dx = target.j.x - j.x, dy = target.j.y - j.y, dz = target.j.z - j.z
  const lead = cannonIntercept(dx, dy, dz, target, 9)
  const x = dx + (lead.x - dx) * skill.lead
  const y = dy + (lead.y - dy) * skill.lead
  const z = dz + (lead.z - dz) * skill.lead
  const yaw = wrapAngle(Math.atan2(x, -y) - gun.yaw)
  const pitch = Math.atan2(z, Math.hypot(x, y)) - gun.pitch
  gun.yaw += clamp(yaw, -3 * dt, 3 * dt)
  gun.pitch += clamp(pitch, -2.4 * dt, 2.4 * dt)
  if (lead.flight > SHOT_LIFE || lead.flight < 0.08 || Math.abs(yaw) + Math.abs(pitch) > 0.08) return
  if (!gun.tracking) {
    gun.cool = Math.max(gun.cool, gun.delay * skill.flank)
    gun.tracking = true
  }
  if (gun.cool > 0) return
  if (!clouds.visible(j, target.j) || z * gun.side < -Math.hypot(x, y) * 0.235) return
  const fx = Math.sin(gun.yaw) * Math.cos(gun.pitch)
  const fy = -Math.cos(gun.yaw) * Math.cos(gun.pitch)
  const fz = Math.sin(gun.pitch)
  fire(j.x + fx * 9, j.y + fy * 9, j.z + fz * 9, fx, fy, fz, node.serial, skill.spread)
  gun.fired++
  gun.flash = 0.08
  node.atk = true
  node.fired++
  if (!gun.remaining) gun.remaining = skill.volley
  gun.cool = --gun.remaining ? 0.17 : skill.rest + 0.36 * Math.sin(gun.fired + node.slot)
}

function eligible(node, target, ctx) {
  if (!target || target.state || !node.hp || node.launcher.cool > 0) return false
  const { j } = node.launcher
  const d = Math.hypot(target.j.x - j.x, target.j.y - j.y, target.j.z - j.z)
  return d > 295 && d < ctx.skill.range && ctx.clouds.visible(j, target.j)
}

export function stopBattery(node) {
  node.atk = false
  node.launcher.lock = 0
  for (const gun of node.guns) {
    gun.tracking = false
    gun.remaining = 0
    gun.flash = 0
  }
}

export function defend(carrier, ctx) {
  const { nodes } = carrier
  const { dt, active, targets, launch, skill, sound } = ctx
  carrier.cool -= dt
  for (const node of nodes) {
    if (!node.hp) continue
    node.atk = false
    node.launcher.cool -= dt
    if (active) for (const gun of node.guns) stepGun(gun, node, ctx)
    else stopBattery(node)
  }
  const current = nodes[carrier.tracking]
  const target = targets[0]
  if (current) {
    const sam = current.launcher
    if (!active || sam.target !== target || !eligible(current, target, ctx)) {
      carrier.tracking = -1
      sam.lock = 0
      return
    }
    current.atk = true
    sam.lock = Math.min(1, sam.lock + dt / skill.warning)
    if (sam.lock < 1) return
    launch(current, sam.j, target)
    current.launched++
    sam.lock = 0
    sam.cool = skill.cycle
    carrier.tracking = -1
    carrier.cool = skill.missileGap - skill.warning
    return
  }
  if (!active || carrier.cool > 0 || carrier.droneLock || carrier.clock < carrier.nextLaunch) return
  for (let n = 0; n < nodes.length; n++) {
    const i = (carrier.nextSite + n) % nodes.length
    if (!eligible(nodes[i], target, ctx)) continue
    carrier.nextSite = (i + 2) % nodes.length
    carrier.tracking = i
    nodes[i].launcher.target = target
    if (target.slot === -1) sound('acquire')
    break
  }
}
