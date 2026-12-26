import { JET_W, JET_H, JET_L, JET_PIVOT_K, JET_PIVOT_Y, decodeJet } from './jet-model.js'
import { paintExhaust, nozzles } from './eject/exhaust.js'
import { scarMap } from './eject/condition.js'
import { shellOf, createVoxelPainter } from './voxel-sprite.js'
import { newPalette, paintPalette } from './palette.js'
import { byType, BARREL_LENGTH, newTurrets, turretMounts } from './aircraft.js'

function airframeShell(grid, w, h, depth, pivot) {
  const shell = shellOf(grid, w, h, depth, pivot)
  const cells = new Uint8Array(w * h)
  for (let i = 0; i < grid.length; i++) {
    if (grid[i]) cells[i % cells.length] = 1 + Math.min(2, (grid[i] - 1) >> 4)
  }
  shell.plan = { w, h, cells, pivot: pivot[1] }
  return shell
}

export function aircraftPlan(type) {
  return model(type).plan
}

function volume(width, length, bottom, top) {
  const height = top - bottom + 1
  const grid = new Uint8Array(width * length * height)
  const put = (x, y, z, color) => {
    const row = (length >> 1) - y
    const column = (width >> 1) + x
    grid[((z - bottom) * length + row) * width + column] = color
  }
  const oval = (x, y, z, rx, ry, rz, color) => {
    for (let a = -Math.floor(rx); a <= rx; a++) {
      for (let b = -Math.floor(ry); b <= ry; b++) {
        const h = 1 - (a / rx) ** 2 - (b / ry) ** 2
        if (h < 0) continue
        const edge = Math.floor(Math.sqrt(h) * rz)
        for (let c = -edge; c <= edge; c++) put(x + a, y + b, z + c, color)
      }
    }
  }
  const pivot = [0, length / 2, 0.5 - bottom]
  const shell = () => shellOf(grid, width, length, height, pivot)
  const airframe = () => airframeShell(grid, width, length, height, pivot)
  return { put, oval, shell, airframe }
}

export function fighterSlices() {
  const slices = decodeJet()
  const { x, y, z } = byType.fighter.gun
  const tip = Math.round(JET_PIVOT_K - y)
  for (const side of [-1, 1]) {
    const column = (JET_W - 1) / 2 + side * x
    for (let i = 0; i <= 12; i++) {
      const at = (tip + i) * JET_W + column
      slices[JET_PIVOT_Y + z][at] = i === 0 ? 1 : i === 1 || i === 5 ? 7 : i < 6 ? 3 : 5
      if (i < 5) continue
      slices[JET_PIVOT_Y + z - 1][at] = 2
      slices[JET_PIVOT_Y + z + 1][at] = i === 6 ? 20 : i === 5 ? 3 : 7
      if (i < 7) continue
      slices[JET_PIVOT_Y + z][at - side] = 6
      slices[JET_PIVOT_Y + z][at + side] = 3
    }
  }
  return slices
}

function standardFighter() {
  const grid = new Uint8Array(JET_W * JET_L * JET_H)
  fighterSlices().forEach((slice, layer) => grid.set(slice, layer * JET_W * JET_L))
  return airframeShell(grid, JET_W, JET_L, JET_H, [0, JET_PIVOT_K + 0.5, JET_PIVOT_Y + 0.5])
}

function interceptor() {
  const { put, oval, airframe } = volume(43, 77, -5, 13)
  for (const side of [-1, 1]) {
    for (let a = 4; a <= 20; a++) {
      const front = 10 - Math.floor((a - 4) * 1.12)
      const back = -15 + Math.floor((a - 4) / 5)
      for (let b = back; b <= front; b++) {
        let c = b === front ? 7 : b < back + 2 ? 4 : 5
        if (a === 10 || b === back + 3) c = 3
        if (a >= 18) c = b === front ? 21 : 19
        put(side * a, b, 0, c)
        if (a < 15) put(side * a, b, -1, 3)
      }
    }
    for (let a = 4; a <= 13; a++) {
      const front = -12 - a
      for (let b = -28; b <= front; b++) put(side * a, b, 1, a > 11 ? 19 : b === front ? 7 : 5)
    }
    for (let b = -25; b <= 13; b++) {
      for (let a = 1; a <= 7; a++) {
        const h = a === 7 ? 1 : 2
        for (let z = -h - 1; z <= h; z++) {
          let c = a === 7 || z < -1 ? 3 : z === 2 ? 6 : 5
          if (b > 10 && a > 1 && a < 7 && z < 2) c = 1
          if (b === 10 || b === -18 || b === -23) c = 4
          put(side * a, b, z, c)
        }
      }
    }
    for (let b = -28; b <= -24; b++) {
      oval(side * 4, b, -1, 3, 0.5, 3, b === -27 ? 4 : 2)
    }
    oval(side * 4, -28, -1, 2.2, 0.3, 2.2, 50)
    oval(side * 4, -28, -1, 1.25, 0.3, 1.25, 52)
    for (let z = 2; z <= 12; z++) {
      const a = side * (5 + Math.floor(z / 6))
      for (let b = -26; b <= -5 - Math.floor(z * 1.24); b++) {
        put(a, b, z, z >= 11 ? 20 : b <= -25 ? 3 : b === -21 && z >= 7 ? 8 : 5)
      }
    }
    for (let b = -9; b <= 2; b++) put(side * 11, b, -2, b === 2 ? 20 : 7)
  }
  for (let b = -24; b <= 32; b++) {
    const r = b <= 12 ? 3.6 : Math.max(0.66, (32 - b) * 0.21)
    oval(0, b, 0, r, 0.5, r, b >= 24 ? 2 : b === 23 ? 7 : 5)
    if (b < 10) put(0, b, 3, b % 7 ? 6 : 4)
  }
  const gun = byType.interceptor.gun
  for (let b = 24; b <= 32; b++) {
    oval(0, b, gun.z, 1.5, 0.5, 1, b === 30 ? 20 : b === 32 ? 3 : 5)
    put(0, b, gun.z - 1, 2)
  }
  for (let b = 33; b <= gun.y; b++) {
    put(0, b, gun.z, b === gun.y ? 1 : b === gun.y - 1 || b === 33 ? 7 : 3)
  }
  for (const b of [11, 17]) {
    oval(0, b, 3, 2.3, 3.1, 2.3, 2)
    oval(0, b, 4, 1.8, 2.5, 1.8, 35)
    for (let y = b - 1; y <= b + 1; y++) put(-1, y, 5, 37)
  }
  return airframe()
}

