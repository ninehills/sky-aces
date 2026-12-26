import { useImperativeHandle, useState } from 'react'
import { buttonName, useInput } from './input.jsx'
import { PixelIcon } from './pixel-icon.jsx'

const directions = ['正前','右前','右侧','右后','后方','左后','左侧','左前']
const stop = e => e.stopPropagation()
const cover = { onPointerDown: stop, onPointerUp: stop, onPointerMove: stop }

function navigation(report) {
  const { bearing, altitude, range } = report
  const direction = directions[Math.round(bearing * 4 / Math.PI) & 7]
  const delta = altitude > 22 ? '升高' : altitude < -22 ? '降低' : '平飞'
  return direction + ' ' + range + '  ·  ' + delta
}

function Status({ report, onSelect }) {
  const { device, pad } = useInput()
  const { stage, nodes, remaining, exposed, selected, hp, hpMax, active, stock, warning, alert, ripple } = report
  const shield = stage === 'shield'
  const prompt = pad ? buttonName(device,6) : device === 'touch' ? '点按' : 'Q'
  if (stage === 'withdraw') return (
    <div className="boss-incoming" role="status">
      <b>敌机正在撤离</b><span>发现超大型目标　·　准备迎战</span>
    </div>
  )
  if (stage === 'fall' || stage === 'victory') return null
  return (
    <section className="carrier-hud pixel-box" data-shield={shield} data-hit={ripple}
      aria-label="空中母舰作战状态">
      <div className="carrier-row">
        <b><PixelIcon name="carrier" scale={1} />空中母舰</b>
        <span className="barrier-label"><PixelIcon name={shield ? 'shield' : 'fire'} scale={1} />
          {shield ? '护盾 ' + remaining + '/5' : '舰体 ' + hp + '/' + hpMax}</span>
        <span className="drone-meter" aria-label={'无人机在空 ' + active + ' 架，待命 ' + stock + ' 架'}>
          <PixelIcon name="drone" scale={1} />{active} <i>在空</i>　{stock} <i>待命</i>
        </span>
      </div>
      {shield ? <div className="node-strip" aria-label="护盾发生器">
        {nodes.map(({ hp, hpMax, vulnerable }, i) => (
          <div key={i} data-open={vulnerable} data-destroyed={!hp}
            aria-label={'节点 ' + (i+1) + (vulnerable ? ' 可攻击 ' + hp + '/' + hpMax : hp ? ' 受保护' : ' 已摧毁')}>
            <b>{i+1}</b>
            <span><i style={{ width: hp*100/hpMax + '%' }} /></span>
            <PixelIcon name={vulnerable ? 'target' : hp ? 'sealed' : 'close'} scale={1} />
          </div>
        ))}
      </div> :
      <div className="carrier-life" role="progressbar" aria-label="舰体耐久" aria-valuenow={hp} aria-valuemax={hpMax} aria-valuemin="0">
        <i style={{ width: hp*100/hpMax + '%' }} />
      </div>}
      <div className="carrier-route">
        <strong>{shield ? '攻击节点 ' + (exposed + 1) : '击沉母舰'}</strong>
        <span>{navigation(report)}</span>
        {shield && <button {...cover} aria-pressed={selected >= 0} onClick={onSelect}
          aria-label="优先锁定暴露的发生器"><kbd>{prompt}</kbd>{selected >= 0 ? '节点优先' : '自由瞄准'}</button>}
      </div>
      {(warning || alert) && <div className="carrier-alert" data-threat={!!warning} role="status">
        {warning < 0 ? '无人机导弹锁定中' : warning ? '防空导弹锁定中　·　' + warning + ' 号阵地' : alert}
      </div>}
    </section>
  )
}

export function CarrierHud({ ref, scene }) {
  const [report, setReport] = useState(null)
  useImperativeHandle(ref, () => {
    let last = -Infinity, key = ''
    return (next, now, force) => {
      if (!force && now - last < 100) return
      last = now
      const data = next.objective
      const sig = data ? [data.stage, data.remaining, data.hp, data.currentHp, data.selected, data.active, data.stock,
        data.warning, data.alert, data.ripple, navigation(data)].join('|') : ''
      if (key === sig) return
      setReport(data)
      key = sig
    }
  }, [])
  return report && <Status report={report} onSelect={() => scene.current?.selectNode()} />
}
