export function createFrameClock() {
  let next = 0
  let last
  let rate = 0

  function frame(now, limit, force) {
    if (limit !== rate || force || last == null) {
      next = now
      rate = limit
    }
    if (limit > 0) {
      const span = 1000 / limit
      if (now + Math.min(0.8, span * 0.1) < next) return -1
      next += span
      if (now - next > span) next = now + span
    }
    const dt = last == null ? 0 : Math.max(0, Math.min(0.05, (now - last) / 1000))
    last = now
    return dt
  }

  function reset() {
    last = undefined
  }

  return { frame, reset }
}

export function simulate(scene, dt) {
  if (dt <= 0) return
  const steps = Math.max(1, Math.ceil(120 * dt - 0.03))
  const interval = dt / steps
  for (let i = 0; i < steps; i++) scene.step(interval)
}
