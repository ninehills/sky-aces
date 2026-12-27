import { clamp } from '../eject/math.js'
import { firstContact } from './terrain.js'
import { BEAM_FLARE, BEAM_LENGTH, MUZZLE_RATIO, MUZZLE_OFFSET } from './rules.js'

export function createRay() {
  return { x: 0, y: 0, z: 0, fx: 0, fy: 0, fz: 0, length: 0, radius: 0, struck: false }
}

export function aimRay(ray, origin, yaw, pitch, offset, groundAt, range) {
  ray.fx = Math.sin(yaw) * Math.cos(pitch)
  ray.fy = -Math.cos(yaw) * Math.cos(pitch)
  ray.fz = Math.sin(pitch)
  ray.x = origin.x + ray.fx * offset
  ray.y = origin.y + ray.fy * offset
  ray.z = origin.z + ray.fz * offset
  ray.length = firstContact(groundAt, ray.x, ray.y, ray.z, ray.fx, ray.fy, ray.fz, 0, range)
}

export function aimCannon(c, ctx) {
  const me = ctx.player.j, { head, ray } = c
  const dx = me.x - head.x, dy = me.y - head.y
  c.aim = clamp(Math.atan2(me.z - head.z, Math.hypot(dx, dy)), -1.3, 1.38)
  ray.radius = c.skill.width / 2
  aimRay(ray, head, Math.atan2(dx, -dy), c.aim, MUZZLE_OFFSET, ctx.groundAt, BEAM_LENGTH)
}

export function radiusAt(ray, forward) {
  return ray.radius * (MUZZLE_RATIO + (1 - MUZZLE_RATIO) * clamp(forward / BEAM_FLARE, 0, 1))
}

export function touchesBeam(ray, plane, span) {
  const x = plane.x - ray.x, y = plane.y - ray.y, z = plane.z - ray.z
  const along = ray.fx * x + ray.fy * y + ray.fz * z
  if (!ray.length || along < -span || along > ray.length + span) return false
  const radial = Math.sqrt(Math.max(0, x*x + y*y + z*z - along*along))
  let closest = clamp(along, 0, ray.length)
  if (closest < BEAM_FLARE && radial > radiusAt(ray, closest)) {
    // 近炮口处沿锥面法线取最近点，使斜向擦过的机翼也与预警边界吻合。
    const slope = ray.radius * (1 - MUZZLE_RATIO) / BEAM_FLARE
    const projected = (along + slope * (radial - ray.radius * MUZZLE_RATIO)) / (1 + slope*slope)
    closest = clamp(projected, 0, Math.min(BEAM_FLARE, ray.length))
  }
  const side = Math.max(0, radial - radiusAt(ray, closest))
  return side*side + (along - closest)**2 <= span*span
}
