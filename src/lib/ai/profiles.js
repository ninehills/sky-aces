import { MISSILE_RANGE } from '../gunnery.js'

export const skills = {
  easy: {
    opening: 4.2, interval: 0.31, track: 0.79, turnLead: 0.46, damping: 0.52, feedForward: 0.62,
    horizon: 1.15, spacing: 0.82, defensive: 0, priority: 72, formation: 2,
    missile: { ready: 6.4, cooldown: 11.5, settle: 0.33, cone: 0.33, near: 250, far: 1200, gap: 4.8, concurrent: 1 },
    gun: { burst: 0.45, rest: 1.7, cone: 0.105, fraction: 0.46 },
    turret: { burst: 3, rest: 2.85 },
  },
  medium: {
    opening: 2.55, interval: 0.135, track: 0.92, turnLead: 0.7, damping: 0.84, feedForward: 0.85,
    horizon: 1.63, spacing: 1.12, defensive: 1, priority: 355, formation: 3,
    missile: { ready: 3.6, cooldown: 7.05, settle: 0.16, cone: 0.49, near: 185, far: 1500, gap: 2.18, concurrent: 2 },
    gun: { burst: 0.53, rest: 1.12, cone: 0.086, fraction: 0.78 },
    turret: { burst: 4, rest: 1.75 },
  },
  hard: {
    opening: 0.65, interval: 0.04, track: 1, turnLead: 1, damping: 1.85, feedForward: 1,
    horizon: 3.12, spacing: 1.67, defensive: 2, priority: 1040, formation: 5,
    missile: { ready: 1.1, cooldown: 2.65, settle: 0.04, cone: 0.68, near: 105, far: MISSILE_RANGE, gap: 0.58, concurrent: 4 },
    gun: { burst: 1.22, rest: 0.17, cone: 0.077, fraction: 1 },
    turret: { burst: 6, rest: 0.68 },
  },
}