const nacelles = [-28, -13, 13, 28]

function bomber() {
  const { put, oval, airframe } = volume(99, 71, -9, 16)
  for (const side of [-1, 1]) {
    for (let a = 3; a <= 48; a++) {
      const front = 11 - Math.floor(a * 0.17)
      const back = -8 + Math.floor(a * 0.15)
      const z = Math.floor(a / 24)
      for (let b = back; b <= front; b++) {
        let c = b === front ? 7 : b === back ? 3 : b < back + 3 ? 4 : 5
        if (a % 9 === 0 || b === back + 3) c = 4
        if (a >= 44 || a === 41) c = 20
        put(a * side, b, z, c)
        if (a < 39 && b > back + 2) put(a * side, b, z - 1, 3)
        if (a < 28 && b > back + 5 && b < front - 1) put(a * side, b, z + 1, b > front - 4 ? 7 : 6)
      }
    }
    for (let a = 1; a <= 18; a++) {
      for (let b = -29; b <= -18 - Math.floor(a * 0.43); b++) {
        put(a * side, b, 1, a > 15 ? 20 : b === -29 ? 4 : 6)
      }
    }
  }
  for (const x of nacelles) {
    for (let y = -4; y <= 13; y++) {
      const radius = y < 2 ? 2.6 - (2 - y) * 0.24 : 3.2
      oval(x, y, 0, radius, 0.4, radius, y === 12 ? 19 : y > 10 ? 3 : 5)
    }
    oval(x, 13, 0, 2.5, 0.5, 2.5, 1)
    oval(x, 14, 0, 1.5, 0.5, 1.5, 7)
  }
  for (let y = -32; y <= 31; y++) {
    const radius = y < -8 ? 5.25 + (y + 8) * 0.15 : y > 21 ? 5.3 * Math.sqrt(1 - ((y - 21) / 11) ** 2) : 5.25
    const c = y >= 24 ? 35 : y === -14 || y === -16 ? 20 : y % 8 === 0 ? 4 : 5
    oval(0, y, 0, radius, 0.5, radius, c)
    if (y >= 24 && (y === 26 || y === 29)) oval(0, y, 0, radius, 0.5, radius, 3)
    if (y >= 24) put(0, y, Math.floor(radius), 7)
    if (y > -10 && y < 18 && y % 4 === 0) {
      for (const a of [-5, 5]) put(a, y, 2, 34)
    }
  }
  oval(0, 20, 4, 4.2, 5, 2, 34)
  for (let b = 17; b <= 24; b++) {
    put(0, b, 6, 6)
    if (b !== 20) for (const a of [-2, 2]) put(a, b, 5, 37)
  }
  for (let z = 2; z <= 15; z++) {
    for (let b = -31; b <= -11 - Math.round(z * 0.93); b++) {
      put(0, b, z, z >= 13 || b === -30 ? 20 : b === -29 ? 3 : 6)
    }
  }
  for (const { x, y, z, forward } of turretMounts) {
    if (forward && x) {
      oval(x, y - 3, z, 2.5, 5, 1.7, 5)
      oval(x, y - 3, z + 1, 1.5, 4, 1, 7)
    }
    oval(x, y, z, 2.6, 2.6, 2.4, 2)
    oval(x, y, z, 2, 2, 2.6, 4)
    put(x, y, z + 2, 19)
  }
  return airframe()
}

