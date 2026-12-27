import { ranks } from '../lib/career.js'
import { perkName } from '../lib/perks.js'
import { byType } from '../lib/aircraft.js'
import { rewards } from '../lib/rewards.js'
import { fieldSpecs, stock, scenarios, trialTerrain } from './tuning.js'
import { hz, levels, tactics, variants } from './series.js'

export const causes = {
  survived: '存活', victory: '通关', beam: '主炮', laser: '肩炮', pulse: '冲击波', timeout: '超时', missile: '导弹', cannon: '机炮', ground: '触地', lightning: '雷击', collision: '碰撞',
}
export const effects = Object.fromEntries(rewards.map(effect => [effect.id, effect]))

export function download(data, format) {
  const { results, config } = data
  let text = JSON.stringify(data)
  if (format === 'csv') {
    const keys = Object.keys(stock)
    const names = keys.map(k => {
      const type = k.split('_')[0]
      const label = fieldSpecs[k][0]
      return byType[type] && !k.endsWith('_roll') ? byType[type].label + label : k.endsWith('_roll') ? '基础翻滚' + label : label
    })
    const lines = [['试验种子','轮次','对局种子','时限','战术方案','战斗机锁定秒数','截击机锁定秒数','机型','敌军难度','实战秒数','结局','剩余生命','击落','机炮击落','导弹击落','僚机击落','奖励击落','炮弹数','机炮命中','玩家导弹发射','敌方导弹发射','瞄准玩家导弹','友军导弹发射','敌方机炮开火','首次受损秒数','首次击落秒数','闪避','损失生命','恢复生命','玩家军衔','累计经验','长机军衔','晋升时间与被动','奖励时间与名称',
      '场景','对照组','手动翻滚','自动翻滚','体力不足','结束体力','体力上限','摧毁部件','无人机导弹发射','防空导弹发射','无人机机炮开火','阵亡','剩余生命数','母舰剩余耐久','三连反击','烛龙耐久','导弹波次','主炮发射','主炮命中','肩炮命中','冲击波命中','挡炮','打断蓄力','投弹','炸弹命中','轰炸伤害','阵亡原因',...names]]
    for (const r of results) lines.push([
      config.seed, r.round, r.trialSeed, r.duration, tactics[r.pair.ai ?? 'current'], r.pair.fighter, r.pair.interceptor, byType[r.type].label,
      levels[r.level], r.seconds.toFixed(3), causes[r.cause], r.hull, r.kills, r.cannon, r.missile, r.ally, r.bonus,
      r.shots, r.hits, r.launched, r.enemyFire, r.incomingMissiles, r.alliedMissiles, r.enemyRounds, r.firstHit, r.firstKill, r.evades, r.damage, r.repaired,
      ranks[r.rank], r.xp, ranks[r.commander], r.promotions?.map(a => (a.frame / hz).toFixed(2) + 's ' + perkName(a.id, r.type)).join(' | '),
      r.rewards.map(a => (a.frame / hz).toFixed(2) + 's ' + (effects[a.id]?.name ?? '超级全特效')).join(' | '),
      scenarios[r.pair.scenario ?? 'patrol'], variants[r.pair.variant], r.rolls, r.autoRolls, r.refused,
      r.stamina, r.staminaMax, r.nodes, r.droneShots, r.samShots, r.droneRounds, r.deaths, r.lives, r.carrierHp, r.counters,
      r.dragonHp, r.salvos, r.beams, r.beamHits, r.sweepHits, r.waveHits, r.interceptions, r.interruptions,
      r.bombs, r.bombHits, r.bombDamage, r.lost?.map(event => causes[event.cause]).join(' | '),
      ...keys.map(k => {
        const value = r.pair.changes?.[k] ?? stock[k]
        const options = fieldSpecs[k][2]
        if (k === 'terrain') return options[trialTerrain(value, r.round)]
        return typeof options === 'object' ? options[value] : value
      }),
    ])
    text = '\ufeff' + lines.map(line => line.join(',')).join('\r\n')
  }
  const link = document.createElement('a')
  link.href = URL.createObjectURL(new Blob([text], { type: format === 'csv' ? 'text/csv;charset=utf-8' : 'application/json' }))
  link.download = '长空王牌-难度试飞-' + config.seed + '.' + format
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 1000)
}
