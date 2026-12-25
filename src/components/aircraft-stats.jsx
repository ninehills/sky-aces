import { aircraft, loadout } from '../lib/aircraft.js'

export function AircraftStats({ settings }) {
  return (
    <details className="aircraft-stats">
      <summary>查看重生机型与属性</summary>
      <p>开局驾驶普通战斗机。每次重生等概率抽取机型。滑块以普通战斗机为基准，表内数值随设置变化。</p>
      <table aria-label="重生机型属性">
        <thead>
          <tr><th>机型</th><th>巡航</th><th>发/秒</th><th>备弹</th><th>导弹</th><th>生命</th></tr>
        </thead>
        <tbody>
          {aircraft.map(({ type }) => {
            const model = loadout(type, settings)
            return (
              <tr key={type}>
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
      <p>轰炸机的射速和备弹量仅计机头炮塔。机尾、机腹及两翼各有一座自动炮塔。</p>
    </details>
  )
}
