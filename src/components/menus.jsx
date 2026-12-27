import { useEffect, useRef, useState } from 'react'
import { buttonName, PadKey, useControllerLayer, useInput } from './input.jsx'
import { version } from '../../package.json'
import { aircraft, byType } from '../lib/aircraft.js'
import { baseline, upgradedLoadout } from '../lib/perks.js'
import { SortieBreakdown } from './sortie-breakdown.jsx'
import { CareerSummary } from './career.jsx'
import { GameModes } from './game-modes.jsx'
import { Brand } from './brand.jsx'
import { PixelIcon as Icon } from './pixel-icon.jsx'
import { FlightHelp } from './flight-help.jsx'
import { optionLabels } from '../controls.js'
import { MapChart } from './map-chart.jsx'
import { LaunchConditions, LaunchDialog } from './launch-conditions.jsx'
import { Showcase } from './showcase.jsx'
import { AircraftPreview } from './aircraft-counter.jsx'

const suppress = event => event.stopPropagation()
export const capture = { onPointerDown: suppress, onPointerUp: suppress, onPointerMove: suppress, onPointerCancel: suppress }

export function Command({ label, icon, onClick, shortcut, padButton, show = false, pressed }) {
  const { device, pad } = useInput()
  const key = pad ? buttonName(device, padButton) : shortcut
  return (
    <button type="button" className="command pixel-box" aria-label={label} aria-pressed={pressed}
      title={key ? label + '  ' + key : label} onClick={onClick}>
      <Icon name={icon} />{show && <span>{label}</span>}
      {padButton != null && <PadKey index={padButton} />}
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

export function MenuButton({ icon, label, action, shortcut, padButton, selected, primary = false, disabled = false }) {
  const { pad } = useInput()
  return (
    <button aria-label={label} data-selected={selected || undefined} className={'arcade-button' + (primary ? ' primary' : '')} onClick={action} disabled={disabled}>
      <Icon name={icon} />
      <span>{label}</span>
      {pad ? padButton != null && <PadKey index={padButton} /> : shortcut && <kbd aria-hidden="true">{shortcut}</kbd>}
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

export function Hangar({ map, settings, controls, launch, update, loading, record, mode, selectMode, showBoard, draft, configure, save }) {
  const [manual, setManual] = useState(false)
  const [shortcut, setShortcut] = useState('')
  const { input } = useInput()
  const current = settings.playerType
  function swap(dir) {
    update('playerType', types[(types.indexOf(current) + dir + types.length) % types.length])
  }
  const train = () => launch(true)
  const open = (field = '') => {
    setShortcut(field)
    configure({ practiceBoss: 'carrier', ...settings })
  }
  const challenge = () => {
    selectMode('boss')
    open()
  }
  const begin = () => open()
  const keys = useRef(null)
  keys.current = event => {
    if (controls.open || draft || event.repeat || event.metaKey || event.altKey || event.ctrlKey) return
    if (event.code === 'KeyI' || manual && event.code === 'Escape') {
      event.preventDefault()
      setManual(!manual)
      return
    }
    if (manual) return
    if (event.code === 'KeyL') return showBoard()
    if (event.code === 'KeyB') return challenge()
    if (event.code === 'KeyN') return selectMode('normal')
    if (event.code === 'ArrowLeft' || event.code === 'ArrowRight') swap(event.code === 'ArrowLeft' ? -1 : 1)
    if (event.code === 'KeyT') train()
    if (event.code === 'Enter' || event.code === 'Space') {
      if (event.target.closest('button, a') && !event.target.closest('.pick-plane')) return
      event.preventDefault()
      begin()
    }
  }
  const commands = useRef(null)
  commands.current = frame => {
    if (controls.open || manual || draft) return
    if (frame.pressed(1)) return showBoard()
    if (frame.pressed(6)) return selectMode('normal')
    if (frame.pressed(7)) return challenge()
    if (frame.pressed(4)) return open('terrain')
    if (frame.pressed(11)) return open('startHour')
    if (frame.pressed(5)) return open('initialWeather')
    if (frame.pressed(0) || frame.pressed(9)) return begin()
    if (frame.pressed(2) || frame.pressed(8)) return train()
    if (frame.pressed(3)) return controls.toggle()
    if (frame.pressed(10)) return setManual(true)
    if (frame.direction === 'left' || frame.direction === 'right') swap(frame.direction === 'left' ? -1 : 1)
  }
  useEffect(() => {
    const handler = event => keys.current(event)
    window.addEventListener('keydown', handler)
    function readPad(now) {
      const frame = input.read(now)
      if (frame) commands.current(frame)
      raf = requestAnimationFrame(readPad)
    }
    let raf = requestAnimationFrame(readPad)
    return () => {
      window.removeEventListener('keydown', handler)
      cancelAnimationFrame(raf)
    }
  }, [input])

  return (
    <section className="hangar" aria-label="主菜单" data-open={controls.open}>
      {map && <Showcase settings={{ ...settings, ...map.settings }} map={map} />}
      <div className="hangar-shade" />
      {!manual && (
        <>
          <div className="hangar-tools">
            <Command label="排行榜" icon="trophy" shortcut="L" padButton={1} show onClick={showBoard} />
            <DisplayControls controls={controls} />
            <Command label="操作说明" icon="help" shortcut="I" padButton={10} onClick={() => setManual(true)} />
          </div>
          <Brand />
          <small className="hangar-version">v{version}</small>
          <div className="launch-area">
            <GameModes mode={mode} normal={() => selectMode('normal')} challenge={challenge} />
            <div className="launch-line">
              <div className="pick-plane pixel-box">
                <button aria-label="上一架飞机" onClick={() => swap(-1)}><Icon name="left" /></button>
                <span aria-live="polite">
                  <Icon name={current === 'random' ? 'restart' : 'ally-' + current} />
                  {current === 'random' ? '随机重生' : byType[current].label}
                </span>
                <button aria-label="下一架飞机" onClick={() => swap(1)}><Icon name="right" /></button>
              </div>
              <LaunchConditions settings={settings} open={open}/>
            </div>
            <div className="launch-buttons">
              <MenuButton icon="training" label="飞行训练" padButton={2} action={train} disabled={loading} />
              <MenuButton icon={mode === 'normal' ? 'play' : 'carrier'} label={mode === 'normal' ? '开始飞行' : '选择 BOSS'} action={begin} primary shortcut="ENTER" padButton={0} disabled={loading} />
              <MenuButton icon="panel" label="参数设置" padButton={3} action={controls.toggle} />
            </div>
          </div>
          {!!record.lifetime && <Record record={record} />}
        </>
      )}
      {draft && <LaunchDialog {...{ map, loading, mode, shortcut, draft, configure, settings }}
        cancel={() => configure(null)} confirm={shortcut ? save : values => launch(false, mode === 'boss' ? values.practiceBoss : null, values)}/>}
      {manual && <FlightHelp params={settings}
        model={upgradedLoadout(current === 'random' ? 'fighter' : current, settings, baseline)} close={() => setManual(false)} />}
    </section>
  )
}

export function PauseMenu({ career, command, score, match, sortie, map, location, region, record, model, resume, home, restart, help, settings, training, controls }) {
  const { pad } = useInput()
  const [selected, select] = useState(0)
  const options = [
    ['play', '继续飞行', resume],
    ['panel', '参数设置', settings],
    ['help', '操作说明', help],
    ['restart', training ? '重新训练' : '重新开始', restart],
    ['home', '返回主菜单', home],
  ]
  useControllerLayer(frame => {
    if (frame.pressed(1) || frame.pressed(9)) return resume()
    if (frame.pressed(2) || frame.pressed(10)) return help()
    if (frame.pressed(3)) return settings()
    if (frame.pressed(0)) return options[selected][2]()
    const moves = {
      up: [3, 0, 0, 1, 2], down: [1, 3, 4, 0, 0],
      left: [0, 2, 1, 4, 3], right: [0, 2, 1, 4, 3],
    }
    if (frame.direction) select(moves[frame.direction][selected])
  })
  return (
    <div className="modal-shade" {...capture}>
      <div className="pause-menu pixel-box" role="dialog" aria-label="游戏暂停">
        <div className="pause-heading"><Icon name="pause" /> 暂停飞行 <DisplayControls controls={controls} /></div>
        <section className="position-map" aria-label="飞行位置">
          <div><Icon name="map" />{optionLabels[region]}<span>种子 {map.settings.seed}</span></div>
          <MapChart map={map} location={location} />
          <div>起飞地形<span>{optionLabels[map.settings.terrain]}</span></div>
        </section>
        <div className="sortie">
          <AircraftPreview type={model} />
          <div>
            <h2>{byType[model].label}</h2>
            击落 <b>{score.total}</b> 架　最高 <b>{score.best}</b> 连杀
          </div>
        </div>
        {!training && <CareerSummary career={career} command={command} model={model} match={match} />}
        {!training && sortie && <SortieBreakdown report={sortie} />}
        <Record record={record} />
        <div className="pause-options">
          {options.map(([icon, label, action], i) => (
            <MenuButton key={icon} icon={icon} label={label} action={action} primary={i === 0}
              selected={pad && selected === i} shortcut={i === 0 ? 'ESC' : null}
              padButton={selected === i ? 0 : [9, 3, 2][i]} />
          ))}
        </div>
      </div>
    </div>
  )
}
