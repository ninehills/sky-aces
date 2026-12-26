export const MAX_STAMINA = 120
export const ROLL_COST = { interceptor: 30, fighter: 40, bomber: 60 }
export const ROLL_REST = 0.35
export const ROLL_REFILL = 8
export const REJECTION_TIME = 0.32

export function resetStamina(jet) {
  jet.stamina = MAX_STAMINA
  jet.rollRest = 0
}

export function recoverStamina(jet, dt) {
  if (jet.stunt >= 0 || jet.stamina >= MAX_STAMINA) return
  const elapsed = Math.max(0, dt - jet.rollRest)
  jet.rollRest = Math.max(0, jet.rollRest - dt)
  jet.stamina = Math.min(MAX_STAMINA, jet.stamina + elapsed * (MAX_STAMINA / ROLL_REFILL))
}

export function canRoll(jet, type) {
  return jet.stamina + 1e-7 >= ROLL_COST[type]
}

export function spendStamina(jet, type) {
  if (jet.stunt >= 0 || !canRoll(jet, type)) return false
  jet.stamina = Math.max(0, jet.stamina - ROLL_COST[type])
  jet.rollRest = ROLL_REST
  return true
}

export function rattle(left, intensity) {
  const age = REJECTION_TIME - left
  return age < 0.21 ? Math.sin(age * 100) * (1 - age / 0.21) * 0.085 * Math.min(1.3, intensity) : 0
}
