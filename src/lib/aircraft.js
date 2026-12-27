export const MAX_INITIAL_ENEMIES = 10
export const MAX_RATE = 60
export const lockTimes = { fighter: 0.8, interceptor: 0.5 }

export const BARREL_LENGTH = 6
const nose = { name: 'nose', x: 0, y: 31, z: 0, bearing: 0, forward: true }

export const aircraft = [
  {
    type: 'fighter',
    prop: 'enemies',
    label: '普通战斗机',
    detail: '双翼固定机炮，交替前射',
    hp: 9,
    repairInterval: 5,
    speed: 92,
    agility: 1,
    gunRate: 18,
    ammo: 300,
    gun: { x: 9.5, y: 9.3, z: 0 },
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
    detail: '机头固定机炮，高速突击',
    hp: 7,
    repairInterval: 4,
    speed: 146,
    agility: 0.82,
    gunRate: 24,
    ammo: 240,
    gun: { x: 0, y: 38, z: -1 },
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
    detail: '三门前炮、双防御炮塔与五枚对地炸弹',
    hp: 18,
    repairInterval: 6,
    speed: 56,
    agility: 0.55,
    gunRate: 12,
    ammo: 1200,
    gun: { x: nose.x, y: nose.y + BARREL_LENGTH, z: nose.z },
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
  const tuning = params.tuning?.type === type ? params.tuning : null
  const scaled = (key) => tuning?.[key] ?? params[key] * model[key] / byType.fighter[key]
  const capacity = (key) => params[key] && model[key] ? Math.max(1, Math.round(scaled(key))) : 0
  const volleySize = type === 'bomber' ? 3 : 1
  return {
    type,
    volleySize,
    label: model.label,
    hp: tuning?.hp ?? model.hp,
    repairInterval: tuning?.repairInterval ?? model.repairInterval,
    lockTime: model.missiles ? (params.lockTimes ?? lockTimes)[type] : Infinity,
    speed: scaled('speed'),
    agility: scaled('agility'),
    gunRate: Math.min(MAX_RATE, Math.max(1, Math.round(scaled('gunRate')))),
    ammo: Math.round(capacity('ammo') / volleySize) * volleySize,
    missiles: capacity('missiles'),
    hasRails: model.missiles > 0,
    gun: model.gun,
  }
}

export function countAvailable(values, prop) {
  return MAX_INITIAL_ENEMIES - aircraft.reduce((used, m) => used + (m.prop === prop ? 0 : values[m.prop]), 0)
}

export function initialRoster(values) {
  const types = []
  for (const { type, prop } of aircraft) {
    const n = Math.min(MAX_INITIAL_ENEMIES - types.length, Math.max(0, Math.round(values[prop]) || 0))
    for (let i = 0; i < n; i++) types.push(type)
  }
  return types
}

const rad = Math.PI / 180

export const turretMounts = [
  nose,
  { name: 'tail', x: 0, y: -32, z: 0, bearing: Math.PI, arc: 87 * rad, low: -63 * rad, high: 55 * rad },
  { name: 'belly', x: 0, y: 1, z: -6, bearing: 0, arc: Math.PI, low: -Math.PI / 2, high: -3 * rad },
  { name: 'left', x: -20, y: 10, z: 1, bearing: 0, forward: true },
  { name: 'right', x: 20, y: 10, z: 1, bearing: 0, forward: true },
]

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
