import { skills } from '../lib/ai/profiles.js'

const pursuit = {
  easy: { track: 0.75, turnLead: 0.34, damping: 0.46, feedForward: 0.52, horizon: 1.05, priority: 65 },
  medium: { interval: 0.112, track: 0.97, turnLead: 0.76, damping: 0.92, feedForward: 0.88, horizon: 1.75, priority: 290 },
  hard: { interval: 0.052, damping: 1.6, horizon: 2.65, spacing: 1.48, priority: 790, formation: 4 },
}

const weapons = {
  easy: {
    missile: { ready: 6.6, near: 230, far: 1150, gap: 5.5 },
    gun: { burst: 0.4, rest: 1.85 }, turret: { rest: 2.6 },
  },
  medium: {
    missile: { ready: 3.75, cooldown: 6.6, near: 170, gap: 1.86 },
    gun: { burst: 0.61, rest: 0.87 }, turret: { rest: 1.47 },
  },
  hard: {
    missile: { cooldown: 3.1, cone: 0.65, near: 122, gap: 0.72, concurrent: 3 },
    gun: { burst: 1.14, rest: 0.24, cone: 0.071 }, turret: { rest: 0.76 },
  },
}

export function combatProfile(level, which) {
  const current = skills[level]
  if (!which) return current
  const profile = { ...current }
  if (which !== 'pursuit') Object.assign(profile, pursuit[level])
  if (which !== 'weapons') {
    for (const [key, original] of Object.entries(weapons[level])) profile[key] = { ...current[key], ...original }
  }
  return profile
}
