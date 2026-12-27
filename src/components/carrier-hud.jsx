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

function orders(r) {
  if (r.action === 'beam' && r.cover >= 0) return '导弹兽挡下主炮 · 无冲击波'
  if (r.action === 'beam' || (r.wave >= 0 && !r.wavePassed)) {
    const cue = r.clearance > r.safeHeight ? '保持高度' : '爬升或翻滚'
    return '冲击波 · 离地 ' + r.clearance + ' / ' + (r.safeHeight + 1) + ' · ' + cue
  }
  if (r.action === 'lock') {
    if (r.cover >= 0) return '已对齐 · 保持在导弹兽后方'
    if (r.phase === 3) return '横向转弯或打断　' + r.charge + ' / ' + r.interrupt
    return '主炮锁向 · 立即横向转弯'
  }
  if (r.action === 'track' && r.cover >= 0) return '主炮对准导弹兽 · 保持航向'
  if (r.action === 'track' && r.phase === 3) return '攻击核心打断主炮　' + r.charge + ' / ' + r.interrupt
  if (r.action === 'track') return r.active ? '主炮跟踪 · 引向导弹兽' : '主炮跟踪 · 等待锁向'
  if (r.alert) return r.alert
  if (r.scan) return '肩炮瞄准 · 改变高度'
  if (r.tracking >= 0) return (r.tracking === 6 ? '背部弹舱' : '导弹兽 ' + (r.tracking+1)) + ' · 准备齐射'
  if (r.action === 'vent') return '核心暴露 · 集中攻击'
  return r.phase === 1 ? '击毁导弹兽可减缓齐射' : r.guns ? '摧毁肩炮可阻止扫射' : ''
}

function DragonHud({ report:r, prompt, onSelect }) {
  const warn = orders(r)
  const open = r.action === 'vent'
  const timer = r.action === 'rest' ? '' : (Math.ceil(r.left*10)/10).toFixed(1) + 's'
  const state = { rest:'装甲', track:'追踪', lock:'锁向', beam:'主炮', vent:'核心' }[r.action]
  return <section className="carrier-hud dragon-hud pixel-box" data-shield={!open} data-hit={r.ripple} aria-label="烛龙作战状态">
    <div className="carrier-row">
      <b><PixelIcon name="dragon" scale={1}/>烛龙 {['Ⅰ','Ⅱ','Ⅲ'][r.phase-1]}</b>
      <span className="barrier-label">{Math.ceil(r.hp)} / {r.hpMax}</span>
      <span className="drone-meter">导弹兽 {r.active}　肩炮 {r.guns}</span>
    </div>
    <div className="carrier-life" role="progressbar" aria-label="烛龙耐久" aria-valuenow={Math.ceil(r.hp)} aria-valuemax={r.hpMax} aria-valuemin="0">
      <i style={{width:r.hp*100/r.hpMax+'%'}} />
    </div>
    <div className="carrier-route">
      <strong>{state} {timer}</strong>
      <span>{navigation(r)}</span>
      <button {...cover} aria-pressed={r.selected >= 0} onClick={onSelect} aria-label="切换地面目标">
        <kbd>{prompt}</kbd>{r.selected >= 0 ? r.label + (r.selected < r.nodes.length ? ' ' + Math.ceil(r.currentHp) : '') : '切换目标'}
      </button>
    </div>
    {warn && <div className="carrier-alert" data-threat={r.action === 'lock' && r.cover < 0 || (r.action === 'beam' && r.cover < 0 || r.wave >= 0 && !r.wavePassed) && r.clearance <= r.safeHeight} role="status">{warn}</div>}
  </section>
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
  if (report.kind === 'zhulong') return <DragonHud report={report} prompt={prompt} onSelect={onSelect}/>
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
        data.kind, data.action, Math.ceil(data.left*10), data.tracking, data.scan, data.cover, data.charge, data.wavePassed, data.wave >= 0 || data.action === 'beam' ? data.clearance : '',
        data.warning, data.alert, data.ripple, navigation(data)].join('|') : ''
      if (key === sig) return
      setReport(data)
      key = sig
    }
  }, [])
  return report && <Status report={report} onSelect={() => scene.current?.selectNode()} />
}
