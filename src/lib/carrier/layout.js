export const SPAN = 584
export const KEEL = 104
export const NODES = [-224, -114, 0, 114, 224]
const inner = NODES[3] / 2
const outer = (NODES[3] + NODES[4]) / 2
export const shieldBands = { inner, outer }
export function shieldZone(x) {
  return x < -outer ? 0 : x < -inner ? 1 : x < inner ? 2 : x < outer ? 3 : 4
}

export const NODE_ORDER = [0, 4, 1, 3, 2]
export const ENGINES = [-264, -170, -58, 58, 170, 264]
export const BAYS = [-194, 194, -85, 85]
export const DRONE_LIMIT = 10
export const DRONE_STOCK = 80
export const NODE_POINTS = 500
export const CARRIER_POINTS = 5000
export const NODE_HP = 56
export const CARRIER_HP = 276
export const MISSILE_DAMAGE = 10
export const WITHDRAW_TIME = 3.6
export const FALL_TIME = 5.6
export const SHIELD_RADIUS = 18
export const GUN_OFFSETS = [[-26, 12, 1], [26, 12, 1], [-25, -15, -1], [25, -15, -1]]
export const chord = x => 40 - Math.abs(x) * 0.36
export const thickness = x => 10 + Math.max(0, 6 - Math.abs(x) * 0.065)
export const aft = x => chord(x) - 48 + Math.abs(x) * 0.06
export const fore = x => chord(x) + 42 - Math.abs(x) * 0.065

export const tactics = {
  easy: {
    missileGap: 7.6, cycle: 25, warning: 1.8, range: 1190, volley: 2, rest: 3.8, lead: 0.75, spread: 1.45,
    droneGap: 12, droneWarning: 1.2, drop: 2.9, intercept: 2, speed: 106, turn: 1.25, attack: 2, recover: 3.8, gunnery: 0.64, flank: 0,
  },
  medium: {
    missileGap: 4.8, cycle: 15, warning: 1.3, range: 1380, volley: 3, rest: 3, lead: 0.97, spread: 0.86,
    droneGap: 8, droneWarning: 0.95, drop: 1.8, intercept: 4, speed: 126, turn: 1.75, attack: 4, recover: 2.38, gunnery: 0.93, flank: 0.55,
  },
  hard: {
    missileGap: 2.85, cycle: 10, warning: 0.9, range: 1600, volley: 4, rest: 1.82, lead: 1, spread: 0.44,
    droneGap: 5, droneWarning: 0.75, drop: 1.15, intercept: 7, speed: 147, turn: 2.32, attack: 5, recover: 1.68, gunnery: 1, flank: 1,
  },
}

export function mount(body, point, x, y, z) {
  const j = body.j
  const c = Math.cos(j.yaw), s = Math.sin(j.yaw)
  const dx = c * x + s * y, dy = s * x - c * y
  point.x = j.x + dx
  point.y = j.y + dy
  point.z = j.z + z
  point.yaw = j.yaw
  point.yawRate = j.yawRate
  point.vx = j.vx - dy * j.yawRate
  point.vy = j.vy + dx * j.yawRate
  return point
}

export function withinHull(x, y, z, margin) {
  const span = Math.abs(x)
  if (span > SPAN / 2 + margin) return false
  if (span < 40 + margin && y > -82 - margin && y < KEEL + margin && Math.abs(z) < 24 + margin) return true
  return Math.abs(z) < thickness(x) + margin && y > aft(x) - margin && y < fore(x) + margin
}

export function hullContact(body, jet, margin) {
  const dx = jet.x - body.x, dy = jet.y - body.y
  const c = Math.cos(body.yaw), s = Math.sin(body.yaw)
  return withinHull(dx * c + dy * s, dx * s - dy * c, jet.z - body.z, margin)
}
