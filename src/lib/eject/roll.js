export const MAX_STAMINA = 120
export const ROLL_CAPACITY = { interceptor: 5, fighter: 4, bomber: 3 }
export const ROLL_REST = 0.35
export const ROLL_REFILL = 8

export function rollProfile(capacity, rest, refill) {
  const cost = Object.fromEntries(Object.entries(capacity).map(([type, n]) => [type, MAX_STAMINA / n]))
  return { capacity, cost, rest, rate: MAX_STAMINA / refill }
}

export const standardRoll = rollProfile(ROLL_CAPACITY, ROLL_REST, ROLL_REFILL)
export const REJECTION_TIME = 0.32

export function staminaLimit(tier) {
  return MAX_STAMINA + tier * MAX_STAMINA * 0.3
}

export function setStaminaLimit(jet, max) {
  if (jet.staminaMax === max) return
  jet.stamina = Math.max(0, jet.stamina + max - jet.staminaMax)
  jet.staminaMax = max
}

export function resetStamina(jet) {
  jet.staminaMax = MAX_STAMINA
  jet.stamina = MAX_STAMINA
  jet.rollRest = 0
}

export function recoverStamina(jet, dt) {
  if (jet.stunt >= 0 || jet.stamina >= jet.staminaMax) return
  const elapsed = Math.max(0, dt - jet.rollRest)
  jet.rollRest = Math.max(0, jet.rollRest - dt)
  jet.stamina = Math.min(jet.staminaMax, jet.stamina + elapsed * jet.rollProfile.rate)
}

export function canRoll(jet, type) {
  return jet.stamina + 1e-7 >= jet.rollProfile.cost[type]
}

export function spendStamina(jet, type) {
  if (jet.stunt >= 0 || !canRoll(jet, type)) return false
  jet.stamina = Math.max(0, jet.stamina - jet.rollProfile.cost[type])
  jet.rollRest = jet.rollProfile.rest
  return true
}

export function rattle(left, intensity) {
  const age = REJECTION_TIME - left
  return age < 0.21 ? Math.sin(age * 100) * (1 - age / 0.21) * 0.085 * Math.min(1.3, intensity) : 0
}
