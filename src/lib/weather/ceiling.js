import { clamp } from '../eject/math.js'
import { blend } from '../eject/pixels.js'
import { pack } from '../palette.js'
import { vaporField } from './vapor.js'

const sample = (x, y) => vaporField[((Math.floor(y) & 255) << 8) | (Math.floor(x) & 255)]
const ease = t => t < 0 ? 0 : t > 1 ? 1 : t * t * (3 - 2 * t)

export function overDeck(air, height) {
  return ease((height - air.ceiling + 42) / 82)
}

export function sunlightAt(air, height) {
  return air.direct + (1 - air.direct) * overDeck(air, height)
}

function buildDeck() {
  const field = new Uint8Array(512 * 512)
  for (let i = 0; i < field.length; i++) {
    const x = (i & 511) * 0.5
    const y = (i >> 9) * 0.5
    const u = x + (sample(y + 117, 2 * x) - 128) * 0.125
    const v = y + (sample(2 * y, x + 94) - 128) * 0.105
    const broad = sample(u, v)
    const mid = sample(u * 2 - v + 31, v * 2 + u)
    const small = sample(u * 5 + v * 3, v * 5 - u * 3)
    const grain = sample(15 * x, 15 * y)
    field[i] = clamp(Math.round(broad * 0.68 + mid * 0.33 + small * 0.18 + grain * 0.07 - 33), 0, 255)
  }
  return field
}

export const deckField = buildDeck()

export function deckNoise(x, y) {
  return deckField[((Math.floor(y * 2) & 511) << 9) | (Math.floor(x * 2) & 511)] / 255
}

export function deckOpacity(mass, cover) {
  return 0.89 * ease((cover - 0.42) / 0.45) * ease((mass + cover * 0.36 - 0.6) / 0.25)
}

export function overheadLight(frame, air, sunlight, palette, sky, x, y, limit, near, color) {
  const { vQ, vTan, vS, vCx, vCy, cam, vCos, vSin } = frame
  const up = (vCy - y) / vS
  const slope = up * vQ - vTan
  if (Math.abs(slope) < 0.0001 || (slope > 0 && limit > 50000)) return color
  const depth = (air.ceiling - cam.alt - up) / slope
  if (depth >= limit || depth <= near) return color
  const side = (x - vCx) / vS * (1 + vQ * depth)
  const u = (cam.x + side * vCos - depth * vSin - air.x) * 0.125
  const v = (cam.y - side * vSin - depth * vCos - air.y) * 0.125
  const mass = deckNoise(u, v)
  const opacity = deckOpacity(mass, air.deck) * ease((depth - near) / 64) * ease((limit - depth) / 40)
  if (opacity <= 0) return color
  const edge = mass - deckNoise(u - 4 * sunlight.sunX, v - 4 * sunlight.sunY)
  const tone = clamp(Math.round(2 + (mass - 0.5) * 5 + edge * 6), 0, 4)
  const top = slope < 0 ? palette[266 + tone] : sky
  const haze = slope < 0 ? Math.min(0.88, Math.max(0, depth - 400) / 2500) : 0
  return blend(color, blend(top, sunlight.haze, 256 * haze), opacity * 256)
}

export function skylight(air, night) {
  const storm = ease((air.shade - 0.42) / 0.56)
  const day = blend(pack(166, 181, 194), pack(95, 111, 132), storm * 256)
  return blend(day, pack(26, 35, 57), night * 256)
}

export function ceilingAt(frame, air, sky, color, side, up, night) {
  if (!air.deck || frame.vQ < 0.00001) return color
  const { cam, vSin, vCos, vQ, vTan } = frame
  const slope = up * vQ - vTan
  const altitude = air.ceiling - cam.alt
  const layer = air.deck * (1 - overDeck(air, cam.alt))
  if (layer <= 0) return color
  const level = ease((slope + 0.018) / 0.24)
  const base = blend(color, sky, 256 * air.shade * 0.89 * layer)
  if (level <= 0) return base
  const depth = Math.max(42, altitude - up) / Math.sqrt(0.0144 + slope * slope)
  const across = side * (1 + vQ * depth)
  const x = (cam.x + vCos * across - vSin * depth - air.x) * 0.125
  const y = (cam.y - vSin * across - vCos * depth - air.y) * 0.125
  const baseNoise = deckNoise(x, y)
  const detail = 1 - ease((depth - 36) / 286)
  const mass = detail > 0 ? baseNoise + detail * (0.44 * deckNoise(5 * x, 5 * y) +
    0.29 * deckNoise(14 * x - y, 14 * y + x) - 0.73 * baseNoise) : baseNoise
  const thick = mass + air.deck * 0.7
  const alpha = level * ease((thick - 0.75) / 0.16) * Math.min(1, layer * 1.45)
  const tone = Math.round((0.5 - mass) * 17 - level * 2.7 + (0.8 - air.shade) * 4)
  const brightness = tone * (1 - night * 0.68)
  const tint = pack(clamp((sky & 255) + brightness * 9, 0, 255),
    clamp(((sky >>> 8) & 255) + brightness * 9, 0, 255),
    clamp(((sky >>> 16) & 255) + brightness * 8, 0, 255))
  return blend(base, tint, Math.round(alpha * 252))
}
