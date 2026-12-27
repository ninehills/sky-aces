import { aircraft, byType, MAX_RATE } from './lib/aircraft.js'
import { bosses } from './lib/departure.js'

import { weatherNames } from './lib/weather/climate.js'

import { terrains } from './lib/eject/world-grid.js'
export { terrains }

export const sections = [
  {
    title: '玩家机型',
    controls: [
      {
        prop: 'playerType',
        control: 'segmented',
        label: '玩家机型',
        keywords: '主角 飞机 座机 换机 重生 机型属性 生命 备弹',
        options: ['random', ...aircraft.map(({ type }) => type)],
        default: 'random',
      },
    ],
  },
  {
    title: '初始敌机编队',
    controls: aircraft.map(({ type, prop, label, detail }) => ({
      type,
      prop,
      label,
      detail,
      control: 'aircraft',
      default: 1,
    })),
  },
  {
    title: '战斗 AI',
    controls: [
      {
        prop: 'enemyDifficulty', control: 'segmented', label: '敌军难度',
        keywords: '敌人 敌方 敌机 智能 战术 电脑', options: ['easy', 'medium', 'hard'], default: 'medium',
      },
      {
        prop: 'allyDifficulty', control: 'segmented', label: '友军难度',
        keywords: '友方 友机 援军 智能 战术 电脑', options: ['easy', 'medium', 'hard'], default: 'medium',
      },
    ],
  },
  {
    title: '空战',
    controls: [
      {
        prop: 'finalBoss', control: 'segmented', label: '正常模式最终 BOSS',
        keywords: '上将 烛龙 空中母舰 随机', options: [...bosses, 'random'], default: 'carrier',
      },
      {
        prop: 'autoRepair',
        control: 'switch',
        label: '自动回血',
        keywords: '自动恢复生命 生命值 回复 维修 自愈',
        default: true,
      },
      {
        prop: 'gunRate',
        perAircraft: true,
        control: 'slider',
        label: '机炮射速（发/秒）',
        min: 1,
        max: MAX_RATE,
        step: 1,
        default: byType.fighter.gunRate,
      },
      {
        prop: 'gunSight',
        control: 'switch',
        label: '机炮准星与提前量',
        default: true,
      },
      {
        prop: 'gunFocus',
        control: 'switch',
        label: '开火精瞄（灵敏度 40%，放大 1.16 倍）',
        default: true,
      },
      {
        prop: 'aimAssist',
        control: 'slider',
        label: '玩家机炮辅助瞄准（°，0 关闭）',
        min: 0,
        max: 10,
        step: 0.5,
        default: 5,
      },
      {
        prop: 'killRewards',
        control: 'switch',
        label: '击落奖励',
        default: true,
      },
      {
        prop: 'foeFire',
        control: 'switch',
        label: '允许敌机开火',
        default: true,
      },
    ],
  },
  {
    title: '操作辅助',
    controls: [
      { prop: 'tacticalRadar', control: 'switch', label: '战术雷达（追尾和俯视）', keywords: '小地图 敌机 方位 航向 时间', default: true },
      { prop: 'padDeadZone', control: 'slider', label: '手柄摇杆死区', min: 0, max: 0.4, step: 0.01, default: 0.16 },
      { prop: 'padCurve', control: 'slider', label: '手柄响应曲线', keywords: '灵敏度 摇杆', min: 0.6, max: 2.4, step: 0.1, default: 1 },
      { prop: 'showHint', control: 'switch', label: '显示操作说明和教程按钮', default: true },
      {
        prop: 'touchControls',
        control: 'segmented',
        label: '触控按钮',
        options: ['auto', 'on', 'off'],
        default: 'auto',
      },
    ],
  },
  {
    title: '声音',
    controls: [
      { prop: 'sound', control: 'switch', label: '启用声音（首次操作后播放）', default: true },
      {
        prop: 'volume',
        control: 'slider',
        label: '总音量',
        min: 0,
        max: 1,
        step: 0.05,
        visibleWhen: { prop: 'sound', equals: true },
        default: 0.6,
      },
      ...[
        ['engineVolume', '引擎和气流'],
        ['combatVolume', '武器和爆炸'],
        ['alertVolume', '告警和奖励'],
        ['voiceVolume', '人声播报'],
      ].map(([prop, label]) => ({
        prop, control: 'slider', label, min: 0, max: 1, step: 0.05, default: 0.85,
        visibleWhen: { prop: 'sound', equals: true },
      })),
      {
        prop: 'announcer',
        control: 'switch',
        label: '击杀语音播报',
        keywords: '击落 首杀 连杀 英语 音效',
        visibleWhen: { prop: 'sound', equals: true },
        default: true,
      },
      {
        prop: 'radio',
        control: 'switch',
        label: '僚机与救援无线电',
        keywords: '语音 方位 敌机 友军 字幕',
        visibleWhen: { prop: 'sound', equals: true },
        default: true,
      },
    ],
  },
  {
    title: '飞行',
    controls: [
      { prop: 'intro', control: 'switch', label: '开场时逐层组装飞机', default: false },
      { prop: 'crash', control: 'switch', label: '俯冲触地后弹射逃生', default: true },
      { prop: 'speed', perAircraft: true, control: 'slider', label: '巡航速度', min: 20, max: 220, step: 1, default: byType.fighter.speed },
      {
        prop: 'boost',
        control: 'slider',
        label: '加力时的速度倍率',
        min: 1,
        max: 3,
        step: 0.05,
        default: 2.05,
      },
      { prop: 'boostSeconds', control: 'slider', label: '连续加力（秒，0 为无限）', min: 0, max: 30, step: 1, default: 12 },
      { prop: 'agility', perAircraft: true, control: 'slider', label: '转向速率', min: 0.3, max: 3, step: 0.0125, default: 1.25 },
      { prop: 'bank', control: 'slider', label: '最大倾斜角（°）', min: 0, max: 80, step: 1, default: 52 },
      { prop: 'altitude', control: 'slider', label: '巡航高度', min: 10, max: 300, step: 1, default: 110 },
      {
        prop: 'ceiling',
        control: 'slider',
        label: '升限',
        min: 60,
        max: 3000,
        step: 20,
        default: 1500,
      },
      {
        prop: 'clearance',
        control: 'slider',
        label: '最低离地高度',
        min: 3,
        max: 40,
        step: 1,
        default: 7,
      },
      { prop: 'wingmen', control: 'slider', label: '僚机数量', min: 0, max: 2, step: 1, default: 0 },
      { prop: 'followPointer', control: 'switch', label: '跟随鼠标飞行', default: true },
      { prop: 'invertY', control: 'switch', label: '反向俯仰（键盘、手柄、触屏）', default: true },
      { prop: 'stunts', control: 'switch', label: '自动驾驶时翻滚', default: true },
    ],
  },
  {
    title: '镜头',
    controls: [
      {
        prop: 'view',
        control: 'segmented',
        label: '视角（回车切换）',
        options: ['top', 'chase', 'cockpit'],
        default: 'chase',
      },
      {
        prop: 'transition',
        control: 'slider',
        label: '视角切换时间（秒）',
        min: 0.4,
        max: 4,
        step: 0.1,
        default: 1.4,
      },
      {
        prop: 'cameraFollow',
        control: 'slider',
        label: '俯视时镜头跟随转向的程度',
        min: 0,
        max: 1,
        step: 0.05,
        default: 0.6,
      },
      {
        prop: 'chaseDistance',
        control: 'slider',
        label: '追尾距离（机身长度的倍数）',
        min: 1.4,
        max: 6,
        step: 0.1,
        default: 2.6,
      },
      {
        prop: 'chaseAngle',
        control: 'slider',
        label: '追尾俯角（°）',
        min: 4,
        max: 35,
        step: 1,
        default: 12,
      },
      {
        prop: 'chaseSize',
        control: 'slider',
        label: '追尾时飞机宽度比例（以战斗机为准）',
        min: 0.08,
        max: 0.4,
        step: 0.01,
        default: 0.19,
      },
      {
        prop: 'ejectZoom',
        control: 'slider',
        label: '弹射时拉近镜头（0 为关闭）',
        min: 0,
        max: 1.5,
        step: 0.05,
        visibleWhen: { prop: 'crash', equals: true },
        default: 1,
      },
    ],
  },
  {
    title: '环境',
    controls: [
      {
        prop: 'terrain', control: 'segmented', label: '起飞地形', keywords: '地貌 城市 海洋 群岛 山脉 雪山 森林 航母 峡谷 沙丘 河谷 农田 冰川 峡湾',
        options: ['shuffle', ...terrains], default: 'shuffle',
      },
      {
        prop: 'weather', control: 'segmented', label: '天气', keywords: '风雨 风暴 云层 闪电 雷 雾 能见度',
        options: ['auto', ...Object.keys(weatherNames)], default: 'auto',
      },
      {
        prop: 'initialWeather', control: 'segmented', label: '初始天气', options: Object.keys(weatherNames),
        visibleWhen: { prop: 'weather', equals: 'auto' }, default: 'cloudy',
      },
      {
        prop: 'weatherInterval', control: 'slider', label: '天气变化间隔（秒）', min: 15, max: 180, step: 5,
        visibleWhen: { prop: 'weather', equals: 'auto' }, default: 55,
      },
      {
        prop: 'timeOfDay',
        control: 'segmented',
        label: '时段',
        options: ['auto', 'dawn', 'day', 'sunset', 'night'],
        default: 'auto',
      },
      {
        prop: 'startHour', control: 'slider', label: '起飞时间（时）', min: 0, max: 23, step: 1, default: 15,
        visibleWhen: { prop: 'timeOfDay', equals: 'auto' },
      },
      {
        prop: 'dayLength', control: 'slider', label: '昼夜周期（分钟）', min: 1, max: 30, step: 1, default: 6,
        visibleWhen: { prop: 'timeOfDay', equals: 'auto' },
      },
      { prop: 'land', control: 'slider', label: '陆地密度', min: 0.05, max: 0.75, step: 0.01, default: 0.33 },
      { prop: 'clouds', control: 'slider', label: '云量', min: 0, max: 1, step: 0.05, default: 0.45 },
      { prop: 'seed', control: 'number', label: '地图种子', default: 7 },
      { prop: 'shadow', control: 'switch', label: '飞机阴影', default: true },
    ],
  },
  {
    title: '画面',
    controls: [
      { prop: 'hardware', control: 'switch', label: 'GPU 加速（WebGPU）', default: true },
      { prop: 'syncDisplay', control: 'switch', label: '跟随屏幕刷新率（高刷优先）', default: true },
      {
        prop: 'frameLimit', control: 'slider', label: '帧率上限（FPS）', min: 30, max: 240, step: 30, default: 120,
        visibleWhen: { prop: 'syncDisplay', equals: false },
      },
      { prop: 'showPerformance', control: 'switch', label: '显示帧率与分辨率（F3）', default: false },
      {
        prop: 'bloom',
        control: 'slider',
        label: '火焰、阳光和引擎辉光',
        min: 0,
        max: 1,
        step: 0.05,
        default: 0.8,
      },
      { prop: 'vivid', control: 'slider', label: '色彩浓度和对比度', min: 0, max: 1, step: 0.05, default: 0 },
      { prop: 'vignette', control: 'slider', label: '暗角', min: 0, max: 1, step: 0.05, default: 0.3 },
      { prop: 'grain', control: 'slider', label: '胶片颗粒', min: 0, max: 1, step: 0.05, default: 0.25 },
    ],
  },
  {
    title: '特效',
    controls: [
      {
        prop: 'flameStyle',
        control: 'segmented',
        label: '引擎尾焰',
        options: ['pixel', 'realistic'],
        default: 'pixel',
      },
      { prop: 'afterburner', control: 'slider', label: '加力尾焰强度', min: 0, max: 1, step: 0.05, default: 1 },
      { prop: 'trails', control: 'switch', label: '翼尖涡流', default: true },
      {
        prop: 'wake',
        control: 'slider',
        label: '低空掠海时的尾流和水花',
        min: 0,
        max: 2,
        step: 0.1,
        default: 1,
      },
      { prop: 'cloudCut', control: 'switch', label: '穿云时吹散云层', default: true },
      {
        prop: 'flash',
        control: 'slider',
        label: '闪电亮度、爆炸闪光和火花',
        min: 0,
        max: 1,
        step: 0.05,
        default: 0.6,
      },
      { prop: 'shake', control: 'slider', label: '爆炸时镜头震动', min: 0, max: 2, step: 0.1, default: 1 },
    ],
  },
  {
    title: '机身配色',
    controls: [
      { prop: 'bodyColor', control: 'color', label: '机身', default: '#545969' },
      { prop: 'accentColor', control: 'color', label: '装饰条纹', default: '#f0580e' },
      { prop: 'canopyColor', control: 'color', label: '座舱盖', default: '#1e8ca0' },
    ],
  },
]

