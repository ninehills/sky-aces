import { useEffect, useRef, useState } from 'react'
import { aircraft, byType, loadout } from '../lib/aircraft.js'
import { SortieBreakdown } from './sortie-breakdown.jsx'
import { Brand } from './brand.jsx'
import { PixelIcon as Icon } from './pixel-icon.jsx'
import { FlightHelp } from './flight-help.jsx'
import { Showcase } from './showcase.jsx'
import { AircraftPreview } from './aircraft-counter.jsx'

const suppress = event => event.stopPropagation()
export const capture = { onPointerDown: suppress, onPointerUp: suppress, onPointerMove: suppress, onPointerCancel: suppress }

export function Command({ label, icon, onClick, shortcut, show = false, pressed }) {
  return (
    <button type="button" className="command pixel-box" aria-label={label} aria-pressed={pressed}
      title={shortcut ? label + '  ' + shortcut : label} onClick={onClick}>
      <Icon name={icon} />{show && <span>{label}</span>}
    </button>
  )
}

export function DisplayControls({ controls }) {
  const { sound, toggleSound, full, fullscreen } = controls
  return (
    <>
      <Command label={sound ? '静音' : '开启声音'} shortcut="U" icon={sound ? 'sound' : 'mute'} onClick={toggleSound} />
      {fullscreen && <Command label={full ? '退出全屏' : '全屏'} shortcut="V" icon={full ? 'window' : 'full'} onClick={fullscreen} />}
    </>
  )
}

export function MenuButton({ icon, label, action, shortcut, primary = false, disabled = false }) {
  return (
    <button aria-label={label} className={'arcade-button' + (primary ? ' primary' : '')} onClick={action} disabled={disabled}>
      <Icon name={icon} />
      <span>{label}</span>
      {shortcut && <kbd aria-hidden="true">{shortcut}</kbd>}
    </button>
  )
}

export function Record({ record }) {
  return (
    <div className="record">
      <Icon name="medal" />
      <span>单次最高 <b>{record.kills}</b></span>
      <span>最高连杀 <b>{record.chain}</b></span>
      <span>累计击落 <b>{record.lifetime}</b></span>
    </div>
  )
}

const types = ['random', ...aircraft.map(a => a.type)]

export function Hangar({ map, settings, controls, launch, update, loading, record }) {
  const [manual, setManual] = useState(false)
  const [input, setInput] = useState(() => matchMedia('(pointer: coarse)').matches ? 'touch' : 'pointer')
  const current = settings.playerType
  function swap(dir) {
    update('playerType', types[(types.indexOf(current) + dir + types.length) % types.length])
  }
  const train = () => launch(true)
  const begin = () => launch(false)
  const keys = useRef(null)
  keys.current = event => {
    if (controls.open || event.repeat || event.metaKey || event.altKey || event.ctrlKey) return
    if (event.code === 'KeyI' || manual && event.code === 'Escape') {
      event.preventDefault()
      setManual(!manual)
      return
    }
    if (manual) return
    if (event.code === 'ArrowLeft' || event.code === 'ArrowRight') swap(event.code === 'ArrowLeft' ? -1 : 1)
    if (event.code === 'KeyT') train()
    if (event.code === 'Enter' || event.code === 'Space') {
      if (event.target.closest('button, a') && !event.target.closest('.pick-plane')) return
      event.preventDefault()
      begin()
    }
  }
  const pad = useRef(null)
  pad.current = b => {
    if (controls.open) return
    if (manual) {
      if (b === 1 || b === 9) setManual(false)
      return
    }
    if (b === 0 || b === 9) begin()
    if (b === 8) train()
    if (b === 14 || b === 15) swap(b === 14 ? -1 : 1)
  }
  useEffect(() => {
    const handler = event => keys.current(event)
    window.addEventListener('keydown', handler)
    let prev
    let raf = 0
    function readPad() {
      let gp
      try {
        gp = Array.from(navigator.getGamepads?.() ?? []).find(g => g?.connected)
      } catch {
        return
      }
      const buttons = gp?.buttons.map(b => b.pressed) ?? []
      if (prev) buttons.forEach((value, i) => {
        if (value && !prev[i]) pad.current(i)
      })
      prev = buttons
      raf = requestAnimationFrame(readPad)
    }
    readPad()
    return () => {
      window.removeEventListener('keydown', handler)
      cancelAnimationFrame(raf)
    }
  }, [])

  return (
    <section className="hangar" aria-label="主菜单" data-open={controls.open}>
      {map && <Showcase settings={settings} map={map} />}
      <div className="hangar-shade" />
      {!manual && (
        <>
          <div className="hangar-tools">
            <DisplayControls controls={controls} />
            <Command label="操作说明" icon="help" shortcut="I" onClick={() => setManual(true)} />
          </div>
          <Brand />
          <div className="launch-area">
            <div className="pick-plane pixel-box">
              <button aria-label="上一架飞机" onClick={() => swap(-1)}><Icon name="left" /></button>
              <span aria-live="polite">
                <Icon name={current === 'random' ? 'restart' : 'ally-' + current} />
                {current === 'random' ? '随机重生' : byType[current].label}
              </span>
              <button aria-label="下一架飞机" onClick={() => swap(1)}><Icon name="right" /></button>
            </div>
            <div className="launch-buttons">
              <MenuButton icon="training" label="飞行训练" action={train} disabled={loading} />
              <MenuButton icon="play" label="开始飞行" action={begin} primary shortcut="ENTER" disabled={loading} />
              <MenuButton icon="panel" label="参数设置" action={controls.toggle} />
            </div>
          </div>
          {!!record.lifetime && <Record record={record} />}
        </>
      )}
      {manual && <FlightHelp lessonFor={input} setLessonFor={setInput} params={settings}
        ammo={loadout(current === 'random' ? 'fighter' : current, settings)} close={() => setManual(false)} />}
    </section>
  )
}

export function PauseMenu({ score, sortie, record, model, resume, home, restart, help, settings, training, controls }) {
  return (
    <div className="modal-shade" {...capture}>
      <div className="pause-menu pixel-box" role="dialog" aria-label="游戏暂停">
        <div className="pause-heading"><Icon name="pause" /> 暂停飞行 <DisplayControls controls={controls} /></div>
        <div className="sortie">
          <AircraftPreview type={model} />
          <div>
            <h2>{byType[model].label}</h2>
            击落 <b>{score.total}</b> 架　最高 <b>{score.best}</b> 连杀
          </div>
        </div>
        {!training && sortie && <SortieBreakdown report={sortie} />}
        <Record record={record} />
        <div className="pause-options">
          <MenuButton icon="play" label="继续飞行" shortcut="ESC" action={resume} primary />
          <MenuButton icon="panel" label="参数设置" action={settings} />
          <MenuButton icon="help" label="操作说明" action={help} />
          <MenuButton icon="restart" label={training ? '重新训练' : '重新开始'} action={restart} />
          <MenuButton icon="home" label="返回主菜单" action={home} />
        </div>
      </div>
    </div>
  )
}
