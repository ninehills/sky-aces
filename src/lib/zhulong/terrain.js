import { PEAK } from '../eject/world-grid.js'

function descent(z, vz, gravity, height) {
  if (!gravity) return (height - z) / vz
  return (vz + Math.sqrt(vz * vz + 2 * gravity * (z - height))) / gravity
}

// 按高度图的格线推进，避免固定步长越过屋顶和山脊。
export function firstContact(groundAt, x, y, z, vx, vy, vz, gravity, limit) {
  if (!gravity && vz >= 0 && z > PEAK) return limit
  let t = z > PEAK ? descent(z, vz, gravity, PEAK) : 0
  if (t >= limit) return limit
  const sx = Math.sign(vx), sy = Math.sign(vy)
  let ix = Math.floor(x + vx * t), iy = Math.floor(y + vy * t)
  const dx = 1 / Math.abs(vx), dy = 1 / Math.abs(vy)
  let tx = vx ? (ix + (vx > 0 ? 1 : 0) - x) / vx : Infinity
  let ty = vy ? (iy + (vy > 0 ? 1 : 0) - y) / vy : Infinity
  let height = z + t * (vz - gravity * t * 0.5)
  while (t < limit) {
    const h = groundAt(ix, iy)
    if (height <= h) return Math.min(limit, t + 1e-9)
    t = Math.min(tx, ty, limit)
    height = z + t * (vz - gravity * t * 0.5)
    if (height <= h) return descent(z, vz, gravity, h)
    if (!gravity && vz > 0 && height > PEAK) break
    if (tx === t) { tx += dx; ix += sx }
    if (ty === t) { ty += dy; iy += sy }
  }
  return limit
}
