import { ranks } from '../lib/career.js'
import { perkName } from '../lib/perks.js'
import { byType } from '../lib/aircraft.js'
import { rewards } from '../lib/rewards.js'
import { hz, levels, tactics } from './series.js'

export const causes = {
  survived: '存活', missile: '导弹', cannon: '机炮', ground: '触地', lightning: '雷击', collision: '碰撞',
}
export const effects = Object.fromEntries(rewards.map(effect => [effect.id, effect]))

export function download(data, format) {
  const { results, config } = data
  let text = JSON.stringify(data)
  if (format === 'csv') {
    const lines = [['试验种子','轮次','对局种子','时限','战术方案','战斗机锁定秒数','截击机锁定秒数','机型','敌军难度','存活秒数','结局','剩余生命','击落','机炮击落','导弹击落','僚机击落','奖励击落','炮弹数','机炮命中','玩家导弹发射','敌方导弹发射','瞄准玩家导弹','友军导弹发射','敌方机炮开火','首次受损秒数','首次击落秒数','闪避','损失生命','恢复生命','玩家军衔','累计经验','长机军衔','晋升时间与被动','奖励时间与名称']]
    for (const r of results) lines.push([
      config.seed, r.round, r.trialSeed, r.duration, tactics[r.pair.ai ?? 'current'], r.pair.fighter, r.pair.interceptor, byType[r.type].label,
      levels[r.level], r.seconds.toFixed(3), causes[r.cause], r.hull, r.kills, r.cannon, r.missile, r.ally, r.bonus,
      r.shots, r.hits, r.launched, r.enemyFire, r.incomingMissiles, r.alliedMissiles, r.enemyRounds, r.firstHit, r.firstKill, r.evades, r.damage, r.repaired,
      ranks[r.rank], r.xp, ranks[r.commander], r.promotions?.map(a => (a.frame / hz).toFixed(2) + 's ' + perkName(a.id, r.type)).join(' | '),
      r.rewards.map(a => (a.frame / hz).toFixed(2) + 's ' + effects[a.id].name).join(' | '),
    ])
    text = '\ufeff' + lines.map(line => line.join(',')).join('\r\n')
  }
  const link = document.createElement('a')
  link.href = URL.createObjectURL(new Blob([text], { type: format === 'csv' ? 'text/csv;charset=utf-8' : 'application/json' }))
  link.download = '长空王牌-难度试飞-' + config.seed + '.' + format
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 1000)
}
