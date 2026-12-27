import { defaults, optionLabels, terrains } from '../controls.js'
import { aircraft, loadout, MAX_INITIAL_ENEMIES } from '../lib/aircraft.js'
import { weatherNames } from '../lib/weather/climate.js'
import { rollProfile, ROLL_CAPACITY, ROLL_REFILL, ROLL_REST } from '../lib/eject/roll.js'
import { tactics as carrierSkills } from '../lib/carrier/layout.js'
import { tactics as dragonSkills, BEAM_WIDTH, BOMB_POWER, BOMB_RELOAD } from '../lib/zhulong/rules.js'
import { combatProfile } from './tactics.js'

export const levels = { easy: '简单', medium: '中等', hard: '困难' }
export const testTypes = ['interceptor', 'fighter', 'bomber']
export const oldCapacity = { interceptor: 5, fighter: 4, bomber: 3 }
export const scenarios = { patrol: '常规空战', carrier: '母舰专项', zhulong: '烛龙专项' }
export const groups = {
  agility: '翻滚体力', plane: '机型参数', gun: '飞行与武器', training: '模拟驾驶',
  enemies: '敌方编队', carrier: '母舰防区', zhulong: '烛龙与投弹', map: '战场环境',
}

const toggle = { on: '开启', off: '关闭' }
const controls = {
  rest: ['恢复等待（秒）', ROLL_REST, 0, 3, 0.05],
  refill: ['回满时间（秒）', ROLL_REFILL, 1, 30, 0.5],
  boost: ['加力倍率', defaults.boost, 1, 3, 0.05],
  boostSeconds: ['加力续航（秒）', defaults.boostSeconds, 0, 30, 1],
  aimAssist: ['机炮辅助（°）', defaults.aimAssist, 0, 10, 0.5],
  reload: ['装填时间（秒）', defaults.reload, 0.5, 20, 0.5],
  autoRepair: ['自动回血', 'on', toggle],
  killRewards: ['随机击落奖励', 'on', toggle],
  allyDifficulty: ['友机难度', 'medium', levels],
  plan: ['晋升路线', 'balanced', { balanced: '均衡', endurance: '翻滚体力优先' }],
  pilotDelay: ['操作间隔（%）', 100, 25, 250, 5],
  pilotError: ['瞄准误差（%）', 100, 0, 300, 5],
  rollLead: ['闪避提前量（%）', 100, 0, 200, 5],
  rollGap: ['翻滚间隔（%）', 100, 70, 300, 5],
  enemies: ['普通战斗机（架）', 1, 0, 10, 1],
  interceptors: ['高速截击机（架）', 1, 0, 10, 1],
  bombers: ['重型轰炸机（架）', 1, 0, 10, 1],
  missileTempo: ['导弹频率（%）', 100, 25, 250, 5],
  gunTempo: ['机炮频率（%）', 100, 25, 250, 5],
  decision: ['决策频率（%）', 100, 25, 250, 5],
  lead: ['机炮提前量（%）', 100, 0, 150, 5],
  droneMissiles: ['无人机导弹', 'on', toggle],
  attempts: ['可用生命', 'five', { five: '五条命', one: '单条命' }],
  droneTempo: ['无人机导弹频率（%）', 100, 25, 250, 5],
  samTempo: ['防空导弹频率（%）', 100, 25, 250, 5],
  cannonTempo: ['防空炮频率（%）', 100, 25, 250, 5],
  droneLaunch: ['无人机出动频率（%）', 100, 25, 250, 5],
  beamWidth: ['主炮直径（米）', BEAM_WIDTH, 40, 200, 5],
  breath: ['主炮锁向时间（%）', 100, 50, 200, 5],
  vent: ['核心暴露时间（%）', 100, 50, 200, 5],
  sweep: ['肩炮扫射频率（%）', 100, 25, 250, 5],
  bombReload: ['炸弹装填（秒）', BOMB_RELOAD, 1, 20, 0.5],
  bombPower: ['单枚炸弹威力', BOMB_POWER, 1, 30, 1],
  warning: ['锁定预警时间（%）', 100, 50, 200, 5],
  terrain: ['起飞地形', 'ocean', { rotate: '逐局轮换地形', ...Object.fromEntries(terrains.map(k => [k, optionLabels[k]])) }],
  weather: ['天气', 'clear', { ...weatherNames, auto: '自然演变' }],
  timeOfDay: ['时段', 'day', { dawn: '黎明', day: '白天', sunset: '黄昏', night: '夜晚', auto: '昼夜流转' }],
  clouds: ['云量（%）', 0, 0, 100, 5],
  seed: ['地图种子', defaults.seed, 0, 4294967295, 1],
}

