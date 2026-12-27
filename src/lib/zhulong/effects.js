import { pack } from '../palette.js'
import { clamp } from '../eject/math.js'
import { axes } from '../eject/kinematics.js'
import { builder } from '../carrier/mesh.js'
import { pointOnArc } from './bombs.js'
import { SHADOW_RADIUS } from './rules.js'

const ink = pack(12, 21, 38), pearl = pack(255, 251, 211), red = pack(255, 62, 37)
const gold = pack(255, 185, 44), orange = pack(255, 106, 26), jade = pack(75, 255, 192)
const violet = pack(213, 110, 255), pink = pack(255, 75, 141), grey = pack(156, 183, 193)
const front = -1e8
const turn = Math.PI * 2

function barrel(main) {
  const { ring, bridge, face, finish } = builder()
  const rear = ring(0,0,0,1,8,true), forward = ring(0,1,0,1,8,true)
  bridge(rear, forward, main ? [19,20,21,20] : [23,20,16,20])
  face(20, ...forward)
  return finish()
}
const beams = [barrel(false), barrel(true)]

export function beam(frame, raster, ray, main, firing, fixed, clock) {
  const { fx, fy, fz, length } = ray
  if (!length) return
  const radius = main ? 16 : 5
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
    raster.model(beams[Number(main)], ray, pose, 1, false, false)
  }
  const color = main ? fixed ? red : gold : violet
  let px = 0, py = 0, dist = 0, prev = false
  const segments = Math.ceil(length / (firing ? 12 : 22))
  for (let k = 0; k <= segments; k++) {
    const d = length * k / segments
    const v = frame.project(ray.x + fx*d, ray.y + fy*d, ray.z + fz*d)
    if (!v) { prev = false; continue }
    if (firing) {
      if (v.scale < 4 && v.x > -96 && v.x < frame.W+96 && v.y > -96 && v.y < frame.H+96) {
        frame.ball(v.x, v.y, clamp(radius*v.scale*1.65, 1.5, 66), main ? orange : violet, v.distance-radius, 76, false)
      }
    } else if (prev && (fixed || (k + Math.floor(clock*8)) % 3 !== 2)) {
      const z = (dist + v.distance) * 0.5
      frame.thread(px,py+1,v.x,v.y+1,ink,z,140)
      frame.thread(px,py,v.x,v.y,color,z,250)
      if (fixed && main) frame.thread(px,py-1,v.x,v.y-1,pearl,z,195)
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

export function barrier(frame, b, clock) {
  const { x, y, z } = b.j
  const radius = SHADOW_RADIUS * 0.87
  const rise = clock * 0.86 % 1
  circle(frame, x, y, radius, () => z - 12, jade, 210, 36, 0, false)
  circle(frame, x, y, radius - 3, () => z + 44 * rise - 12, jade, 185 * (1 - rise), 36, 4, false)
  for (let k = 0; k < 18; k++) {
    const angle = turn * k / 18 + clock * 0.41
    const h = (clock + k * 0.618) % 1
    const xx = x + radius * Math.cos(angle), yy = y + radius * Math.sin(angle)
    const v = frame.project(xx, yy, z - 11 + h * 58)
    if (v) frame.ball(v.x, v.y, clamp(v.scale * 1.6, 0.8, 3), jade, v.distance, 224 * (1 - h), false)
  }
}

export function pulse(frame, c, groundAt) {
  const { x, y } = c.body.j
  const n = Math.min(188, 32 + Math.floor(c.wave * 0.23))
  const h = c.skill.ceiling
  const top = (a,b) => groundAt(a,b) + h
  const foot = (a,b) => groundAt(a,b) + 4
  circle(frame,x,y,c.wave,top,pearl,256,n,0,false)
  circle(frame,x,y,c.wave,(a,b) => top(a,b) - 3,pink,235,n,0,false)
  circle(frame,x,y,c.wave,foot,orange,236,n,0,false)
  circle(frame,x,y,Math.max(0,c.wave - 22),foot,red,180,n,4,false)
  for (let k = 0; k < n; k++) {
    const angle = turn * k / n
    const u = Math.sin(angle), v = Math.cos(angle)
    const xx = x + c.wave*u, yy = y + c.wave*v
    const z = groundAt(xx, yy)
    const front = frame.project(xx, yy, z + h - 4)
    if (front) frame.ball(front.x,front.y,clamp(10*front.scale,1,28),pink,front.distance,78,true)
    const phase = (k*0.618 + c.clock*1.7) % 1
    const height = h * (1 - phase*phase)
    const w = frame.project(xx,yy,z + height)
    if (!w) continue
    const sx = w.x, sy = w.y, depth = w.distance
    const wide = 5 + phase * 20
    frame.ball(sx,sy,clamp(w.scale*2,1,4),k%3 ? pink : pearl,depth,220,false)
    const b = frame.project(xx - u*wide, yy - v*wide,z + height + h*0.07*phase)
    if (b) frame.thread(sx,sy,b.x,b.y,pink,depth,140)
    const dust = frame.project(xx - u*wide, yy - v*wide,z + 2 + 16*phase)
    if (dust) frame.ball(dust.x,dust.y,clamp(16*dust.scale,1,36),k%3 ? red : orange,dust.distance,99,true)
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
