export const MAX_ROWS = 4001

export function projectDepths(rows, frame, peak) {
  const { rowLo, rowHi, cam, vQ: q, vS: scale, vTan: tilt, vCy: cy } = frame
  const below = rowHi - cy
  const nearest = q > 0 ? -0.85 / q : -1e9
  const eye = q > 0 ? cam.alt + tilt / q : 1e9
  const dn = scale * tilt + q * below
  let v = eye > peak + 1 && dn > 1e-6 ? Math.max(nearest, (scale * (cam.alt - peak) - below) / dn - 2) : nearest
  const limit = 1500 + 3 * cam.alt
  const above = cy - rowLo + 2
  const end = scale * tilt > q * above ? Math.min(limit, (scale * cam.alt + above) / (scale * tilt - q * above)) : limit
  const rate = scale * (tilt + q * cam.alt)
  let n = 0
  for (;;) {
    const den = 1 + q * v
    const m = scale / den
    const i = n * 4
    rows[i] = v
    rows[i + 1] = m
    rows[i + 2] = cy - m * (tilt * v - cam.alt) + 1e-5
    rows[i + 3] = den / scale
    n++
    if (v >= end || n >= MAX_ROWS) return n
    v += Math.max(0.5, Math.min((den * den) / rate, (2.5 * den) / scale))
  }
}
