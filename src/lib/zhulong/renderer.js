import { axes } from '../eject/kinematics.js'
import { createRaster } from '../carrier/raster.js'
import { place, flames } from '../carrier/renderer.js'
import { dragonModels } from './mesh.js'
import { shoulderBeam, charge } from './effects.js'
import { drawCannon } from './laser-renderer.js'
import { HEAD_FORWARD, HEAD_HEIGHT, MUZZLE_OFFSET } from './rules.js'

let models

const pose = (yaw, pitch, roll) => axes({ yaw, pitch, roll, stunt: -1 })

function showBeasts(frame, raster, c, clock, pivot) {
  for (const beast of c.beasts) {
    if (beast.state || beast.visual < 0.06) continue
    const j = beast.j, a = axes(j)
    const t = clock * 6.4 + beast.slot
    const bob = Math.sin(t*2)*0.95
    place(pivot,j,a,0,0,bob)
    raster.model(models.beast,pivot,a,1,false,false)
    for (const x of [-1,1]) for (const y of [-1,1]) {
      const step = x*y
      place(pivot,j,a,x*13,y*11 + step*5*Math.sin(t),-5 + Math.max(0,step*Math.cos(t))*3)
      raster.model(models.paw,pivot,a,1,false,false)
    }
    if (c.tracking === beast.slot) charge(frame,place(pivot,j,a,0,0,15),0.31,clock,false)
  }
}

function showTail(raster, j, a, clock, pivot) {
  let yaw = j.yaw, pitch = j.pitch + 0.23
  place(pivot,j,a,0,-24,-20)
  for (let k = 0; k < 8; k++) {
    const size = 1.14 - k*0.105
    yaw += 0.24*Math.sin(clock*1.55 - k*0.33)
    pitch -= 0.05
    const segment = pose(yaw, pitch, 0)
    raster.model(models.tail, pivot, segment, size, false, false)
    place(pivot,pivot,segment,0,-21*size,0)
  }
}

function showBody(frame, raster, c, clock, pivot) {
  const j = c.body.j, a = axes(j)
  const falling = c.stage === 'fall'
  const arriving = c.arrival >= 0
  const vent = c.action === 'vent'
  const breathe = Math.sin(clock*2.9)
  const glow = arriving ? Math.max(0, Math.min(1, (clock-2.1)/2.1)) * 0.56 : c.glow
  const recoil = c.action === 'beam' ? Math.exp(-8*(c.period-c.left)) : 0
  showTail(raster,j,a,clock,pivot)
  for (const s of [-1,1]) {
    const step = arriving ? Math.max(0,1-clock/3) * Math.sin(clock*4) * s : 0
    place(pivot,j,a,20*s,step*11-5,-26+Math.max(0,step)*12)
    raster.model(models.foot,pivot,pose(j.yaw+s*0.21,j.pitch,j.roll),1,false,false)
  }
  raster.model(models.shell,j,a,1,false,false)
  raster.model(vent ? models.core : models.sealed,j,a,1,false,false)
  const aimed = c.action === 'track' || c.action === 'lock' || c.action === 'beam'
  const yaw = aimed ? Math.atan2(c.ray.fx,-c.ray.fy) : j.yaw
  const angle = j.pitch + c.aim + (falling || aimed ? 0 : breathe*0.018)
  const head = pose(yaw,angle,j.roll)
  place(pivot,j,a,0,HEAD_FORWARD - recoil*5,HEAD_HEIGHT + (aimed ? 0 : breathe))
  raster.model(models.head,pivot,head,1,false,false)
  raster.model(models.jaw,pivot,pose(yaw,angle-0.035-0.47*glow,j.roll),1,false,false)
  if (glow > 0.12) charge(frame,place(pivot,pivot,head,0,MUZZLE_OFFSET,0),glow,clock,false)
  if (vent) charge(frame,place(pivot,j,a,0,39,0),0.66,clock,true)
  for (const g of c.emitters) {
    const aiming = !g.state && g.scan !== 'idle'
    const ray = g.ray
    if (falling) place(pivot,j,a,g.side*58,-2,24)
    else Object.assign(pivot,{x:g.j.x,y:g.j.y,z:g.j.z})
    const turret = aiming ? pose(Math.atan2(ray.fx,-ray.fy),Math.asin(ray.fz),0) :
      pose(j.yaw+g.side*0.17,j.pitch+(g.hp ? 0.13 : -0.47),j.roll)
    raster.model(models.emitter,pivot,turret,1,!g.hp,false)
    if (!g.hp || falling) flames(frame,pivot,clock,6)
    if (aiming) shoulderBeam(frame,raster,ray,g.scan === 'sweep',clock)
  }
  if (falling) {
    for (let n = 0; n < 7; n++) {
      if (c.age < n*0.26) continue
      place(pivot,j,a,Math.sin(n*2.6)*21,16*Math.cos(n*3.8),-6+n*10)
      flames(frame,pivot,clock,9+n)
    }
  }
}

export function createDragonRenderer() {
  let software
  const pivot = {}
  return function draw(frame, c, air, sunlight) {
    if (c.stage === 'withdraw' || c.impact || air.obscured && c.stage !== 'fall') return
    models ??= dragonModels()
    const clock = c.arrival >= 0 ? c.arrival : c.clock
    const raster = frame.carrierBatch ?? (software ??= createRaster())
    raster.begin(frame, sunlight, air)
    showBeasts(frame,raster,c,clock,pivot)
    showBody(frame,raster,c,clock,pivot)
    if (c.action === 'track' || c.action === 'lock' || c.action === 'beam') {
      drawCannon(frame,raster,c,clock)
    }
    raster.flush(c,clock)
  }
}