export const fixed = {
  weapons: true, ammo: byType.fighter.ammo, missiles: byType.fighter.missiles, reload: 5, slowMo: 1.3,
  jetScale: 0.6, spread: 1, pixelSize: 0,
}
const controls = sections.flatMap(group => group.controls)
export const defaults = { ...fixed, ...Object.fromEntries(controls.map(c => [c.prop, c.default])) }
export const tunable = controls.filter(c => c.perAircraft)

export const optionLabels = {
  mixed: '综合地形', alpine: '雪山', ocean: '海洋', forest: '森林', city: '城市', islands: '经典群岛',
  canyon: '赤岩峡谷', dunes: '沙丘', valley: '河谷农田', fjord: '冰川峡湾',
  random: '随机', shuffle: '随机地形', ...weatherNames,
  easy: '简单', medium: '中等', hard: '困难',
  ...Object.fromEntries(aircraft.map(({ type, label }) => [type, label])),
  auto: '自动', carrier: '空中母舰', zhulong: '陆行要塞 · 烛龙',
  on: '开启',
  off: '关闭',
  top: '俯视',
  chase: '追尾',
  cockpit: '座舱',
  dawn: '清晨', day: '白天',
  sunset: '黄昏',
  night: '夜晚',
  pixel: '像素',
  realistic: '写实',
}
