export const REFILL_SECONDS = 6

export function createAfterburner() {
  let reserve = 1

  function reset() {
    reserve = 1
  }

  function step(demand, dt, capacity, unlimited) {
    if (unlimited || !capacity) {
      reset()
      return demand
    }
    if (demand <= 0) {
      reserve = Math.min(1, reserve + dt / REFILL_SECONDS)
      return 0
    }
    if (reserve <= 0) return 0
    const used = Math.min(demand * dt, reserve * capacity)
    reserve = Math.max(0, reserve - used / capacity)
    if (reserve < 1e-8) reserve = 0
    return dt > 0 ? used / dt : demand
  }

  return { step, reset, get reserve() { return reserve } }
}
