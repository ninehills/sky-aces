import { CORE_Z, BEAST_Z } from './rules.js'

export const SHADOW_WORDS = 52

export function groundShadows(out, c, dx, dy, light) {
  out[0] = 0
  if (c?.kind !== 'zhulong' || c.stage === 'withdraw' || c.impact) return
  const j = c.body.j, u = Math.sin(j.yaw), v = Math.cos(j.yaw)
  const sx = light.sunX, sy = light.sunY
  let offset = 4
  function cast(x, y, z, w, h) {
    out[offset++] = x + z*sx + dx
    out[offset++] = y + z*sy + dy
    out[offset++] = 1 / w
    out[offset++] = 1 / h
  }
  const height = Math.max(0, j.z - c.base + CORE_Z)
  cast(j.x, j.y, 3, 37, 32)
  cast(j.x, j.y, height*0.54, 39, 36)
  cast(j.x, j.y, height, 43, 39)
  cast(j.x + u*31, j.y - v*31, height*1.74, 25, 24)
  for (const side of [-1, 1]) {
    cast(j.x + side*v*48, j.y + side*u*48, height*1.35, 20, 20)
  }
  for (const d of [41, 69]) cast(j.x - u*d, j.y + v*d, height*0.64, 19, 18)
  for (const b of c.beasts) {
    if (!b.state) cast(b.j.x, b.j.y, BEAST_Z*0.65, 21, 22)
  }
  out[0] = offset / 4 - 1
}

export function shadowAt(shadows, gx, gy) {
  const end = 4 + shadows[0] * 4
  for (let k = 4; k < end; k += 4) {
    const dx = (gx - shadows[k]) * shadows[k+2]
    if (Math.abs(dx) > 1) continue
    const dy = (gy - shadows[k+1]) * shadows[k+3]
    if (dx*dx + dy*dy < 1) return 1
  }
  return 0
}
