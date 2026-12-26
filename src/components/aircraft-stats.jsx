import { aircraft, loadout } from '../lib/aircraft.js'

export function AircraftStats({ settings }) {
  return (
    <details className="aircraft-stats">
      <summary>查看机型属性</summary>
      <p>随机模式以普通战斗机开局，每次重生随机选机。指定机型后立即换机，重生时沿用。教程固定使用普通战斗机。</p>
      <table aria-label="玩家机型属性">
        <thead>
          <tr><th>机型</th><th>巡航</th><th>发/秒</th><th>备弹</th><th>导弹</th><th>生命</th></tr>
        </thead>
        <tbody>
          {aircraft.map(({ type }) => {
            const model = loadout(type, settings)
            return (
              <tr key={type} data-selected={settings.playerType === type}>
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
      <p>参数以普通战斗机为基准。战斗机两翼交替前射，截击机由机头单炮前射。轰炸机三门前炮联射，射速按单炮计算，齐射消耗 3 发。机尾和机腹独立防御。</p>
    </details>
  )
}