function barrel(firing) {
  const { put, oval, shell } = volume(5, 2 * BARREL_LENGTH + 9, -2, 2)
  for (let b = 1; b <= BARREL_LENGTH; b++) {
    if (b <= 3) oval(0, b, 0, 1.2, 0.5, 1, b === 3 ? 6 : 3)
    put(0, b, 0, b === BARREL_LENGTH ? 1 : b === BARREL_LENGTH - 1 ? 7 : 2)
  }
  if (firing) {
    oval(0, BARREL_LENGTH + 2, 0, 2, 2, 2, 51)
    oval(0, BARREL_LENGTH + 1, 0, 1, 2, 1, 53)
  }
  return shell()
}

function rotor() {
  const { put, shell } = volume(13, 1, -6, 6)
  for (let a = -6; a <= 6; a++) {
    if (a === 0) continue
    const color = Math.abs(a) === 6 ? 21 : 2
    put(a, 0, 0, color)
    put(0, 0, a, color)
  }
  put(0, 0, 0, 7)
  return shell()
}

function exhaust() {
  const { put, shell } = volume(5, 49, -2, 2)
  for (let b = 0; b <= 24; b++) {
    put(0, -b, 0, b < 6 ? 64 : b < 13 ? 65 : b < 20 ? 66 : 67)
    if (b >= 17) continue
    for (const side of [-1, 1]) {
      const edge = b < 5 ? 65 : b < 10 ? 66 : b < 14 ? 67 : 68
      put(side, -b, 0, edge)
      put(0, -b, side, edge)
      if (b < 7) {
        put(side, -b, 1, 67)
        put(side, -b, -1, 67)
      }
    }
  }
  return shell()
}

const builders = {
  fighter: standardFighter,
  interceptor,
  bomber,
  rotor,
  barrel: () => barrel(false),
  flash: () => barrel(true),
  exhaust,
}
const models = new Map()

function model(name) {
  if (!models.has(name)) {
    const geometry = builders[name]()
    if (geometry.plan) geometry.scars = scarMap(name, geometry.x, geometry.y)
    models.set(name, geometry)
  }
  return models.get(name)
}

export function composeAircraft(painter, type, pose, light, cx, cy, time, turrets, burn, grade) {
  const body = model(type)
  const scale = Math.max(Math.hypot(pose[0], pose[1]), Math.hypot(pose[3], pose[4]), Math.hypot(pose[6], pose[7]))
  painter.begin(cx, cy, (body.reach + Math.max(12, burn * 11)) * scale * 1.25)
  painter.add(body, pose, cx, cy, 0, light, -1e9, grade)
  const part = (name, a, b, h, transform) => {
    const offset = (i) => a * pose[i] + b * pose[i + 3] + h * pose[i + 6]
    const axes = new Float64Array(9)
    for (let i = 0; i < 3; i++) {
      const [r, f, u] = transform(pose[i], pose[i + 3], pose[i + 6])
      axes[i] = r
      axes[i + 3] = f
      axes[i + 6] = u
    }
    painter.add(model(name), axes, cx + offset(0), cy + offset(1), offset(2), light)
  }
  if (type !== 'bomber') {
    if (burn <= 0.01) return
    const [offset, back, z] = nozzles[type]
    for (const side of [-1, 1]) {
      const length = burn * (0.4 + 0.035 * Math.sin(35 * time + side * offset))
      part('exhaust', side * offset, back, z, (r, f, u) => [r, f * length, u])
    }
    return
  }
  for (const x of nacelles) {
    const angle = time * 33 + x
    const c = Math.cos(angle),
      s = Math.sin(angle)
    part('rotor', x, 15, 0, (r, f, u) => [r * c + u * s, f, u * c - r * s])
  }
  for (const { mount, yaw, pitch, flash } of turrets) {
    const c = Math.cos(yaw),
      s = Math.sin(yaw),
      cp = Math.cos(pitch),
      sp = Math.sin(pitch)
    part(flash > 0 ? 'flash' : 'barrel', mount.x, mount.y, mount.z, (r, f, u) => [
      r * c - f * s,
      (r * s + f * c) * cp + u * sp,
      u * cp - (r * s + f * c) * sp,
    ])
  }
}

export function aircraftIcon(type) {
  const width = 74,
    height = 52
  const pixels = new Uint32Array(width * height)
  const painter = createVoxelPainter()
  const scale = { fighter: 1.1, interceptor: 0.94, bomber: 0.73 }[type]
  const pose = [0.9, 0.32, -0.42, 0.44, -0.62, 0.72, 0, -0.85, -0.69].map((n) => n * scale)
  composeAircraft(painter, type, pose, [-0.5, 0.35, 1], width / 2, height / 2, 0.1, newTurrets(), 1, 0)
  const palettes = newPalette()
  paintPalette(palettes, byType[type].colors, { night: 0, dusk: 0, dawn: 0 })
  if (type !== 'bomber') paintExhaust(palettes, 0)
  painter.end(pixels, null, width, height, 0, palettes, 0xff160f0e, 3, null)
  return { width, height, data: new Uint8ClampedArray(pixels.buffer) }
}
