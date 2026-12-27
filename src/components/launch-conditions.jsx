import { useLayoutEffect, useRef, useState } from 'react'
import { defaults, optionLabels, terrains } from '../controls.js'
import { aircraft } from '../lib/aircraft.js'
import { bosses, climates, rollAll, setChoice, shuffled } from '../lib/departure.js'
import { fixedHours } from '../lib/eject/daylight.js'
import { LEAGUES } from '../lib/leaderboard.js'
import { AircraftPreview } from './aircraft-counter.jsx'
import { BossPreview } from './game-modes.jsx'
import { MapChart } from './map-chart.jsx'
import { useControllerLayer, PadKey, useInput } from './input.jsx'
import { PixelIcon } from './pixel-icon.jsx'
import { NumberEntry } from './number-entry.jsx'

const presets = [[6, '清晨'], [12, '正午'], [18, '黄昏'], [23, '夜晚']]
const clock = h => String(Math.floor(h)).padStart(2, '0') + ':' + String(Math.round(h * 60) % 60).padStart(2, '0')
const difficulty = [...LEAGUES, 'random']
const opponents = [...bosses, 'random']
const fields = {
  playerType: ['玩家机型', [...aircraft.map(a => a.type), 'random']],
  terrain: ['起飞地形', ['shuffle', ...terrains]],
  startHour: ['起飞时间', [...Array.from({ length: 24 }, (_, h) => h), 'random']],
  initialWeather: ['初始天气', [...climates, 'random']],
  finalBoss: ['最终 BOSS', opponents],
  practiceBoss: ['挑战 BOSS', opponents],
  enemyDifficulty: ['敌军难度', difficulty],
  allyDifficulty: ['友军难度', difficulty],
  seed: ['地图种子'],
}
const shortcuts = [['terrain',4], ['startHour',11], ['initialWeather',5]]

function valueOf(settings, key) {
  if (shuffled(settings, key)) return 'random'
  if (key === 'startHour') return fixedHours[settings.timeOfDay] ?? settings.startHour
  if (key === 'initialWeather') return !settings.clouds ? 'clear' : settings.weather === 'auto' ? settings.initialWeather : settings.weather
  return settings[key]
}

function BossOption({ id }) {
  if (id === 'random') return <><PixelIcon name="dice" scale={4}/><strong>随机</strong></>
  return <>
    <BossPreview id={id} name={optionLabels[id]}/>
    <strong>{optionLabels[id]}</strong>
    <small>{id === 'carrier' ? '分区护盾 · 无人机' : '导弹兽 · 激光主炮'}</small>
  </>
}

function Field({ name, active, focus, note, children }) {
  return <fieldset data-field={name} data-current={active === name} onFocus={() => focus(name)}>
    <legend>{fields[name][0]}<span>{note}</span></legend>
    {children}
  </fieldset>
}

