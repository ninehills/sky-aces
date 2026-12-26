import { useLayoutEffect, useRef } from 'react'
import { optionLabels } from '../controls.js'
import { createEncounter, startCarrier } from '../lib/carrier/encounter.js'
import { createCarrierRenderer } from '../lib/carrier/renderer.js'
import { PixelIcon } from './pixel-icon.jsx'
import { useControllerLayer, PadKey, useInput } from './input.jsx'

export function GameModes({ mode, normal, challenge }) {
  const { pad } = useInput()
  return (
    <div className="mode-options pixel-box" role="group" aria-label="游戏模式">
      <button aria-label="正常模式" aria-pressed={mode === 'normal'} onClick={normal} title="逐级晋升，迎战空中母舰">
        <PixelIcon name="medal" />正常模式{pad ? <PadKey index={6} /> : <kbd>N</kbd>}
      </button>
      <button aria-label="BOSS 战" aria-pressed={mode === 'boss'} onClick={challenge} title="自动升至上将，直接挑战 BOSS">
        <PixelIcon name="carrier" />BOSS 战{pad ? <PadKey index={7} /> : <kbd>B</kbd>}
      </button>
    </div>
  )
}

function CarrierPreview() {
  const ref = useRef(null)
  useLayoutEffect(() => {
    const canvas = ref.current
    const ctx = canvas.getContext('2d')
    const W = canvas.width, H = canvas.height
    const image = ctx.createImageData(W,H)
    const fb = new Uint32Array(image.data.buffer)
    const zbuf = new Float32Array(fb.length)
    const battle = createEncounter([])
    startCarrier(battle, { x:0, y:0, z:110, yaw:0 }, 1500)
    for (const n of battle.nodes) n.state = 3
    const draw = createCarrierRenderer()
    const { j } = battle.body
    const frame = {
      W,H,fb,zbuf, colLo:0,colHi:W,rowLo:0,rowHi:H, vCx:W/2,vCy:H/2-7, vQ:1/1080,vS:W/755,vTan:0.54,
      cam:{x:j.x,y:j.y,alt:j.z}, project: () => null,
    }
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches
    let last = -Infinity, raf
    const paint = t => {
      if (!still) raf = requestAnimationFrame(paint)
      if (t - last < 1000 / 24) return
      last = t
      battle.clock = t / 1000
      frame.vYaw = -j.yaw + 0.30 * Math.sin(t * 0.00068) + 0.06
      frame.vCos = Math.cos(frame.vYaw)
      frame.vSin = Math.sin(frame.vYaw)
      fb.fill(0)
      zbuf.fill(1e9)
      draw(frame, battle, { shade:0 }, { night:0 }, battle.clock)
      ctx.putImageData(image, 0, 0)
    }
    paint(0)
    return () => cancelAnimationFrame(raf)
  }, [])
  return <canvas className="boss-profile" width="336" height="112" aria-label="空中母舰预览" role="img" ref={ref} />
}

const targets = [
  { id: 'carrier', name: '空中母舰', preview: CarrierPreview, weapons: ['5 个护盾节点', '20 座炮塔', '5 套防空导弹', '80 架无人机'] },
]

export function BossChooser({ level, loading, launch, close }) {
  const panel = useRef(null)
  const { pad } = useInput()
  useLayoutEffect(() => {
    const dialog = panel.current
    dialog.showModal()
    dialog.querySelector('.boss-card')?.focus()
    return () => dialog.close()
  }, [])
  useControllerLayer(frame => {
    if (frame.pressed(1)) return close()
    if (!loading && (frame.pressed(0) || frame.pressed(9))) panel.current.querySelector('.boss-card:focus, .boss-card:only-of-type')?.click()
  })
  return (
    <dialog ref={panel} className="boss-chooser" aria-labelledby="boss-title" onCancel={close} onKeyDown={e => e.stopPropagation()}>
      <header>
        <h2 id="boss-title">选择 BOSS</h2>
        <span>{optionLabels[level]}难度</span>
        <button aria-label="关闭选择" onClick={close}><PixelIcon name="close" /></button>
      </header>
      <div className="boss-options">
        {targets.map(({ id, preview: Preview, name, weapons }, i) => (
          <button className="boss-card" key={id} aria-label={'挑战' + name} disabled={loading} onClick={() => launch(id)}>
            <span className="target-number">NO. {String(i+1).padStart(2, '0')}</span>
            <Preview />
            <strong>{name}</strong>
            <span className="loadout">{weapons.map(w => <span key={w}>{w}</span>)}</span>
            <span className="boss-start">
              <PixelIcon name="play" />{loading ? '准备中' : '开始挑战'} {pad ? <PadKey index={0} /> : <kbd>ENTER</kbd>}
            </span>
          </button>
        ))}
      </div>
      <footer>自动晋升上将　·　预设被动　·　体验成绩不计榜</footer>
    </dialog>
  )
}