export const planeFields = {
  hp: ['生命（格）', 1, 60, 1],
  repairInterval: ['回血间隔（秒）', 1, 30, 0.5],
  speed: ['巡航速度', 20, 220, 1],
  agility: ['转向速率', 0.3, 3, 0.0125],
  gunRate: ['机炮射速（发/秒）', 1, 60, 1],
  ammo: ['机炮备弹（发）', 3, 3600, 1],
  missiles: ['导弹挂载（枚）', 1, 32, 1],
}

export const lists = {
  agility: [...testTypes.map(type => type + '_roll'), 'rest', 'refill'],
  gun: ['boost', 'boostSeconds', 'aimAssist', 'reload', 'autoRepair', 'killRewards', 'allyDifficulty'],
  training: ['plan', 'pilotDelay', 'pilotError', 'rollLead', 'rollGap'],
  enemies: ['interceptors', 'enemies', 'bombers', 'missileTempo', 'gunTempo', 'decision', 'lead'],
  carrier: ['attempts', 'droneMissiles', 'droneTempo', 'samTempo', 'cannonTempo', 'droneLaunch', 'warning'],
  zhulong: ['attempts', 'samTempo', 'warning', 'beamWidth', 'breath', 'vent', 'sweep', 'bombReload', 'bombPower'],
  map: ['terrain', 'weather', 'timeOfDay', 'clouds', 'seed'],
}

for (const model of aircraft) {
  const { type } = model
  const stats = loadout(type, defaults)
  controls[type + '_roll'] = [model.label + '（次）', ROLL_CAPACITY[type], 1, 12, 1]
  for (const [key, [label, min, max, step]] of Object.entries(planeFields)) {
    if (key === 'missiles' && !model.missiles) continue
    controls[type + '_' + key] = [label, stats[key], min, max, key === 'ammo' && !model.missiles ? 3 : step]
  }
}
lists.plane = Object.keys(controls).filter(k => k.includes('_') && !k.endsWith('_roll'))

export const fieldSpecs = controls
export const stock = Object.fromEntries(Object.entries(controls).map(([key, spec]) => [key, spec[1]]))
const groundStock = {
  ...stock, terrain: 'rotate', weather: defaults.weather, timeOfDay: defaults.timeOfDay, clouds: defaults.clouds * 100,
}

export const stockFor = scenario => scenario === 'zhulong' ? groundStock : stock

const scenarioFields = new Set([...lists.enemies, ...lists.carrier, ...lists.zhulong])

export function visibleField(key, scenario) {
  if (scenario === 'zhulong' && (key === 'killRewards' || key === 'allyDifficulty')) return false
  if (!scenarioFields.has(key)) return true
  return (lists[scenario] ?? lists.enemies).includes(key)
}

export function changes(values, scenario) {
  return Object.fromEntries(Object.keys(stock).filter(key => values[key] !== stock[key] && visibleField(key, scenario))
    .map(key => [key, values[key]]))
}