export function LaunchDialog({ mode, shortcut, draft, settings, configure, map, loading, cancel, confirm }) {
  const practice = mode === 'boss'
  const boss = practice ? 'practiceBoss' : 'finalBoss'
  const [row, focus] = useState(shortcut || (practice ? boss : 'playerType'))
  const dialog = useRef(null)
  const navigating = useRef(true)
  const { pad, device } = useInput()
  const touch = device === 'touch'
  const rows = Object.keys(fields).filter(key => key === boss || !key.endsWith('Boss'))
  const hour = valueOf(draft, 'startHour')
  const weather = valueOf(draft, 'initialWeather')
  const randomSeed = shuffled(draft, 'seed')
  const active = { active: row, focus }
  const select = (key, value) => configure(old => setChoice(old, key, value, defaults.clouds))
  const randomize = () => {
    navigating.current = !touch
    configure(rollAll(draft, boss, defaults.clouds))
  }
  const accept = () => {
    const tuning = settings.playerType === draft.playerType ? settings.tuning : null
    confirm({ ...draft, tuning })
  }
  const move = direction => {
    navigating.current = true
    const delta = direction === 'up' || direction === 'left' ? -1 : 1
    if (direction === 'down' || direction === 'up') return focus(rows[(rows.indexOf(row) + delta + rows.length) % rows.length])
    if (row === 'seed') return select(row, randomSeed ? draft.seed : 'random')
    const choices = fields[row][1]
    const value = valueOf(draft, row)
    const index = choices.indexOf(typeof value === 'number' ? Math.floor(value) : value)
    select(row, choices[(index + delta + choices.length) % choices.length])
  }
  useControllerLayer(frame => {
    if (frame.pressed(1)) return cancel()
    if (frame.pressed(0) || frame.pressed(9)) return accept()
    if (frame.pressed(2)) return randomize()
    if (frame.direction) move(frame.direction)
  })
  useLayoutEffect(() => {
    const node = dialog.current
    node.showModal()
    return () => node.close()
  }, [])
  useLayoutEffect(() => {
    if (!navigating.current) return
    navigating.current = false
    const field = dialog.current.querySelector('[data-field=' + row + ']')
    const target = field.querySelector('[aria-pressed=true], .seed-row button') ?? field.querySelector('input')
    target.focus({ preventScroll: true })
    field.scrollIntoView({ block: 'nearest' })
  }, [row, draft])
  function keys(e) {
    e.stopPropagation()
    if (e.target.type === 'number') return
    if (e.code.startsWith('Arrow')) {
      e.preventDefault()
      move(e.code.slice(5).toLowerCase())
    } else if (e.code === 'Enter' && !e.target.closest('header,footer')) {
      e.preventDefault()
      if (!e.repeat) accept()
    } else if (e.code === 'KeyX') {
      e.preventDefault()
      if (!e.repeat) randomize()
    }
  }
  function options(name, note) {
    const value = valueOf(draft, name)
    const isBoss = name === boss
    return <Field name={name} {...active} note={note}>
      <div className={'launch-choices ' + (isBoss ? 'boss-options' : '')}>
        {fields[name][1].map(id => {
          const random = id === 'random' || id === 'shuffle'
          const label = random ? '随机' : optionLabels[id]
          return <button type="button" key={id} aria-pressed={value === id}
            className={isBoss ? 'boss-card' : undefined} aria-label={(isBoss && practice ? '挑战' : fields[name][0] + ' ') + label}
            onClick={() => select(name, id)}>
            {isBoss ? <BossOption id={id}/> : <>
              {random ? <PixelIcon name="dice"/> : name === 'playerType' ? <AircraftPreview type={id}/> :
                name === 'initialWeather' && <PixelIcon name={'sky-' + id}/>}
              {label}
            </>}
          </button>
        })}
      </div>
    </Field>
  }
  const bossNote = draft[boss] === 'random' ? practice ? '出击时抽取' : '晋升上将时抽取' : practice ? '上将 · 预设被动' : '晋升上将后迎战'
  const startText = shortcut ? '保存设置' : practice ? '开始挑战' : '确认起飞'
  return (
    <dialog ref={dialog} aria-label="起飞设置" className={'launch-dialog pixel-box' + (practice ? ' boss-chooser' : '')}
      onKeyDown={keys} onCancel={cancel} onClick={e => { if (e.target === dialog.current) cancel() }}>
      <header><PixelIcon name="heading"/><h2>起飞设置</h2>
        <span>{practice ? 'BOSS 战 · 不计榜' : '正常模式'}</span>
        <button type="button" aria-label="取消起飞设置" onClick={cancel}><PixelIcon name="close"/><PadKey index={1}/></button>
      </header>
      <div className="launch-body">
        <section className="chart-column">
          <MapChart map={map} loading={loading} hiddenStart={randomSeed ? '随机地图' : draft.terrain === 'shuffle' ? '随机起飞位置' : ''}/>
          <Field name="seed" {...active} note={randomSeed ? '出击时生成' : ''}>
            <div className="seed-row">
              <NumberEntry id="launch-seed" label="地图种子" step={1} value={randomSeed ? '' : draft.seed} change={v => select('seed', v)}/>
              <button type="button" aria-pressed={randomSeed} aria-label="随机地图种子"
                onClick={() => select('seed', randomSeed ? draft.seed : 'random')}><PixelIcon name="dice"/>随机</button>
            </div>
          </Field>
          {options('enemyDifficulty')}
          {options('allyDifficulty')}
        </section>
        <section className="departure-fields">
          {options('playerType', draft.playerType === 'random' ? '起飞和重生时抽取' : '固定机型')}
          {options('terrain', draft.terrain === 'shuffle' ? '出击时抽取' : optionLabels[draft.terrain])}
          <Field name="startHour" {...active} note={(hour === 'random' ? '随机' : clock(hour)) + (draft.timeOfDay === 'auto' ? ' · 昼夜流转' : ' · 固定时段')}>
            <input aria-label="起飞小时" type="range" min="0" max="23" value={Math.floor(hour === 'random' ? draft.startHour : hour)}
              onChange={e => select('startHour', e.currentTarget.valueAsNumber)}/>
            <div className="launch-choices">
              {presets.map(([h, label]) => <button type="button" key={h} aria-pressed={h === hour} onClick={() => select('startHour', h)}>{label}</button>)}
              <button type="button" aria-label="起飞时间 随机" aria-pressed={hour === 'random'} onClick={() => select('startHour', 'random')}><PixelIcon name="dice"/>随机</button>
            </div>
          </Field>
          {options('initialWeather', optionLabels[weather] + (draft.weather === 'auto' ? ' · 自然演变' : ' · 固定天气'))}
          {options(boss, bossNote)}
        </section>
      </div>
      <footer>
        <button type="button" aria-label="全部随机" className="all-random" onClick={randomize}><PixelIcon name="dice"/>全部随机{pad ? <PadKey index={2}/> : !touch && <kbd>X</kbd>}</button>
        <span>{pad ? '上下选择项目 · 左右切换' : !touch && '方向键切换 · Esc 返回'}</span>
        <button type="button" aria-label={startText} className="launch-confirm" onClick={accept}><PixelIcon name="play"/>{startText}{pad ? <PadKey index={0}/> : !touch && <kbd>ENTER</kbd>}</button>
      </footer>
    </dialog>
  )
}

export function LaunchConditions({ settings, open }) {
  const hour = valueOf(settings, 'startHour')
  return shortcuts.map(([name, code]) => {
    const id = valueOf(settings, name)
    const icon = id === 'random' || id === 'shuffle' ? 'dice' : name === 'terrain' ? 'map' :
      name === 'startHour' ? hour >= 19 || hour < 6 ? 'sky-moon' : 'clock' : 'sky-' + id
    const label = fields[name][0], value = typeof id === 'number' ? clock(hour) : optionLabels[id]
    return <button type="button" key={name} className="launch-setting pixel-box" onClick={() => open(name)}
      aria-label={label + ' ' + value} aria-haspopup="dialog">
      <PixelIcon name={icon}/>
      <span><small>{label}</small>{value}</span>
      <PadKey index={code}/>
    </button>
  })
}
