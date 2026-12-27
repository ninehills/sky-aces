import { pack } from '../palette.js'
import { clamp } from '../eject/math.js'
import { axes } from '../eject/kinematics.js'
import { carrierModels } from './mesh.js'
import { CHARGE } from './cinema.js'
import { ENGINES, NODES, aft, chord, thickness } from './layout.js'
import { createRaster } from './raster.js'

const amber = pack(255, 176, 35), exposed = pack(99, 255, 233)
const orange = pack(251, 81, 23), white = pack(255, 244, 156), copper = pack(178, 49, 22)
let models

export function place(p, origin, a, x, y, z) {
  p.x = origin.x + x * a.rx + y * a.fx + z * a.ux
  p.y = origin.y + x * a.ry + y * a.fy + z * a.uy
  p.z = origin.z + x * a.rz + y * a.fz + z * a.uz
  return p
}

function arc(frame, j, ax, x, y, z, width, length, height, phase, color, power) {
  let prev = false, px = 0, py = 0, dist = 0
  const p = {}
  const segments = width > 100 ? 48 : 16
  for (let k = 0; k <= segments; k++) {
    const t = Math.PI * 2 * k / segments
    const a = Math.cos(t), b = Math.sin(t)
    place(p, j, ax, x + width * a, y + length * b, z + height * b)
    const v = frame.project(p.x, p.y, p.z)
    if (!v) { prev = false; continue }
    if (prev && Math.sin(phase + t * 4) > -0.63) {
      const alpha = (0.77 + 0.23 * Math.sin(t * 3 - phase)) * power
      frame.thread(px, py, v.x, v.y, color, (v.distance + dist) / 2 - 2, alpha)
    }
    px = v.x
    py = v.y
    dist = v.distance
    prev = true
  }
}

export function flames(frame, j, t, strength) {
  const p = frame.project(j.x, j.y, j.z)
  if (!p) return
  const x = Math.round(p.x), y = Math.round(p.y)
  const r = clamp(Math.round(p.scale * strength), 1, 32), depth = p.distance - 8
  if (x + r*2 < 0 || x - r*2 >= frame.W || y < -r || y >= frame.H + r*5) return
  for (let n = -1; n <= 1; n++) {
    const flicker = Math.sin(Math.floor(t * 18) * 3.84 + n * 1.25)
    const px = x + n*r
    const top = Math.round(y - r * (n ? 1.5 : 3) - r * flicker * 0.9)
    frame.box(px-r, Math.min(top+r, y-r), px+r, y+r, copper, depth)
    frame.box(px-(r>>1), top, px+(r>>1)+1, y+1, orange, depth-1)
    frame.box(px-(r>>2), (top+y)>>1, px+(r>>2)+1, y+1, n ? amber : white, depth-2)
    frame.box(px, top-2, px+1, top-1, amber, depth)
  }
}

