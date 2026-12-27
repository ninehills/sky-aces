import { PixelIcon } from './pixel-icon.jsx'

export const causes = { pulse: '遭低空冲击波击落', beam: '遭烛龙主炮击落', laser: '遭肩炮击落', lightning: '遭雷击坠毁', ground: '触地坠毁', collision: '碰撞坠毁', cannon: '遭机炮击落', missile: '遭导弹击落' }

const two = n => String(n).padStart(2, '0')

export function SortieBreakdown({ report }) {
  const { seconds, cannon, missile, ally, bonus, shots, hits } = report
  const accuracy = shots ? Math.min(100, Math.round(hits * 100 / shots)) + '%' : '—'
  return (
    <div className="sortie-breakdown">
      <div>
        <span><PixelIcon name="clock" scale={1} /> {two(Math.floor(seconds / 60))}:{two(seconds % 60)}</span>
        <span>机炮命中率 <b>{accuracy}</b></span>
      </div>
      <div>
        <span>机炮 <b>{cannon}</b></span><span>导弹 <b>{missile}</b></span>
        <span>友机 <b>{ally}</b></span><span>奖励 <b>{bonus}</b></span>
      </div>
    </div>
  )
}
