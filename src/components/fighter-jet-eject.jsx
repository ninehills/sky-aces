import { useCallback, useEffect, useRef, useState } from 'react'
import { buttonName, useInput } from './input.jsx'
import { gamepadFlight } from '../lib/gamepad-flight.js'
import { createScene } from '../lib/eject/scene.js'
import { createFrameClock, simulate } from '../lib/frame-clock.js'
import { createFlightOutput } from './flight-output.js'
import { capture, Command, PauseMenu } from './menus.jsx'
import { createTutorial } from '../lib/eject/tutorial.js'
import { FlightHelp, TutorialCard } from './flight-help.jsx'
import { MAX_STAMINA, standardRoll } from '../lib/eject/roll.js'
import { CarrierCinema, filmCue } from './carrier-cinema.jsx'
import { CarrierHud } from './carrier-hud.jsx'
import { FlightInstruments } from './flight-instruments.jsx'
import { CombatDisplay } from './combat-display.jsx'
import { Promotion } from './promotion.jsx'
import { MatchReadout, RankMeter, PromotionNotice } from './career.jsx'
import { TouchControls } from './touch-controls.jsx'

// keys that fly the jet: turn, climb / dive and the thrusters
const FLY = {
  ArrowLeft: 'left',
  KeyA: 'left',
  ArrowRight: 'right',
  KeyD: 'right',
  ArrowUp: 'up',
  KeyW: 'up',
  ArrowDown: 'down',
  KeyS: 'down',
  ShiftLeft: 'boost',
  ShiftRight: 'boost',
  TouchBoost: 'boost', // the on-screen Boost button counts as a key held down
}
function flightDescription(device, buttons, missiles, weapons) {
  if (buttons) return '像素空战。左侧拖动控制方向，右侧按住加力或机炮。'
  const pad = device === 'ps' || device === 'pad'
  const key = (index, text) => pad ? buttonName(device, index) : text
  const pilot = pad ? '左摇杆驾驶' : '方向键或 WASD 驾驶'
  const gun = weapons ? key(2, '右键或 J') + ' 开火，' : ''
  const launch = weapons && missiles ? key(1, 'M') + ' 发射导弹，' : ''
  return '像素空战。' + pilot + '，' + key(7, 'Shift') + ' 加力，' + key(3, '空格') + ' 切换视角，' +
    gun + launch + key(10, 'I') + ' 查看操作说明，' + key(9, 'Esc') + ' 暂停。'
}

