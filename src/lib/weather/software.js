import { vaporTone } from './vapor.js'
import { GRID } from './field.js'
import { cloudPalette } from './palette.js'
import { bakeShadows, projectClouds } from './projection.js'
import { blend } from '../eject/pixels.js'
import { hash8, clamp } from '../eject/math.js'
import { pack } from '../palette.js'

const ease = v => v <= 0 ? 0 : v >= 1 ? 1 : v * v * (3 - 2 * v)
const spot = (x, y) => hash8(Math.floor(x) * 5731 + Math.floor(y) * 4013) / 255 - 0.5

function raster(frame, state, field) {
  const { air, sunlight, clouds } = state
  const { W, vQ: q, vS, vSin: s, vCos: c, vCx, vCy, vTan, vK, cam } = frame
  const across = -sunlight.sunX * c + sunlight.sunY * s
  const along = sunlight.sunX * s + sunlight.sunY * c
  const steep = q < 0.00001
  const mask = clouds.disturbed ? clouds.cuts : null
  const alpha = 255 * (1 - air.mist * 0.3)
  const inside = air.whiteout > 0.75
  const lead = 18 + 46 * vK
  const stride = inside || W > 600 ? 2 : 1

  projectClouds(frame, air, clouds, (x0, y0, x1, y1, dx, d, z, r, height, opacity, storm, id) => {
    const scale = r / height
    const layer = 1 + q * d
    const pixels = (x1 - x0) * (y1 - y0)
    const step = pixels > 15000 ? stride : 1
    const blue = storm > 0.44 ? 5 : 0
    for (let y = y0; y < y1; y += step) {
      const up = (vCy - y) / vS
      const offset = (up - z) * scale
      const slope = (up * q - vTan) * scale
      const floor = -offset / (Math.abs(slope) < 1e-5 ? 1e-5 : slope)
      const clip = steep ? up - 21 : -lead
      const ny = up * layer - z - vTan * d
      for (let x = x0; x < x1; x += step) {
        const side = (x - vCx) / vS
        const nx = side * layer - dx
        const u = side - dx, v = side * q
        const a = 1 + v * v + slope * slope
        const b = u * v - d + offset * slope
        const big = spot(nx / 8, ny / 4)
        const small = spot(nx / 3, ny / 1.6)
        const grit = spot(nx / 1.6, ny / 0.8)
        const broken = big * 0.16 + small * 0.095 + grit * 0.055
        const disc = b * b - a * (u * u + d * d + offset * offset - r * r * (1 + broken))
        if (disc <= 0) continue
        const root = Math.sqrt(disc)
        let first = Math.max(clip, (-b - root) / a)
        let last = (-b + root) / a
        if (slope > 0) first = Math.max(first, floor)
        else last = Math.min(last, floor)
        if (first >= last) continue
        const key = Math.floor(clamp(60000 - first * 8, 1, 65535)) * 65536
        const at = y * W + x
        if (field[at] >= key + 65536) continue
        const h = (offset + slope * first) / r
        const amount = ((u + v * first) * across + (first - d) * along) / r
        const light = h + 0.39 * amount + broken * 1.32
        let tone = h < 0.01 ? 0 : h < 0.08 || light < 0.11 ? 1 : light > 0.48 ? 3 : 2
        if (light > 0.87 || (h > 0.62 && root < 0.23 * r) || (h > 0.22 && root < 0.29 * r && big > -0.1)) tone = 4
        if (h < 0.18 && small > 0.2 && big < -0.05) tone = 2
        if (h > 0.25 && small > 0.31 && big > 0.08) tone = Math.min(4, tone + 1)
        if (!id && h < 0.36) tone = Math.min(tone, 1)
        let k = alpha * opacity
        if (mask && first < 360) {
          const width = side * (1 + first * q)
          const xw = cam.x + c * width - s * first + small * 2.72
          const yw = cam.y - s * width - c * first + grit * 2.72
          k *= 1 - clouds.wake(xw, yw) * ease((first - clip) / 24)
        }
        const code = key + Math.round(k) * 256 + tone + blue
        field[at] = Math.max(field[at], code)
        if (step === 1) continue
        if (x + 1 < x1) field[at + 1] = Math.max(field[at + 1], code)
        if (y + 1 < y1) {
          field[at + W] = Math.max(field[at + W], code)
          if (x + 1 < x1) field[at + W + 1] = Math.max(field[at + W + 1], code)
        }
      }
    }
  })
}