export function createCarrierRenderer() {
  let software
  const pivot = {}
  const moving = { stunt:-1, roll:0, pitch:0, yaw:0 }

  function draw(frame, carrier, air, sunlight, time) {
    if (carrier.stage === 'withdraw' || carrier.impact || air.obscured && carrier.stage !== 'fall') return
    const { body, nodes, arrival } = carrier
    const clock = carrier.clock + Math.max(0, arrival)
    const j = body.j, ax = axes(j)
    const center = frame.project(j.x,j.y,j.z)
    const show = center && center.scale * 448 + 20
    const range = Math.hypot(j.x - frame.cam.x, j.y - frame.cam.y)
    const near = range < 420
    const visible = near || center && center.x + show >= 0 && center.y + show >= 0 &&
      center.x - show < frame.W && center.y - show < frame.H && range < 4400
    if (!visible && !carrier.active) return
    models ??= carrierModels()
    const raster = frame.carrierBatch ?? (software ??= createRaster())
    raster.begin(frame, sunlight, air)
    const falling = carrier.stage === 'fall'
    if (visible) {
      raster.model(models.ship, j, ax, 1, false, true)
      for (const x of ENGINES) {
        place(pivot,j,ax,x,aft(x)-24,0)
        moving.yaw = j.yaw
        moving.pitch = j.pitch
        moving.roll = j.roll + Math.sign(x) * clock * (Math.abs(x) > 200 ? 11 : 8.8)
        raster.model(models.rotor,pivot,axes(moving), Math.abs(x) > 200 ? 0.75 : 1, falling, true)
      }
      if (!falling) for (const node of nodes) {
        const offline = !node.hp
        const h = thickness((node.j.x-j.x)*ax.rx + (node.j.y-j.y)*ax.ry)
        if (!offline) for (const side of [-1,1]) {
          place(pivot,node.j,ax,0,0,side*(h+5))
          raster.model(models.generator,pivot,ax,1,node.state === 3,node.state === 3)
        }
        for (const gun of node.guns) {
          moving.yaw = gun.yaw
          moving.pitch = offline ? -0.55 : gun.pitch
          moving.roll = gun.side < 0 ? Math.PI : 0
          raster.model(models.turret,gun.j,axes(moving),1,offline,true)
        }
      }
    }
    for (const drone of carrier.drones) {
      if (drone.state || drone.opacity < 0.15) continue
      raster.model(models.drone,drone.j,axes(drone.j),Math.min(1,0.55 + drone.ttl*0.55),false,false)
    }
    raster.flush(carrier, clock)
    if (!visible) return
    if (falling) {
      for (let i = 0; i < 11; i++) {
        const x = (i - 5) * 46
        if (carrier.age < Math.abs(x) * 0.004) continue
        place(pivot, j, ax, x, chord(x), thickness(x))
        const p = frame.project(pivot.x, pivot.y, pivot.z)
        if (!p) continue
        const r = p.scale * (12 + 5 * Math.sin(i * 35 + carrier.age * 17))
        for (let k = 6; k >= 0; k--) {
          const tail = k + (carrier.age * 8 + i * 0.4) % 1
          const col = k >= 4 ? pack(48, 41, 53) : k >= 2 ? copper : k ? orange : white
          frame.ball(p.x + Math.sin(i * 4 + tail) * tail * p.scale * 3, p.y - tail * 11 * p.scale,
            r * (0.65 + tail * 0.18), col, p.distance - 8, 256 - k * 24, true)
        }
      }
      return
    }
    for (const node of nodes) {
      if (arrival >= 0) {
        const t = arrival - CHARGE[node.slot]
        if (t >= 0 && t < 0.66) {
          const radius = 15 + 108 * t
          arc(frame,node.j,ax,0,0,thickness(NODES[node.slot])+7,radius,radius,0,clock*5,white,255*(1-t/0.66))
          const p = frame.project(node.j.x, node.j.y, node.j.z + 19)
          if (p) {
            const r = Math.max(1, (0.66-t) * p.scale * 17)
            frame.ball(p.x, p.y, r, white, p.distance-16, 255, true)
            frame.thread(p.x-r*5,p.y,p.x+r*5,p.y,white,p.distance-20,254)
            frame.thread(p.x,p.y-3*r,p.x,p.y+r,amber,p.distance-20,240)
          }
        }
        if (arrival < 5.8) continue
      }
      if (!node.hp) {
        const t = clock + node.slot * 0.8
        flames(frame,node.j,t,8)
        flames(frame,node.launcher.j,t+1,4)
        for (let i=0; i<node.guns.length; i++) flames(frame,node.guns[i].j,t+i*0.4,3.5)
        continue
      }
      if (!node.state) {
        const col = time - node.hitAt < 0.16 ? white : exposed
        arc(frame,node.j,ax,0,0,0,22,14,28,clock*3,col,232)
        arc(frame,node.j,ax,0,0,0,22,14,-28,-clock*3,col,232)
      }
      if (node.launcher.lock) flames(frame,node.launcher.j,clock,1.8+node.launcher.lock*3)
      for (const gun of node.guns) {
        if (!gun.flash) continue
        const p = frame.project(gun.j.x + 12*Math.sin(gun.yaw), gun.j.y - 12*Math.cos(gun.yaw), gun.j.z)
        if (!p) continue
        const x = Math.round(p.x), y = Math.round(p.y), r = clamp(Math.ceil(p.scale*4),1,14)
        frame.box(x-r, y-1, x+r+1, y+2, white, p.distance-4)
        frame.box(x-1, y-r, x+2, y+r+1, amber, p.distance-4)
      }
    }
  }
  return draw
}