export default function FighterJetEject({
  pixelSize,
  showHint,
  touchControls,
  sound,
  volume,
  radio, announcer, engineVolume, combatVolume, alertVolume, voiceVolume,
  map, onViewChange, onAircraftChange, controls, session, launch, finish, track, record,
  ...params
}) {
  // the sound waits for a click, a touch or a key before it may start
  const soundRef = useRef(session.noise)
  const [cue, setCue] = useState('')
  const [paused, setPaused] = useState(false)
  const pausedRef = useRef(false)
  const blockedRef = useRef(false)
  const panelRef = useRef(false)
  const needsFrame = useRef(true)
  const finishRef = useRef(finish)
  finishRef.current = finish
  const trackRef = useRef(track)
  trackRef.current = track
  panelRef.current = controls.open
  const wake = () => {
    const s = soundRef.current
    if (!s) return
    s.unlock()
  }
  const wakeRef = useRef(wake)
  wakeRef.current = wake
  // true where the graphics card cannot draw the smooth flames: they are drawn in pixels instead
  const [noFire, setNoFire] = useState(false)
  const { input, device, pad: usingPad } = useInput()
  const buttons = !usingPad && (touchControls === 'on' || (touchControls === 'auto' && device === 'touch'))
  const buttonsRef = useRef(buttons)
  buttonsRef.current = buttons
  const [boosting, setBoosting] = useState(false)
  const [shooting, setShooting] = useState(false) // the on-screen Gun button is held
  const [score, setScore] = useState(() => session.campaign.score.hud)
  const [transmission, setTransmission] = useState(null)
  const [rewards, setRewards] = useState(null)
  const [career, setCareer] = useState(() => session.campaign.career.hud)
  const [promotion, setPromotion] = useState(0)
  const [awarded, setAwarded] = useState(null)
  const [hull, setHull] = useState([1, 1, 0])
  const hullRef = useRef('')
  // what is left to fire: rounds and missiles (max 0: no limit), and how far through reloading each is (0: it is not)
  const [ammo, setAmmo] = useState({
    type: 'fighter',
    hasRails: true,
    focused: false,
    rounds: 0,
    roundsMax: 0,
    gunLoad: 0,
    missiles: 0,
    missilesMax: 0,
    missileLoad: 0,
    boostLevel: 12, boostFree: false, boosting: false, stamina: MAX_STAMINA, staminaMax: MAX_STAMINA, denied: false,
    rolls: standardRoll.capacity.fighter, cost: standardRoll.cost.fighter,
  })
  useEffect(() => { onAircraftChange(ammo.type) }, [ammo.type, onAircraftChange])
  const ammoRef = useRef('')
  // a word in the middle of the frame for a moment: a missile thrown off, a counter-attack made
  const [note, setNote] = useState(null)
  const evadesRef = useRef(0)
  const countersRef = useRef(0)
  const noteN = useRef(0)
  const heldRef = useRef(new Set()) // the flying keys held down (and the Boost button)
  const sendKeysRef = useRef(() => {})
  // the finger that is steering: which one, when and where it came down, and whether it has moved since
  const steerRef = useRef(null)
  if (noFire) params.flameStyle = 'pixel'
  const signature = JSON.stringify(params)
  const wrapRef = useRef(null)
  const instruments = useRef(null)
  const objective = useRef(null)
  const canvasRef = useRef(null)
  const screenRef = useRef(null)
  const statsRef = useRef(null)
  const fireRef = useRef(null)
  const sceneRef = useRef(null)
  const viewChange = useRef(onViewChange)
  viewChange.current = onViewChange
  const cycleView = (scene) => {
    scene.toggleView()
    viewChange.current?.(scene.view)
  }
  const paramsRef = useRef(params)
  const pixelRef = useRef(pixelSize)
  const triggersRef = useRef({
    pad: false,
    mouse: false,
    touch: false,
    keyboard: false,
  })
  const mixRef = useRef(null)
  mixRef.current = { sound, volume, radio, announcer, engineVolume, combatVolume, alertVolume, voiceVolume }
  const layoutRef = useRef(() => {})
  // Intel: a list of the controls, opened from its button. The game stands still while it is open.
  const [intel, setIntel] = useState(false)
  const intelRef = useRef(false)
  const openIntel = (open) => {
    if (open === intelRef.current) return
    intelRef.current = open
    setIntel(open)
    blockedRef.current = open || pausedRef.current || panelRef.current || !!sceneRef.current?.promotion
    if (open) {
      // (nothing is left held down behind it)
      triggersRef.current.mouse = false
      triggersRef.current.touch = false
      setShooting(false)
      sceneRef.current?.setFire(false)
      sceneRef.current?.pointerLeave()
    }
    wrapRef.current?.focus({
      preventScroll: true,
    })
  }
  function pauseFlight(value) {
    pausedRef.current = value
    blockedRef.current = value || intelRef.current || panelRef.current || !!sceneRef.current?.promotion
    setPaused(value)
    if (!value) {
      soundRef.current?.pause(false)
      wake()
      wrapRef.current?.focus({ preventScroll: true })
    }
  }
  const menu = intel || paused || controls.open
  const blocked = menu || !!promotion
  const promote = useCallback(key => {
    const scene = sceneRef.current
    if (!scene?.promote(key)) return
    setAwarded({ career: scene.career, type: scene.aircraft.type })
    setScore(scene.score)
    setCareer(scene.career)
    setPromotion(scene.promotion)
    needsFrame.current = true
  }, [])
  blockedRef.current = blocked
  const openIntelRef = useRef(openIntel)
  openIntelRef.current = openIntel
  // The tutorial: a training flight through everything the jet does, a step at a time (see tutorial.js).
  const tutorialRef = useRef(null)
  const [step, setStep] = useState(null) // the step it is on (null: not running)
  const flyerNow = () => buttonsRef.current ? 'touch' : input.device
  const runTutorial = (run) => {
    const t = tutorialRef.current
    if (!t || run === t.on || !sceneRef.current?.score.lives) return
    if (run) {
      openIntelRef.current(false)
      t.setFlyer(flyerNow())
      t.start({
        armed: paramsRef.current.weapons,
        crash: paramsRef.current.crash,
      })
    } else t.stop()
    wrapRef.current?.focus({
      preventScroll: true,
    }) // (so that Space is the view again, not this button)
  }
  const runTutorialRef = useRef(runTutorial)
  runTutorialRef.current = runTutorial
  const skipStep = () => {
    tutorialRef.current?.skip()
    wrapRef.current?.focus({
      preventScroll: true,
    })
  }
  paramsRef.current = params
  pixelRef.current = pixelSize
  useEffect(() => {
    const wrap = wrapRef.current
    const canvas = canvasRef.current
    if (!wrap || !canvas) return
    const scene = createScene({ ...paramsRef.current, campaign: session.campaign }, undefined, undefined, map)
    sceneRef.current = scene
    const noise = session.noise
    soundRef.current = noise
    const tutor = createTutorial(scene, {
      change: setStep,
      chime: (n) => noise.chime(n),
    })
    tutorialRef.current = tutor
    if (session.training) runTutorialRef.current(true)
    wrap.focus({ preventScroll: true })
    const onHide = () => {
      if (document.hidden && !blockedRef.current) pauseFlight(true)
      noise.pause(document.hidden || pausedRef.current || panelRef.current || intelRef.current)
    }
    document.addEventListener('visibilitychange', onHide)
    const output = createFlightOutput({
      wrap, canvas, screen: screenRef.current, fire: fireRef.current, stats: statsRef.current, scene,
      disableFire: () => setNoFire(true),
      invalidate() { needsFrame.current = true },
    })
    layoutRef.current = () => output.configure(paramsRef.current, pixelRef.current)
    layoutRef.current()
    let raf = 0
    const clock = createFrameClock()
    const triggers = triggersRef.current // who is holding the cannon's trigger
    triggers.pad = false
    triggers.mouse = false
    triggers.touch = false
    triggers.keyboard = false
    const pad = gamepadFlight(scene, triggers, () => sendKeys(), {
      wake: () => wakeRef.current(),
      pause: () => pauseFlight(true),
      help: () => openIntelRef.current(true),
      train: () => runTutorialRef.current(!tutor.on),
      skip: () => { if (tutor.on) tutor.skip() },
      view: () => cycleView(scene),
    })
    let lastCall = null
    let lastCareer = null
    let lastPromotion = 0
    let lastCue = ''
    let lastRewards = null
    let lastScore = null
    let rescuing = false
    const frame = (now) => {
      raf = requestAnimationFrame(frame)
      if (!scene.width) return
      const controller = input.read(now)
      pad.update(blockedRef.current ? null : controller, paramsRef.current)
      if (blockedRef.current && !needsFrame.current) {
        clock.reset()
        return
      }
      const settings = paramsRef.current
      const limit = settings.syncDisplay ? 0 : settings.frameLimit
      const dt = clock.frame(now, limit, needsFrame.current)
      if (dt < 0) return
      const force = needsFrame.current
      needsFrame.current = false
      if (!blockedRef.current) {
        simulate(scene, dt)
        if (tutor.on) {
          tutor.setFlyer(flyerNow())
          tutor.tick(dt)
        }
      }
      // what has just happened, and how things stand, for the sound
      const happened = scene.takeSounds()
      for (let i = 0; i < happened.length; i++) noise.play(happened[i])
      const audio = scene.audio
      if (blockedRef.current) audio.gun = 0
      if (lastCall !== scene.transmission) {
        lastCall = scene.transmission
        noise.report(lastCall)
        setTransmission(lastCall)
      }
      noise.update(audio)
      if (scene.rewards !== lastRewards) {
        if (scene.rewards?.notice && scene.rewards.notice !== lastRewards?.notice) noise.reward(scene.rewards.notice.effect)
        lastRewards = scene.rewards
        setRewards(lastRewards)
      }
      if (scene.score !== lastScore) {
        if (scene.score.banner && scene.score.banner !== lastScore?.banner) noise.announce(scene.score.banner)
        const result = scene.score.banner?.id === 'debrief' ? scene.score.banner : scene.score
        const delta = result.total - (lastScore?.total ?? 0)
        if (delta > 0 && !tutor.on) trackRef.current(result, delta)
        lastScore = scene.score
        setScore(lastScore)
      }
      const status = scene.career
      if (lastCareer !== status) {
        if (lastCareer && status.rank === lastCareer.rank) {
          if (status.roll > lastCareer.roll) setNote({ n: ++noteN.current, text: '自动翻滚' })
          if (status.heal > lastCareer.heal) setNote({ n: ++noteN.current, text: '击杀回血 +1' })
        }
        lastCareer = status
        setCareer(status)
      }
      if (lastPromotion !== scene.promotion) {
        lastPromotion = scene.promotion
        if (lastPromotion) blockedRef.current = true
        noise.promotion(lastPromotion)
        setPromotion(lastPromotion)
      }
      const repair = Math.floor(scene.repairProgress * 10)
      const health = scene.hull + '/' + scene.hullMax + '/' + repair
      if (health !== hullRef.current) {
        hullRef.current = health
        setHull([scene.hull, scene.hullMax, repair])
      }
      {
        // (the bars of a reload move in twentieths: no more often than that is the readout redrawn)
        const a = scene.ammo
        const gl = Math.ceil(a.gunLoad * 20) / 20
        const ml = Math.ceil(a.missileLoad * 20) / 20
        const focused = scene.magnification > 1.02
        const boostLevel = Math.ceil(a.boostReserve * 12 - 1e-8)
        const stamina = Math.floor(a.stamina + 1e-7)
        const sig = `${stamina}|${a.staminaMax}|${a.rolls}|${a.denied}|${a.type}|${focused}|${a.rounds}|${a.roundsMax}|${gl}|${a.missiles}|${a.missilesMax}|${ml}|${a.boostFree}|${boostLevel}|${a.boosting}`
        if (sig !== ammoRef.current) {
          ammoRef.current = sig
          setAmmo({
            type: a.type,
            hasRails: a.hasRails,
            focused,
            rounds: a.rounds,
            roundsMax: a.roundsMax,
            gunLoad: gl,
            missiles: a.missiles,
            missilesMax: a.missilesMax,
            missileLoad: ml,
            boostLevel, boostFree: a.boostFree, boosting: a.boosting, stamina, denied: a.denied,
            staminaMax: a.staminaMax, rolls: a.rolls, cost: a.cost,
          })
        }
      }
      const stunt = scene.takeStunt()
      if (stunt && !scene.score.banner) setNote({ n: ++noteN.current, stunt })
      if (rescuing && !scene.rescuing && !tutor.on) {
        const model = scene.aircraft
        setNote({
          n: ++noteN.current,
          text: model.label,
          sub: model.hasRails
            ? `巡航 ${Math.round(model.speed)}　机炮 ${+model.gunRate.toFixed(1)} 发/秒　导弹 ${model.missiles || '∞'}`
            : '前炮 ×3 同步射击　机尾、机腹自动防御',
        })
      }
      rescuing = scene.rescuing
      if (scene.evades !== evadesRef.current) {
        evadesRef.current = scene.evades
        setNote({
          n: ++noteN.current,
          text: '闪避成功',
          counter: scene.counterOpen,
        })
      }
      if (scene.counters !== countersRef.current) {
        countersRef.current = scene.counters
        setNote({
          n: ++noteN.current,
          text: '三连反击',
          sub: '',
        })
      }
      const clip = filmCue(scene)
      const changed = clip !== lastCue
      if (changed) {
        lastCue = clip
        setCue(clip)
      }
      output.render(now, blockedRef.current)
      if (!clip) {
        instruments.current?.(scene, now, force || changed)
        objective.current?.(scene, now, force || changed)
      }
      if (scene.ended) {
        cancelAnimationFrame(raf)
        finishRef.current(scene.match, false)
      }
    }
    raf = requestAnimationFrame(frame)

    // Space moves the camera on: overhead → behind the jet → cockpit → overhead;
    // arrows or WASD fly it, Shift fires the thrusters
    const held = heldRef.current
    held.clear()
    const sendKeys = () => {
      let turn = 0
      let climb = 0
      let boost = false
      held.forEach((code) => {
        const k = FLY[code]
        if (k === 'left') turn -= 1
        else if (k === 'right') turn += 1
        else if (k === 'up') climb += 1
        else if (k === 'down') climb -= 1
        else if (k === 'boost') boost = true
      })
      scene.setKeys(turn + pad.axes.turn, climb + pad.axes.climb, boost, pad.axes.thrust)
    }
    sendKeysRef.current = sendKeys
    const typing = (e) => {
      const el = e.target
      return !!el && el !== wrap && (/^(INPUT|TEXTAREA|SELECT|BUTTON|A)$/.test(el.tagName) || el.isContentEditable)
    }
    const onKey = (e) => {
      if (panelRef.current || e.target?.closest?.('aside')) return
      const plain = !e.repeat && !e.metaKey && !e.ctrlKey && !e.altKey
      // I opens intel; I or Escape shuts it (wherever the focus is); while it is open the keys that
      // fly the jet do nothing
      if (intelRef.current) {
        if (plain && (e.code === 'Escape' || e.code === 'KeyI')) openIntelRef.current(false)
        return
      }
      if (plain && (e.code === 'KeyP' || e.code === 'Escape' || pausedRef.current && e.code === 'Enter' && !typing(e))) {
        e.preventDefault()
        pauseFlight(!pausedRef.current)
        return
      }
      if (pausedRef.current || scene.promotion || typing(e)) return
      if (scene.movie) {
        if (plain && (e.code === 'Enter' || e.code === 'Space')) {
          e.preventDefault()
          scene.skipFilm()
        }
        return
      }
      wakeRef.current()
      pad.release()
      if (e.code === 'KeyI' && plain) {
        openIntelRef.current(true)
        return
      }
      if (e.code === 'KeyJ' && plain) {
        triggers.keyboard = true
        scene.setFire(true)
        return
      }
      if (e.code === 'KeyQ' && plain) {
        scene.selectNode()
        return
      }
      if (e.code === 'KeyR' && plain) {
        scene.roll()
        return
      }
      if (e.code === 'KeyT' && plain) {
        runTutorialRef.current(!tutor.on)
        return
      }
      if (e.code === 'Enter' && plain && tutor.on) {
        tutor.skip()
        return
      }
      if (e.code === 'Space' || e.key === ' ') {
        e.preventDefault()
        if (e.repeat) return
        cycleView(scene)
        return
      }
      // F: a loop back over the top; G: forward and under (which wants height under the jet)
      if ((e.code === 'KeyF' || e.code === 'KeyG') && !e.repeat && !e.metaKey && !e.ctrlKey && !e.altKey) {
        scene.loop(e.code === 'KeyG' ? -1 : 1)
        return
      }
      if (e.code === 'KeyM' && !e.metaKey && !e.ctrlKey && !e.altKey) {
        scene.missile() // (held, they go one after another)
        return
      }
      if (FLY[e.code] && !e.metaKey && !e.ctrlKey && !e.altKey) {
        if (e.code.startsWith('Arrow')) e.preventDefault()
        held.add(e.code)
        sendKeys()
      }
    }
    const onKeyUp = (e) => {
      if (e.code === 'KeyJ') {
        triggers.keyboard = false
        scene.setFire(triggers.pad || triggers.mouse || triggers.touch)
      }
      if (held.delete(e.code)) sendKeys()
    }
    const onBlur = () => {
      if (!blockedRef.current) pauseFlight(true)
    }
    window.addEventListener('keydown', onKey)
    window.addEventListener('keyup', onKeyUp)
    window.addEventListener('blur', onBlur)
    return () => {
      cancelAnimationFrame(raf)
      output.dispose()
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('keyup', onKeyUp)
      window.removeEventListener('blur', onBlur)
      document.removeEventListener('visibilitychange', onHide)
      noise.dispose()
      soundRef.current = null
      tutorialRef.current = null
      sceneRef.current = null
    }
  }, [])
  useEffect(() => {
    needsFrame.current = true
    sceneRef.current?.setParams(paramsRef.current, map)
  }, [signature, map])
  useEffect(() => {
    layoutRef.current()
  }, [pixelSize, params.flameStyle, params.hardware])
  useEffect(() => {
    soundRef.current?.configure(mixRef.current)
  }, [sound, volume, radio, announcer, engineVolume, combatVolume, alertVolume, voiceVolume])
  useEffect(() => {
    soundRef.current?.pause(menu || document.hidden)
  }, [menu])
  useEffect(() => {
    const scene = sceneRef.current
    if (!blocked && !cue) {
      wrapRef.current?.focus({ preventScroll: true })
      return
    }
    heldRef.current.clear()
    for (const key in triggersRef.current) triggersRef.current[key] = false
    steerRef.current = null
    scene?.setKeys(0, 0, false)
    scene?.setFire(false)
    scene?.pointerLeave()
    setBoosting(false)
    setShooting(false)
    needsFrame.current = true
  }, [blocked, cue])
  const toScene = (e) => {
    const r = canvasRef.current.getBoundingClientRect()
    const { width, height } = sceneRef.current
    return [(e.clientX - r.left) * width / r.width, (e.clientY - r.top) * height / r.height]
  }

  // Fingers fly differently from a mouse: a finger steers for as long as it is down, a quick
  // tap rolls, and the thrusters have a button of their own (so steering does not fire them).
  const byFinger = (e) => touchControls !== 'off' && e.pointerType === 'touch'
  const endFinger = (e, tap) => {
    const s = steerRef.current
    if (!s || s.id !== e.pointerId) return
    steerRef.current = null
    const scene = sceneRef.current
    if (!scene) return
    if (tap && !s.moved && performance.now() - s.t < 260) {
      scene.press()
      scene.release() // a press and release at once is a click: it rolls
    }
    scene.pointerLeave()
    const { pad, mouse, touch, keyboard } = triggersRef.current
    scene.setFire(pad || mouse || touch || keyboard)
  }
  // the mouse's right button holds the cannon's trigger
  const fire = (on) => {
    const t = triggersRef.current
    t.mouse = on
    sceneRef.current?.setFire(on || t.pad || t.touch || t.keyboard)
  }
  // … and on a touch screen, the Gun button does (held, like Boost); Missile sends one a tap
  const gunOn = (e) => {
    wake()
    e.stopPropagation()
    try {
      e.currentTarget.setPointerCapture(e.pointerId)
    } catch {
      /* the touch has already ended */
    }
    triggersRef.current.touch = true
    sceneRef.current?.setFire(true)
    setShooting(true)
  }
  const gunOff = (e) => {
    e.stopPropagation()
    const t = triggersRef.current
    t.touch = false
    sceneRef.current?.setFire(t.pad || t.mouse || t.keyboard)
    setShooting(false)
  }
  const missileTap = (e) => {
    wake()
    e.stopPropagation()
    sceneRef.current?.missile()
  }

  const nextView = () => {
    wake()
    const scene = sceneRef.current
    if (!scene) return
    cycleView(scene)
    wrapRef.current?.focus({
      preventScroll: true,
    }) // so the keys still fly it after a click
  }
  const boostOn = (e) => {
    wake()
    e.stopPropagation()
    try {
      e.currentTarget.setPointerCapture(e.pointerId)
    } catch {
      /* the touch has already ended */
    }
    heldRef.current.add('TouchBoost')
    sendKeysRef.current()
    setBoosting(true)
  }
  const boostOff = (e) => {
    e.stopPropagation()
    heldRef.current.delete('TouchBoost')
    sendKeysRef.current()
    setBoosting(false)
    wrapRef.current?.focus({
      preventScroll: true,
    })
  }
  const loop = () => {
    wake()
    sceneRef.current?.loop()
    wrapRef.current?.focus({ preventScroll: true })
  }
  const locked = blocked || !!cue
  return (
    <div
      ref={wrapRef}
      tabIndex={0}
      className="flight-screen" data-promoting={!!promotion && !menu} data-paused={blocked} data-input={device}
      onContextMenu={(e) => e.preventDefault()}
      onPointerEnter={() => !locked &&
        wrapRef.current?.focus({
          preventScroll: true,
        })
      }
      onPointerMove={(e) => {
        if (locked) return
        if (e.pointerType === 'mouse' && e.button === 2) {
          fire(!!(e.buttons & 2))
          return
        }
        if (e.pointerType === 'mouse' && e.button === 0) {
          if (e.buttons & 1) sceneRef.current?.press()
          else sceneRef.current?.release()
          return
        }
        if (byFinger(e)) {
          const s = steerRef.current
          if (!s || s.id !== e.pointerId) return
          if (Math.hypot(e.clientX - s.x, e.clientY - s.y) > 12) s.moved = true
        }
        if (input.device === 'pad' || input.device === 'ps') return
        const [x, y] = toScene(e)
        sceneRef.current?.pointerMove(x, y)
      }}
      onPointerDown={(e) => {
        if (locked) return
        wake()
        const [x, y] = toScene(e)
        if (byFinger(e)) {
          if (steerRef.current) return // one finger steers; a second one is for the buttons
          steerRef.current = {
            id: e.pointerId,
            t: performance.now(),
            x: e.clientX,
            y: e.clientY,
            moved: false,
          }
          sceneRef.current?.pointerMove(x, y)
        } else if (e.button === 0) sceneRef.current?.press()
        else if (e.button === 2) fire(true)
        wrapRef.current?.focus({
          preventScroll: true,
        })
      }}
      onPointerUp={(e) => {
        if (locked) return
        if (byFinger(e)) endFinger(e, true)
        else if (e.button === 0) sceneRef.current?.release()
        else if (e.button === 2) fire(false)
      }}
      onPointerLeave={(e) => {
        if (byFinger(e)) endFinger(e, false)
        else {
          sceneRef.current?.pointerLeave()
          fire(false)
        }
      }}
      onPointerCancel={(e) => {
        if (byFinger(e)) endFinger(e, false)
        else {
          sceneRef.current?.pointerLeave()
          fire(false)
        }
      }}
    >
      <canvas
        ref={canvasRef}
        aria-label={flightDescription(device, buttons, ammo.hasRails, params.weapons)}
        role="img"
      />
      <canvas ref={screenRef} className="gpu-output" aria-hidden="true" hidden />
      <canvas ref={fireRef} aria-hidden="true" />
      <output ref={statsRef} hidden={!params.showPerformance} className="performance pixel-box" aria-live="off" />
      {cue && <CarrierCinema cue={cue} skip={() => sceneRef.current?.skipFilm()} />}
      {!locked && (
        <div className="help-actions" {...capture}>
          {showHint && <Command label="操作说明" shortcut="I" padButton={10} icon="help" onClick={() => openIntel(true)} />}
          {(showHint || step) && <Command label={step ? '结束训练' : '教程'} icon={step ? 'close' : 'training'} shortcut="T" padButton={8} show
            onClick={() => { wake(); runTutorial(!step) }} />}
          <Command label="参数设置" icon="panel" shortcut="," onClick={controls.toggle} />
          <Command label="暂停" icon="pause" shortcut="ESC" padButton={9} onClick={() => pauseFlight(true)} />
        </div>
      )}
      {intel && !controls.open && (
        <FlightHelp close={() => openIntel(false)} params={params} model={sceneRef.current.aircraft} />
      )}
      {paused && !intel && !controls.open && (
        <PauseMenu career={career} command={sceneRef.current.command} model={ammo.type} map={map} location={sceneRef.current?.coordinates} region={sceneRef.current?.region}
          score={score} match={sceneRef.current.match} sortie={sceneRef.current.sortie} record={record} resume={() => pauseFlight(false)}
          home={() => finish(sceneRef.current.match, false)}
          training={!!step} restart={() => step ? launch(true) : finish(sceneRef.current.match, true)} help={() => openIntel(true)}
          settings={controls.toggle} controls={controls} />
      )}
      {!!promotion && !menu && (
        <Promotion key={promotion} rank={promotion} career={career} lives={score.lives} type={ammo.type} params={params}
          noise={session.noise} promote={promote} pause={() => pauseFlight(true)} />
      )}
      {step && (
        <TutorialCard step={step} flyer={flyerNow()} invertY={params.invertY} skipStep={skipStep} />
      )}
      {!cue && <>
      <CarrierHud ref={objective} scene={sceneRef} />
      <FlightInstruments ref={instruments} touch={buttons} radar={params.tacticalRadar && params.view !== 'cockpit'} combat={!step} />
      {!step && params.weapons && (
        <div className="career-panel">
          <div className="rank-active">
            <RankMeter career={career} />
            {awarded && <PromotionNotice key={awarded.career.rank} {...awarded} />}
          </div>
          <MatchReadout score={score} />
        </div>
      )}
      <CombatDisplay
        transmission={radio && transmission} note={note} step={step} rewards={rewards} weapons={params.weapons} intel={false}
        score={score} hull={hull} buttons={buttons} ammo={ammo}
      />
      </>}
      {buttons && !locked && (
        <TouchControls
          nextView={nextView} loop={loop} roll={() => sceneRef.current?.roll()} boosting={boosting} boostOn={boostOn} boostOff={boostOff}
          shooting={shooting} gunOn={gunOn} gunOff={gunOff} missileTap={missileTap}
          ammo={ammo} weapons={params.weapons} accentColor={params.accentColor}
        />
      )}
    </div>
  )
}
