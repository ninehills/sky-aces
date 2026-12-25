export const MAX_ENEMIES = 10
export const MAX_RATE = 60

export const aircraft = [
  {
    type: 'fighter',
    prop: 'enemies',
    label: '普通战斗机',
    detail: '机炮和导弹',
    hp: 6,
    speed: 92,
    agility: 1,
    gunRate: 18,
    ammo: 300,
    gunOffset: 9,
    missiles: 6,
    reach: 19,
    colors: [
      [136, 58, 50],
      [246, 206, 64],
      [46, 44, 56],
    ],
  },
  {
    type: 'interceptor',
    prop: 'interceptors',
    label: '高速截击机',
    detail: '高速突击，双发双垂尾',
    hp: 5,
    speed: 146,
    agility: 0.82,
    gunRate: 24,
    ammo: 240,
    gunOffset: 8,
    missiles: 8,
    reach: 28,
    colors: [
      [104, 140, 170],
      [233, 61, 35],
      [18, 151, 196],
    ],
  },
  {
    type: 'bomber',
    prop: 'bombers',
    label: '重型轰炸机',
    detail: '五座炮塔，无导弹',
    hp: 18,
    speed: 56,
    agility: 0.55,
    gunRate: 12,
    ammo: 600,
    gunOffset: 0,
    missiles: 0,
    reach: 48,
    colors: [
      [151, 163, 163],
      [188, 44, 38],
      [18, 98, 122],
    ],
  },
]

export const byType = Object.fromEntries(aircraft.map((model) => [model.type, model]))

export const randomAircraft = (models) => models[Math.floor(Math.random() * models.length)]

export function loadout(type, params) {
  const model = byType[type]
  const scaled = (key) => params[key] * model[key] / byType.fighter[key]
  const capacity = (key) => params[key] && model[key] ? Math.max(1, Math.round(scaled(key))) : 0
  return {
    type,
    label: model.label,
    hp: model.hp,
    speed: scaled('speed'),
    agility: scaled('agility'),
    gunRate: Math.min(MAX_RATE, Math.max(1, Math.round(scaled('gunRate')))),
    ammo: capacity('ammo'),
    missiles: capacity('missiles'),
    hasRails: model.missiles > 0,
    gunOffset: model.gunOffset,
  }
}

export function countAvailable(values, prop) {
  return MAX_ENEMIES - aircraft.reduce((used, m) => used + (m.prop === prop ? 0 : values[m.prop]), 0)
}

export function roster(values) {
  const types = []
  for (const { type, prop } of aircraft) {
    const n = Math.min(MAX_ENEMIES - types.length, Math.max(0, Math.round(values[prop]) || 0))
    for (let i = 0; i < n; i++) types.push(type)
  }
  return types
}

const rad = Math.PI / 180

export const turretMounts = [
  { name: 'nose', x: 0, y: 31, z: 0, bearing: 0, arc: 83 * rad, low: -64 * rad, high: 61 * rad },
  { name: 'tail', x: 0, y: -32, z: 0, bearing: Math.PI, arc: 87 * rad, low: -63 * rad, high: 55 * rad },
  { name: 'belly', x: 0, y: 1, z: -6, bearing: 0, arc: Math.PI, low: -Math.PI / 2, high: -3 * rad },
  { name: 'left', x: -20, y: 3, z: 2, bearing: -Math.PI / 2, arc: 86 * rad, low: -9 * rad, high: 79 * rad },
  { name: 'right', x: 20, y: 3, z: 2, bearing: Math.PI / 2, arc: 86 * rad, low: -9 * rad, high: 79 * rad },
]

export const BARREL_LENGTH = 6

export function newTurrets() {
  return turretMounts.map((mount, index) => ({
    mount,
    yaw: mount.bearing,
    pitch: mount.name === 'belly' ? -1.1 : 0,
    cooldown: 0.35 + index * 0.19,
    burst: 0,
    flash: 0,
    fired: 0,
  }))
}