export function invalid(values, scenario) {
  for (const [key, [label, , min, max, step]] of Object.entries(controls)) {
    if (!visibleField(key, scenario)) continue
    const n = values[key]
    if (typeof min === 'object') {
      if (!Object.hasOwn(min, n)) return label + '无效'
      continue
    }
    if (!Number.isFinite(n) || n < min || n > max) return label + '应在 ' + min + ' 至 ' + max + ' 之间'
    const scale = (n - min) / step
    if (Math.abs(scale - Math.round(scale)) > 1e-6) return label + '的调整步长为 ' + step
  }
  const total = values.enemies + values.interceptors + values.bombers
  if (scenario === 'patrol' && (!total || total > MAX_INITIAL_ENEMIES)) return '初始敌机合计应为 1 至 10 架'
  return ''
}

export const capacities = v => Object.fromEntries(testTypes.map(type => [type, v[type + '_roll']]))
export const counts = v => testTypes.map(type => v[type + '_roll']).join(' / ')

export function airframe(values, type) {
  const settings = { type }
  for (const key of Object.keys(planeFields)) settings[key] = values[type + '_' + key] ?? 0
  return settings
}

function pressure(level, ai, v) {
  const s = combatProfile(level, ai)
  const missile = v.missileTempo / 100, gun = v.gunTempo / 100
  return {
    ...s, interval: s.interval / (v.decision / 100), track: s.track * (v.lead / 100),
    missile: { ...s.missile, gap: s.missile.gap / missile, cooldown: s.missile.cooldown / missile },
    gun: { ...s.gun, rest: s.gun.rest / gun },
    turret: { ...s.turret, rest: s.turret.rest / gun },
  }
}

function defenses(level, v) {
  const s = carrierSkills[level]
  const droneWarning = s.droneWarning * (v.warning / 100), warning = s.warning * (v.warning / 100)
  return {
    ...s, droneMissiles: v.droneMissiles === 'on', droneWarning, warning, rest: s.rest / (v.cannonTempo / 100), drop: s.drop / (v.droneLaunch / 100),
    droneGap: Math.max(droneWarning + 0.25, s.droneGap / (v.droneTempo / 100)),
    cycle: s.cycle / (v.samTempo / 100), missileGap: Math.max(warning + 0.25, s.missileGap / (v.samTempo / 100)),
  }
}

function groundDefenses(level, v) {
  const s = dragonSkills[level]
  return {
    ...s, width: v.beamWidth, warning: s.warning * (v.warning / 100), lock: s.lock * (v.breath / 100),
    cool: s.cool * (v.vent / 100), scan: s.scan / (v.sweep / 100), interval: s.interval / (v.samTempo / 100),
  }
}

export function trialTerrain(terrain, round) {
  return terrain === 'rotate' ? terrains[(round - 1) % terrains.length] : terrain
}

export function settingsFor({ type, level, trialSeed, pair, round }) {
  const v = { ...stock, ...pair.changes }
  return {
    ...defaults, followPointer: false, playerType: type, enemyDifficulty: level, allyDifficulty: v.allyDifficulty,
    ingressSeed: trialSeed, killRewards: v.killRewards === 'on', autoRepair: v.autoRepair === 'on', lockTimes: pair,
    terrain: trialTerrain(v.terrain, round), weather: v.weather, timeOfDay: v.timeOfDay, clouds: v.clouds / 100, seed: v.seed,
    tuning: airframe(v, type), boost: v.boost, boostSeconds: v.boostSeconds, aimAssist: v.aimAssist, reload: v.reload,
    enemies: v.enemies, interceptors: v.interceptors, bombers: v.bombers,
    enemyTactics: pressure(level, pair.ai, v), allyTactics: combatProfile(v.allyDifficulty, pair.ai),
    rollProfile: rollProfile(capacities(v), v.rest, v.refill),
    dragonTactics: pair.scenario === 'zhulong' ? groundDefenses(level, v) : null,
    bombReload: v.bombReload, bombPower: v.bombPower,
    carrierTactics: pair.scenario === 'carrier' ? defenses(level, v) : null,
  }
}
