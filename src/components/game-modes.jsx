import { useLayoutEffect, useRef } from 'react'
import { createEncounter, startCarrier } from '../lib/carrier/encounter.js'
import { createCarrierRenderer } from '../lib/carrier/renderer.js'
import { startDragon } from '../lib/zhulong/encounter.js'
import { createDragonRenderer } from '../lib/zhulong/renderer.js'
import { PixelIcon } from './pixel-icon.jsx'
import { PadKey, useInput } from './input.jsx'

export function GameModes({ mode, normal, challenge }) {
  const { pad } = useInput()
  return (
    <div className="mode-options pixel-box" role="group" aria-label="游戏模式">
      <button aria-label="正常模式" aria-pressed={mode === 'normal'} onClick={normal} title="逐级晋升，迎战最终 BOSS">
        <PixelIcon name="medal" />正常模式{pad ? <PadKey index={6} /> : <kbd>N</kbd>}
      </button>
      <button aria-label="BOSS 战" aria-pressed={mode === 'boss'} onClick={challenge} title="自动升至上将，直接挑战 BOSS">
        <PixelIcon name="carrier" />BOSS 战{pad ? <PadKey index={7} /> : <kbd>B</kbd>}
      </button>
    </div>
  )
}

export function BossPreview({ id, name }) {
  const ref = useRef(null)
  useLayoutEffect(() => {
    const canvas = ref.current
    const ctx = canvas.getContext('2d')
    const W = canvas.width, H = canvas.height
    const image = ctx.createImageData(W,H)
    const fb = new Uint32Array(image.data.buffer)
    const zbuf = new Float32Array(fb.length)
    const dragon = id === 'zhulong'
    const battle = createEncounter([], id)
    const me = { x:0, y:0, z:110, yaw:0 }
    if (dragon) {
      startDragon(battle, { player:{ j:me }, groundAt:() => 0, difficulty:'medium' })
      battle.arrival = -1
      for (const b of battle.beasts) b.state = 2
    } else {
      startCarrier(battle, me, 1500)
      for (const n of battle.nodes) n.state = 3
    }
    const draw = dragon ? createDragonRenderer() : createCarrierRenderer()
    const { j } = battle.body
    const frame = {
      W,H,fb,zbuf, colLo:0,colHi:W,rowLo:0,rowHi:H, vCx:W/2,vCy:H/2-7, vQ:1/1080,vS:W/755,vTan:0.54,
      cam:{x:j.x,y:j.y,alt:j.z}, project: () => null,
    }
    if (dragon) Object.assign(frame, { vS:0.69, vCy:63, vTan:0.23, vQ:1/590 })
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches
    let last = -Infinity, raf
    const paint = t => {
      if (!still) raf = requestAnimationFrame(paint)
      if (t - last < 1000 / 24) return
      last = t
      battle.clock = t / 1000
      frame.vYaw = -j.yaw + 0.30 * Math.sin(t * 0.00068) + (dragon ? Math.PI + 0.92 : 0.06)
      frame.vCos = Math.cos(frame.vYaw)
      frame.vSin = Math.sin(frame.vYaw)
      fb.fill(0)
      zbuf.fill(1e9)
      draw(frame, battle, { shade:0 }, { night:0 }, battle.clock)
      ctx.putImageData(image, 0, 0)
    }
    paint(0)
    return () => cancelAnimationFrame(raf)
  }, [id])
  return <canvas className="boss-profile" width="336" height="112" aria-label={name+'预览'} role="img" ref={ref} />
}
