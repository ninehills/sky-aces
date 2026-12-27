import { useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import FighterJetEject from './components/fighter-jet-eject.jsx'
import { useTerrain } from './components/use-terrain.js'
import { InputProvider } from './components/input.jsx'
import { Hangar } from './components/menus.jsx'
import { Scoreboard } from './components/scoreboard.jsx'
import { createLeaderboard } from './lib/leaderboard.js'
import { Controls } from './components/controls.jsx'
import { defaults, terrains, tunable } from './controls.js'
import { aircraft, countAvailable, byType } from './lib/aircraft.js'
import { fixStart, prepareFlight } from './lib/departure.js'
import { loadRecord, loadSettings, saveSettings, saveRecord } from './lib/preferences.js'
import { prepareGraphics } from './lib/gpu/device.js'
import { bossPractice } from './lib/carrier/practice.js'
import { createCampaign } from './lib/eject/scene.js'
import { createSound } from './lib/sound.js'
import './style.css'

function randomTerrain(previous) {
  const pool = terrains.filter(type => type !== previous)
  return pool[Math.floor(Math.random() * pool.length)]
}

function App() {
  const [settings, setSettings] = useState(loadSettings)
  const [draft, setDraft] = useState(null)
  const [flyingType, setFlyingType] = useState('fighter')
  const [saved, setSaved] = useState(true)
  const [record, setRecord] = useState(loadRecord)
  const [leaderboard] = useState(createLeaderboard)
  const [board, setBoard] = useState(null)
  const [mode, setMode] = useState('normal')
  const [open, setOpen] = useState(false)
  const [session, setSession] = useState(null)
  const [full, setFull] = useState(!!document.fullscreenElement)
  const serial = useRef(0)
  const [region, setRegion] = useState(() => randomTerrain(null))
  const preview = draft ?? settings
  const terrain = preview.terrain === 'shuffle' ? region : preview.terrain
  const { map, loading, progress } = useTerrain({ ...preview, terrain })
  const display = { ...settings, ...map?.settings }
  const selectedType = byType[settings.playerType]?.type ?? (session ? flyingType : 'fighter')
  const toggle = () => setOpen(value => !value)
  const home = () => {
    setBoard(null)
    setOpen(false)
    setSession(null)
    if (settings.terrain === 'shuffle') setRegion(randomTerrain)
  }
  const update = (prop, value) => {
    setSettings(previous => {
      const field = prop === 'weather' || (prop === 'clouds' && !value) ? 'initialWeather' : prop === 'timeOfDay' ? 'startHour' : prop
      const old = fixStart(previous, field)
      if (prop === 'playerType') {
        return value === old.playerType ? old : { ...old, playerType: value, tuning: null }
      }
      if (tunable.some(c => c.prop === prop)) {
        const tuning = old.tuning?.type === selectedType ? old.tuning : { type: selectedType }
        return { ...old, tuning: { ...tuning, [prop]: value } }
      }
      if (!old.clouds && (prop === 'initialWeather' || (prop === 'weather' && value !== 'clear'))) {
        return { ...old, [prop]: value, clouds: defaults.clouds }
      }
      const count = aircraft.some(m => m.prop === prop)
      const next = count ? Math.max(0, Math.min(countAvailable(old, prop), Math.round(value))) : value
      return old[prop] === next ? old : { ...old, [prop]: next }
    })
  }
  const track = (score, delta) => {
    if (session?.campaign.practice || delta <= 0) return
    setRecord(old => ({
      kills: Math.max(score.total, old.kills),
      chain: Math.max(score.best, old.chain),
      lifetime: old.lifetime + delta,
    }))
  }
  const launch = (training, opponent, options = settings) => {
    if (!map) return
    const { settings: next, firstAircraft } = training ? { settings, firstAircraft: 'fighter' } : prepareFlight(options, Math.random)
    if (!training && next.terrain === 'shuffle') setRegion(randomTerrain)
    const waiting = next.seed !== map.settings.seed || next.land !== map.settings.land
    const noise = createSound(next)
    noise.unlock()
    setSettings(next)
    setDraft(null)
    setOpen(false)
    setBoard(null)
    const campaign = training && session ? session.campaign : opponent ? bossPractice(opponent) : createCampaign()
    setSession({ id: ++serial.current, training, noise, waiting, campaign, firstAircraft })
  }
  const finish = (result, restart) => {
    const practice = session.campaign.practice
    if (!result.difficulty && session.training) return restart ? launch(false) : home()
    setOpen(false)
    setSession(null)
    const level = result.difficulty ?? settings.enemyDifficulty
    setBoard({ result: { ...result, difficulty: level }, restart, level, practice })
  }
  const toggleSound = () => {
    const next = !settings.sound
    update('sound', next)
    if (session && next) {
      session.noise.configure({ ...settings, sound: true })
      session.noise.unlock()
    }
  }
  const fullscreen = document.fullscreenEnabled ? () => {
    const toggle = document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()
    toggle.catch(() => setFull(!!document.fullscreenElement))
  } : null
  const controls = { open, toggle, full, fullscreen, sound: settings.sound, toggleSound }
  useEffect(() => {
    const change = () => setFull(!!document.fullscreenElement)
    document.addEventListener('fullscreenchange', change)
    return () => document.removeEventListener('fullscreenchange', change)
  }, [])
  useEffect(() => { prepareGraphics() }, [])
  useEffect(() => {
    if (session?.waiting && !loading) setSession(s => ({ ...s, waiting: false }))
  }, [session, loading])
  useEffect(() => { setSaved(saveSettings(settings)) }, [settings])
  useEffect(() => { saveRecord(record) }, [record])
  useEffect(() => {
    const key = e => {
      if (board || draft) return
      if (e.repeat || e.metaKey || e.ctrlKey || e.altKey) return
      if (e.code === 'Escape' && open) {
        if (e.target.matches('input')) {
          e.target.blur()
          return
        }
        e.preventDefault()
        setOpen(false)
        return
      }
      if (e.target.closest('input,textarea,[contenteditable=true]')) return
      if (e.code === 'F3') {
        e.preventDefault()
        update('showPerformance', !settings.showPerformance)
      }
      if (e.code === 'KeyU') toggleSound()
      if (e.code === 'KeyV') fullscreen?.()
      if (e.code === 'Comma') toggle()
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  })
  return (
    <div className="workspace" data-panel={open}>
      <main>
        <div className="game" aria-label="游戏画面">
          {board ? (
            <Scoreboard {...board} leaderboard={leaderboard} close={home} retry={() => launch(false, board.practice)} />
          ) : session?.waiting ? null : session && map ? (
            <FighterJetEject key={session.id} {...display} map={map} session={session} controls={controls}
              onAircraftChange={setFlyingType} record={record} track={track} launch={launch} finish={finish} onViewChange={view => update('view', view)} />
          ) : (
            <Hangar controls={controls} settings={settings} map={map} loading={loading}
              draft={draft} configure={setDraft} save={values => { setSettings(values); setDraft(null) }}
              mode={mode} selectMode={setMode} launch={launch} update={update} record={record} showBoard={() => setBoard({ level: settings.enemyDifficulty })} />
          )}
          {!draft && (loading || session?.waiting) && (
            <div className="terrain-loading pixel-box" role="status">
              正在生成地形
              <span style={{ '--progress': Math.round(progress * 100) + '%' }} />
            </div>
          )}
        </div>
      </main>
      {open && (
        <>
          <button className="scrim" aria-label="收起参数设置" onClick={toggle} />
          <Controls selectedType={selectedType} terrain={map?.settings.terrain} settings={settings} update={update} close={toggle} reset={() => setSettings(defaults)} saved={saved} />
        </>
      )}
    </div>
  )
}

createRoot(document.querySelector('#root')).render(<InputProvider><App /></InputProvider>)
