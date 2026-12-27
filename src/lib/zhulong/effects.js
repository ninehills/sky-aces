import { pack } from '../palette.js'
import { clamp } from '../eject/math.js'
import { axes } from '../eject/kinematics.js'
import { builder } from '../carrier/mesh.js'
import { pointOnArc } from './bombs.js'

const ink = pack(12, 21, 38), pearl = pack(255, 251, 211)
const gold = pack(255, 185, 44), orange = pack(255, 106, 26), jade = pack(75, 255, 192)
const violet = pack(213, 110, 255), grey = pack(156, 183, 193)
const front = -1e8
const turn = Math.PI * 2

function barrel() {
  const { ring, bridge, face, finish } = builder()
  const rear = ring(0,0,0,1,8,true), forward = ring(0,1,0,1,8,true)
  bridge(rear, forward, [23,20,16,20])
  face(20, ...forward)
  return finish()
}
const sweep = barrel()

export function shoulderBeam(frame, raster, ray, firing, clock) {
  const { fx, fy, fz, length } = ray
  if (!length) return
  const radius = 5
  if (firing) {
    const pose = axes({ yaw: Math.atan2(fx,-fy), pitch: Math.asin(fz), roll: clock * 4, stunt: -1 })
    const r = radius * (0.74 + Math.sin(clock * 41) * 0.08)
    pose.rx *= r
    pose.ry *= r
    pose.rz *= r
    pose.fx = fx * length
    pose.fy = fy * length
    pose.fz = fz * length
    pose.ux *= r
    pose.uy *= r
    pose.uz *= r
    raster.model(sweep, ray, pose, 1, false, false)
  }
  let px = 0, py = 0, dist = 0, prev = false
  const segments = Math.ceil(length / (firing ? 12 : 22))
  for (let k = 0; k <= segments; k++) {
    const d = length * k / segments
    const v = frame.project(ray.x + fx*d, ray.y + fy*d, ray.z + fz*d)
    if (!v) { prev = false; continue }
    if (firing) {
      if (v.scale < 4 && v.x > -96 && v.x < frame.W+96 && v.y > -96 && v.y < frame.H+96) {
        frame.ball(v.x, v.y, clamp(radius*v.scale*1.65, 1.5, 66), violet, v.distance-radius, 76, false)
      }
    } else if (prev && (k + Math.floor(clock*8)) % 3 !== 2) {
      const z = (dist + v.distance) * 0.5
      frame.thread(px,py+1,v.x,v.y+1,ink,z,140)
      frame.thread(px,py,v.x,v.y,violet,z,250)
    }
    prev = true
    px = v.x
    py = v.y
    dist = v.distance
  }
}

function circle(frame, x, y, radius, height, color, alpha, count, dash, overlay) {
  let px = 0, py = 0, dist = 0, prev = false
  for (let k = 0; k <= count; k++) {
    const t = turn * k / count
    const xx = x + radius * Math.cos(t), yy = y + radius * Math.sin(t)
    const v = frame.project(xx, yy, height(xx, yy))
    if (!v) { prev = false; continue }
    if (prev && (!dash || k % dash !== 0)) {
      const z = overlay ? front : (dist + v.distance) / 2 - 3
      if (overlay) frame.thread(px, py+1, v.x, v.y+1, ink, z, alpha)
      frame.thread(px, py, v.x, v.y, color, z, alpha)
    }
    px = v.x
    py = v.y
    dist = v.distance
    prev = true
  }
}

export function charge(frame, pos, energy, clock, exposed) {
  const p = frame.project(pos.x, pos.y, pos.z)
  if (!p) return
  const d = p.distance - 12
  const power = energy * (1 + 0.11 * Math.cos(28*clock))
  const r = clamp(p.scale * (4 + 11 * power), 1.2, 72)
  frame.ball(p.x,p.y,r*1.8,exposed ? jade : orange,d,84,true)
  frame.ball(p.x,p.y,r,exposed ? jade : gold,d,230,false)
  frame.ball(p.x,p.y,0.52*r,pearl,d-1,256,false)
  if (energy < 0.24) return
  for (let i = 0; i < 12; i++) {
    const t = turn * i / 12 + clock * 2
    const gap = r * (1 + 2.5 * (1 - (clock*1.8 + i * 0.33) % 1))
    const x = Math.round(p.x + Math.cos(t)*gap), y = Math.round(p.y + Math.sin(t)*gap)
    frame.box(x-1,y-1,x+1,y+1,i%3 ? pearl : gold,d-1)
  }
}

export function drawBombs(frame, bay) {
  for (const b of bay.airborne) {
    pointOnArc(b, b.age, b.position)
    const screen = frame.screenPoint(b.position)
    if (!screen) continue
    const { x, y, scale, distance } = screen
    const r = clamp(scale * 1.45, 1, 5)
    const prev = pointOnArc(b, Math.max(0,b.age-0.14), b.position)
    const v = frame.project(prev.x, prev.y, prev.z)
    if (v) {
      frame.thread(v.x,v.y,x,y,grey,distance,174)
      frame.thread(v.x+1,v.y,x+1,y,pearl,distance,178)
    }
    frame.ball(x,y,r+1.1,ink,distance,256,false)
    frame.ball(x,y,r,gold,distance-1,256,false)
    frame.box(Math.floor(x),Math.floor(y)-1,Math.floor(x)+1,Math.floor(y)+1,pearl,distance-2)
  }
}

export function drawImpact(frame, bay, marker, groundAt) {
  const { x, y, z, slot, radius } = marker
  const on = !bay.remaining
  const color = !on ? grey : slot < 0 ? gold : jade
  const strength = on ? 256 : 125
  const slopeX = clamp((groundAt(x+radius,y)-groundAt(x-radius,y))/(2*radius),-0.2,0.2)
  const slopeY = clamp((groundAt(x,y+radius)-groundAt(x,y-radius))/(2*radius),-0.2,0.2)
  const elevation = (a,b) => z + (a-x)*slopeX + (b-y)*slopeY + 2.5
  circle(frame,x,y,radius,elevation,color,strength,64,on ? 0 : 4,true)
  if (on) circle(frame,x,y,radius*0.93,elevation,slot < 0 ? pearl : jade,230,64,4,true)
  for (let i = 0; i < 4; i++) {
    const dx = Math.sin(i * Math.PI/2), dy = Math.cos(i * Math.PI/2)
    const xx = x+dx*radius, yy = y+dy*radius
    const p = frame.project(xx, yy, elevation(xx,yy))
    if (!p) continue
    frame.ball(p.x,p.y,3.3,ink,front,strength,false)
    frame.ball(p.x,p.y,2,color,front,strength,false)
  }
  for (const { hit } of bay.arcs) {
    const v = frame.project(hit.x,hit.y,hit.z+2.5)
    if (!v) continue
    const cx = Math.round(v.x), cy = Math.round(v.y)
    frame.box(cx-2,cy-2,cx+2,cy+2,ink,front)
    frame.box(cx-1,cy-1,cx+1,cy+1,color,front)
  }
  const p = frame.project(x,y,z+2.5)
  if (!p) return
  for (const s of [-1,1]) {
    frame.thread(p.x+s*4,p.y,p.x+s*10,p.y,color,front,strength)
    frame.thread(p.x,p.y+s*4,p.x,p.y+s*8,color,front,strength)
  }
}
