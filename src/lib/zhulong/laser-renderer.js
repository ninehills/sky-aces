import { pack } from '../palette.js'
import { builder } from '../carrier/mesh.js'
import { BEAM_FLARE, BEAM_LENGTH, MUZZLE_RATIO } from './rules.js'
import { radiusAt } from './beam.js'

const ink = pack(53, 20, 24), gold = pack(255, 208, 46), red = pack(255, 49, 30)
const hot = pack(255, 115, 30), white = pack(255, 252, 210)
const tau = Math.PI * 2

function section(start, cap) {
  const { ring, bridge, face, finish } = builder()
  const count = 24
  const colors = [20, 22, 19, 21, 18, 18, 18, 21, 19, 22, 20, 20]
  const end = ring(0,1,0,1,count,true)
  bridge(ring(0,0,0,start,count,true), end, colors)
  if (cap) {
    const mid = ring(0,1,0,0.84,count,true)
    const inner = ring(0,1,0,0.56,count,true)
    bridge(end, mid, [21])
    bridge(mid, inner, [19])
    face(20, ...inner)
  }
  return { ...finish(), laser: true }
}

const flare = section(MUZZLE_RATIO, false)
const shortFlares = new Map()
const shaft = section(1, true)

function orient(frame, ray) {
  const { cam, vQ, vSin, vCos, vTan } = frame
  const { fx, fy, fz } = ray
  const x = vSin + vQ * (cam.x - ray.x)
  const y = vCos + vQ * (cam.y - ray.y)
  const z = vTan + vQ * (cam.alt - ray.z)
  const rx = fy*z - fz*y, ry = fz*x - fx*z, rz = fx*y - fy*x
  const len = Math.hypot(rx, ry, rz)
  const k = 1 / (len || 1)
  const a = len > 1e-6 ? rx*k : vCos, b = len > 1e-6 ? ry*k : -vSin, c = len > 1e-6 ? rz*k : 0
  return { rx:a, ry:b, rz:c, ux:b*fz-c*fy, uy:c*fx-a*fz, uz:a*fy-b*fx, offset: vQ > 0 ? len / vQ : Infinity }
}

function project(frame, ray, axis, d, right, up) {
  return frame.project(
    ray.x + d*ray.fx + right*axis.rx + up*axis.ux,
    ray.y + d*ray.fy + right*axis.ry + up*axis.uy,
    ray.z + d*ray.fz + right*axis.rz + up*axis.uz,
  )
}

function rail(frame, ray, axis, side, fixed, clock) {
  const color = fixed ? red : gold
  const count = Math.ceil(ray.length / 16)
  let before = false, x, y, depth
  for (let i = 0; i <= count; i++) {
    const d = Math.min(ray.length, i*16)
    const v = project(frame, ray, axis, d, side*radiusAt(ray,d), 0)
    if (!v) { before = false; continue }
    const phase = i - Math.floor(clock*9)
    if (before && (side ? fixed || (phase & 3) < 2 : (phase & 3) === 0)) {
      const z = (depth+v.distance)/2
      const h = Math.abs(v.x-x) < Math.abs(v.y-y)
      const dx = Number(h), dy = Number(!h)
      if (side) frame.thread(x+dx,y+dy,v.x+dx,v.y+dy,ink,z,164)
      if (side && fixed) frame.thread(x-dx,y-dy,v.x-dx,v.y-dy,white,z,161)
      frame.thread(x,y,v.x,v.y,color,z,side ? 255 : 122)
    }
    x = v.x
    y = v.y
    depth = v.distance
    before = true
  }
}

function outline(frame, ray, axis, d, fixed) {
  const radius = radiusAt(ray,d)
  let x, y, depth, before = false
  for (let i = 0; i <= 32; i++) {
    const a = tau*i/32
    const v = project(frame,ray,axis,d,Math.cos(a)*radius,Math.sin(a)*radius)
    if (!v) { before = false; continue }
    if (before && (fixed || i % 2)) frame.thread(x,y,v.x,v.y,fixed ? red : gold,(depth+v.distance)/2, fixed ? 122 : 105)
    x = v.x
    y = v.y
    depth = v.distance
    before = true
  }
}

function muzzle(ray) {
  if (ray.length > BEAM_FLARE) return flare
  // 山体截断了扩散段。按 1/64 半径复用封口网格，限制显存占用。
  const ratio = Math.round(64 * radiusAt(ray, 0) / radiusAt(ray, ray.length))
  if (!shortFlares.has(ratio)) shortFlares.set(ratio, section(ratio / 64, true))
  return shortFlares.get(ratio)
}

function discharge(frame, raster, ray, axis, clock) {
  const { length, fx, fy, fz, radius } = ray
  const rise = Math.min(BEAM_FLARE,length)
  const span = radiusAt(ray,rise)
  const pose = {
    // 只有贴近光束轴线时才允许光束淡出，避免侧视时看穿整束激光。
    fadeDiameter: 2 * span * (span / Math.max(axis.offset, span)) ** 2,
    fx:fx*rise, fy:fy*rise, fz:fz*rise,
    rx:axis.rx*span, ry:axis.ry*span, rz:axis.rz*span,
    ux:axis.ux*span, uy:axis.uy*span, uz:axis.uz*span,
  }
  raster.model(muzzle(ray),ray,pose,1,false,false)
  if (length > rise) {
    const origin = { x:ray.x+fx*rise, y:ray.y+fy*rise, z:ray.z+fz*rise }
    pose.fx = fx*(length-rise)
    pose.fy = fy*(length-rise)
    pose.fz = fz*(length-rise)
    raster.model(shaft,origin,pose,1,false,false)
  }
  for (let i = 0; i < 52; i++) {
    const d = (clock*580 + i*BEAM_LENGTH/52) % BEAM_LENGTH
    if (d >= length) continue
    const side = i%2 ? 1 : -1
    const r = side*radiusAt(ray,d)*(1.01+0.08*Math.sin(13*i+clock*9))
    const p = project(frame,ray,axis,d,r,radius*0.06)
    if (!p) continue
    const x = p.x, y = p.y, z = p.distance
    const end = project(frame,ray,axis,Math.min(d+8+i%17,length),r,radius*0.06)
    if (end) frame.thread(x,y,end.x,end.y,i%3 ? hot : white,z,197)
  }
}

export function drawCannon(frame, raster, c, clock) {
  const { ray, action } = c
  if (!ray.length) return
  const axis = orient(frame,ray)
  if (action === 'beam') return discharge(frame,raster,ray,axis,clock)
  const fixed = action === 'lock'
  for (const side of [-1,0,1]) rail(frame,ray,axis,side,fixed,clock)
  for (let d = BEAM_FLARE; d < ray.length; d += 280) outline(frame,ray,axis,d,fixed)
  outline(frame,ray,axis,ray.length,fixed)
}
