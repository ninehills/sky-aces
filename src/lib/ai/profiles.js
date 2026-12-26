export const skills = {
  easy: {
    opening: 4.2, interval: 0.31, track: 0.75, turnLead: 0.34, damping: 0.46, feedForward: 0.52,
    horizon: 1.05, spacing: 0.82, defensive: 0, priority: 65, formation: 2,
    missile: { ready: 6.6, cooldown: 11.5, lock: 0.48, cone: 0.33, near: 230, far: 720, gap: 5.5, concurrent: 1 },
    gun: { burst: 0.4, rest: 1.85, cone: 0.105, fraction: 0.46 },
    turret: { burst: 3, rest: 2.6 },
  },
  medium: {
    opening: 2.55, interval: 0.112, track: 0.97, turnLead: 0.76, damping: 0.92, feedForward: 0.88,
    horizon: 1.75, spacing: 1.12, defensive: 1, priority: 290, formation: 3,
    missile: { ready: 3.75, cooldown: 6.6, lock: 0.27, cone: 0.49, near: 170, far: 925, gap: 1.86, concurrent: 2 },
    gun: { burst: 0.61, rest: 0.87, cone: 0.086, fraction: 0.78 },
    turret: { burst: 4, rest: 1.47 },
  },
  hard: {
    opening: 0.65, interval: 0.052, track: 1, turnLead: 1, damping: 1.6, feedForward: 1,
    horizon: 2.65, spacing: 1.48, defensive: 2, priority: 790, formation: 4,
    missile: { ready: 1.1, cooldown: 3.1, lock: 0.12, cone: 0.65, near: 122, far: 1110, gap: 0.72, concurrent: 3 },
    gun: { burst: 1.14, rest: 0.24, cone: 0.071, fraction: 1 },
    turret: { burst: 6, rest: 0.76 },
  },
}
