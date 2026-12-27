import { MISSILE_RANGE } from '../lib/gunnery.js'
import { aircraft, loadout, lockTimes } from '../lib/aircraft.js'

export function AircraftStats({ settings, current }) {
  return (
    <details className="aircraft-stats">
      <summary>{current.label} · 巡航 {current.speed} · {current.gunRate} 发/秒</summary>
      <p>随机模式以普通战斗机开局，每次重生随机选机。指定机型后立即换机，重生时沿用。教程固定使用普通战斗机。</p>
      <table aria-label="玩家机型属性">
        <thead>
          <tr><th>机型</th><th>巡航</th><th>发/秒</th><th>备弹</th><th>导弹</th><th>生命</th></tr>
        </thead>
        <tbody>
          {aircraft.map(({ type }) => {
            const model = loadout(type, settings)
            return (
              <tr key={type} data-selected={current.type === type}>
                <th>{model.label}</th>
                <td>{Math.round(model.speed)}</td>
                <td>{model.gunRate}</td>
                <td>{model.ammo || '∞'}</td>
                <td>{model.hasRails ? model.missiles || '∞' : '无'}</td>
                <td>{model.hp}</td>
              </tr>
            )
          })}
        </tbody>
      </table>
      <p>导弹锁定距离 {MISSILE_RANGE}。截击机锁定耗时 {lockTimes.interceptor} 秒，战斗机 {lockTimes.fighter} 秒。</p>
      <p>切换机型会重置巡航速度、转向速率和机炮射速。战斗机两翼交替前射，截击机由机头单炮前射。轰炸机三门前炮联射，射速按单炮计算，齐射消耗 3 发。机尾和机腹独立防御。副武器一次投下五枚对地炸弹。</p>
    </details>
  )
}
