import { clamp } from './math.js'

export function createMagazine(capacity, unlimited) {
  let fraction = 1
  let reloadLeft = 0

  const load = () => capacity() ? reloadLeft : 0
  const limit = () => unlimited() ? 0 : capacity()
  const count = () => fraction && capacity() ? Math.max(1, Math.round(fraction * capacity())) : 0

  function refill() {
    fraction = 1
    reloadLeft = 0
  }

  function fire(duration) {
    if (!limit() || reloadLeft) return
    fraction = (count() - 1) / capacity()
    if (fraction > 0) return
    if (duration > 0) reloadLeft = duration
    else refill()
  }

  function step(dt) {
    if (!load()) return false
    reloadLeft -= dt
    if (reloadLeft > 0) return false
    refill()
    return true
  }

  function progress(duration) {
    return load() ? clamp(1 - reloadLeft / Math.max(duration, 1e-3), 0.001, 1) : 0
  }

  return { count, limit, load, refill, fire, step, progress }
}