function tint(color, r, g, b, glow, x, y, z) {
  return pack((color & 255) * r + glow * x + 0.5, ((color >>> 8) & 255) * g + glow * y + 0.5,
    ((color >>> 16) & 255) * b + glow * z + 0.5)
}

export function createSoftwareSky() {
  const palette = new Uint32Array(336)
  const shadows = new Uint8Array(GRID * GRID * 2)
  const ink = new Uint32Array(16 * 16)
  const mist = new Uint8Array(1851)
  let field = new Uint32Array(0)
  let shadowRevision = -1
  let near, core, haze, vapor, dim, flash, inside, planeLight
  let width, center, size, overhead, light

  function radiance(x, y) {
    return light.intensity * (0.16 + 1.46 / (1 + ((x - light.x) ** 2 + (y - light.y) ** 2) * light.scale * 3))
  }

  function composite(code, color, distance, depth, vaporAt, glow) {
    if (distance > 0) {
      const veil = mist[Math.min(1850, distance | 0)]
      if (veil) color = blend(color, glow ? tint(haze, 1, 1, 1, glow, 54, 74, 135) : haze, veil)
    }
    const fog = core * ease((distance - 21) / 38)
    if (inside || fog) color = blend(color, vaporAt, Math.max(fog, clamp(distance * 0.017, 0, 0.96) * inside) * 256)
    if (!code) return color
    const ahead = (60000 - (code >>> 16)) * 0.125
    if (ahead > depth) return color
    const alpha = ((code >>> 8) & 255) * Math.min(1, (depth - ahead) * 0.032) * (1 - core)
    const row = clamp(Math.floor((ahead - 180) / 95), 0, 13)
    const cloud = ink[row * 16 + (code & 15)]
    const band = glow * (0.82 + (code & 15) * 0.027)
    return blend(color, band ? tint(cloud, 1, 1, 1, band, 143, 158, 245) : cloud, alpha)
  }

  function aircraft(at, color, d) {
    const clip = overhead ? (center - Math.floor(at / width)) / size - 21 : near
    const glow = flash ? radiance(at % width, Math.floor(at / width)) : 0
    const c = tint(color, planeLight, planeLight, planeLight, glow, 89, 117, 189)
    return composite(field[at], c, d - clip, d, glow ? tint(vapor, 1, 1, 1, glow, 123, 160, 244) : vapor, glow)
  }

  function paint(frame, state) {
    const { W, H, fb, zbuf, cam, vCx, vCy, vS, vQ, vTan, vSin: s, vCos: c, colLo, colHi, rowLo, rowHi, vK } = frame
    const { air, clouds, sunlight, world, time } = state
    if (field.length < W * H) field = new Uint32Array(W * H)
    field.fill(0, rowLo * W, rowHi * W)
    if (clouds.shapeRevision !== shadowRevision) {
      bakeShadows(shadows, clouds.clouds)
      shadowRevision = clouds.shapeRevision
    }
    raster(frame, state, field)
    dim = air.shade
    flash = air.flash
    light = air.light
    width = W
    center = vCy
    size = vS
    overhead = vQ < 0.00001
    const damp = clamp((325 - cam.alt) / 220, 0, 1)
    planeLight = 1 - dim * damp * 0.14
    const sky = blend(pack(140, 168, 199), pack(27, 40, 69), sunlight.night * 256)
    haze = blend(sunlight.haze, sky, (dim * 0.83 + 0.08) * 256)
    cloudPalette(palette, sunlight, dim)
    for (let j = 0; j < 14; j++) {
      for (let i = 0; i < 10; i++) {
        ink[j * 16 + i] = blend(palette[256 + i], haze, j * 16)
      }
    }
    near = -18 - 46 * vK
    inside = air.mist
    core = air.whiteout
    const middle = blend(palette[258], palette[263], air.convection * 187)
    const spread = 130 / frame.frameH
    vapor = blend(middle, haze, 77)
    for (let i = 0; i <= 1850; i++) mist[i] = Math.round((1 - Math.exp(-damp * air.fog * 0.0027 * i)) * 255)
    const weather = Math.round(dim * 0.76 * damp * 256)
    const { wet } = air
    const { matMap, nz } = world
    const wave = Math.floor(time * 7)
    const foam = tint(pack(156, 199, 214), 1, 1, 1, -sunlight.night, 101, 129, 139)
    for (let y = rowLo; y < rowHi; y++) {
      const up = (vCy - y) / vS
      const start = overhead ? up - 21 : near
      for (let x = colLo, at = y * W + x; x < colHi; x++, at++) {
        const depth = zbuf[at]
        const distance = depth - start
        const glow = flash ? radiance(x, y) : 0
        let cloudLight = glow ? tint(vapor, 1, 1, 1, glow, 123, 160, 244) : vapor
        if (core) {
          const tone = vaporTone((x - vCx) * spread, (y - vCy) * spread, air.motion)
          cloudLight = tint(cloudLight, 1, 1, 1, tone * core, 5.61, 6.12, 6.63)
        }
        if (core === 1) {
          fb[at] = cloudLight
          zbuf[at] = start + 58
          continue
        }
        let color = fb[at]
        if (depth > 50000) {
          color = blend(color, sky, weather)
          if (glow) color = tint(color, 1, 1, 1, glow, 79, 110, 176)
        } else {
          const scale = 1 + depth * vQ
          const side = (x - vCx) * scale / vS
          const px = cam.x + side * c - depth * s, py = cam.y - side * s - depth * c
          const z = cam.alt + up * scale - depth * vTan
          const sx = Math.round((px - air.x - sunlight.sunX * (128 - z)) / 8)
          const sy = Math.round((py - air.y - sunlight.sunY * (128 - z)) / 8)
          const index = ((sy & 255) * GRID + (sx & 255)) * 2
          const cover = shadows[index + 1] * 2 > z ? shadows[index] / 255 : 0
          const shade = Math.round(cover * 5) * 0.2 * (1 - 0.66 * dim)
          const glowGround = flash ? flash * (0.17 + (1.28 + wet * 0.54) /
            (1 + ((px - air.bolt.x) ** 2 + (py - air.bolt.y) ** 2) * 0.000099)) : 0
          color = tint(color, 1 - 0.32 * shade - 0.38 * dim, 1 - 0.265 * shade - 0.31 * dim,
            1 - 0.16 * shade - 0.19 * dim, glowGround * (0.72 + 0.28 * cover), 97, 122, 171)
          if (wet > 0.004 && distance < 1100) {
            const u = Math.floor(px), v = Math.floor(py)
            const m = matMap[(v & 2047) * 2048 + (u & 2047)]
            const ripple = nz[((v + wave) & 255) * 256 + (((u + wave) >> 1) & 255)]
            if (m < 4) {
              if (ripple >= 231 && nz[((v + wave) & 255) * 256 + ((u >> 3) & 255)] >= 130) color = blend(color, foam, wet * 123)
            } else {
              color = blend(color, 0xff000000, wet * 41)
              if (nz[((v >> 2) & 255) * 256 + ((u >> 3) & 255)] >= 151) {
                color = blend(color, sunlight.haze, (m >= 24 ? 113 : 32) * (0.43 + ripple * 0.0015) * wet)
              }
            }
          }
        }
        const code = field[at]
        const scene = composite(code, color, distance, depth, cloudLight, glow)
        fb[at] = core ? blend(scene, cloudLight, core * core * 256) : scene
        if (core > 0.96) zbuf[at] = Math.min(depth, start + 58)
        else if (((code >>> 8) & 255) >= 240) zbuf[at] = Math.min(depth, (60000 - (code >>> 16)) * 0.125 + 31)
      }
    }
  }
  return { paint, aircraft }
}
