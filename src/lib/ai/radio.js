import { threatTo } from './awareness.js'
import { eliteRank, ranks } from './ranks.js'

const directions = ['前方', '右侧', '后方', '左侧']
const sectors = ['Ahead', 'Right', 'Behind', 'Left']
const types = ['战斗机', '截击机', '轰炸机']

function contactReport(ally, c, me) {
  const dx = c.j.x - me.x, dy = c.j.y - me.y
  const angle = Math.atan2(dx, -dy) - me.yaw
  const sector = Math.round(angle * 2 / Math.PI) & 3
  const tail = sector === 2 && threatTo(c, me) > 0.16
  const ranked = c.source.rank >= eliteRank
  const chased = c === ally.brain.threat && c.range < 380
  if (!tail && !ranked && !chased) return
  const kind = ranked ? 'ace' : 'bandit'
  const enemy = c.source.leader ? '敌方长机' + (ranked ? '（' + ranks[c.source.rank] + '）' : '') : ranked ? '敌方' + ranks[c.source.rank] : c.source.label || '敌机'
  const message = tail ? enemy + '正在尾追' : chased ? enemy + '追击我机' : '发现' + enemy
  return {
    priority: tail ? 4 : ranked ? 2 : 1,
    kind, cue: kind + sectors[sector], serial: c.source.serial, slot: ally.slot,
    text: directions[sector] + ' · ' + message, pan: Math.sin(angle) * 0.27,
  }
}

function withdrawal(ally) {
  const severe = ally.hp <= ally.hpMax * 0.5
  return {
    priority: 3, kind: 'break', cue: severe ? 'pullingAway' : 'breaking',
    serial: 0, slot: ally.slot, text: severe ? '机体受损，正在脱离' : '遭到攻击，正在规避', pan: 0,
  }
}

export function createRadio() {
  const reported = new Map()
  const quiet = { ace: 0, bandit: 0, break: 0 }
  let next = 0, call = null, speaker = null

  function step(time, allies, me, open) {
    if (call && (!open || time >= call.until || !allies.includes(speaker))) {
      call = null
      speaker = null
    }
    if (!open || !allies.length || time < next) return
    next = time + 0.15
    let best
    for (const ally of allies) {
      const b = ally.brain
      if (time - b.seen > 0.7) continue
      if (time - ally.hitAt < 0.95 && b.mode === 'evade' && time >= quiet.break && !(best?.priority >= 3)) {
        best = withdrawal(ally)
      }
      for (const c of b.contacts) {
        if (c.source?.state !== 0 || c.serial !== c.source.serial || reported.has(c.serial)) continue
        const report = contactReport(ally, c, me)
        if (!report || time < quiet[report.kind] || best?.priority >= report.priority) continue
        best = report
      }
    }
    for (const [id, until] of reported) if (time >= until) reported.delete(id)
    if (!best) return
    next = time + 6
    quiet[best.kind] = time + (best.kind === 'break' ? 16 : 10)
    if (best.serial) reported.set(best.serial, time + 21)
    speaker = allies.find(a => a.slot === best.slot)
    call = { ...best, unit: types[best.slot], until: time + 2.2 }
  }

  return { step, get call() { return call } }
}
