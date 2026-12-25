import { useEffect, useRef, useState } from 'react'
import { createScene } from '../lib/eject/scene.js'
import { createFlameLayer } from '../lib/flame-layer.js'
import { createSound } from '../lib/sound.js'
import { createTutorial } from '../lib/eject/tutorial.js'
import { FlightHelp, TutorialCard } from './flight-help.jsx'
import { CombatDisplay } from './combat-display.jsx'
import { TouchControls } from './touch-controls.jsx'

const padKind = (id) => (/054c|dualsense|dualshock|playstation/i.test(id) ? 'ps' : 'pad')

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
export default function FighterJetEject({
  pixelSize,
  showHint,
  touchControls,
  sound,
  volume,
  radio, announcer, engineVolume, combatVolume, alertVolume, voiceVolume,
  map, onViewChange,
  ...params
}) {
  // the sound waits for a click, a touch or a key before it may start
  const soundRef = useRef(null)
  const wake = () => {
    const s = soundRef.current
    if (!s) return
    s.unlock()
  }
  const wakeRef = useRef(wake)
  wakeRef.current = wake
  // true where the graphics card cannot draw the smooth flames: they are drawn in pixels instead
  const [noFire, setNoFire] = useState(false)
  // true on a phone or tablet: its main pointer is a finger, or a finger has touched the scene
  const [fingerScreen, setFingerScreen] = useState(false)
  useEffect(() => {
    if (window.matchMedia && window.matchMedia('(pointer: coarse)').matches) setFingerScreen(true)
  }, [])
  const buttons = touchControls === 'on' || (touchControls === 'auto' && fingerScreen)
  const buttonsRef = useRef(buttons)
  buttonsRef.current = buttons
  const [boosting, setBoosting] = useState(false)
  const [shooting, setShooting] = useState(false) // the on-screen Gun button is held
  const [score, setScore] = useState({ total: 0, best: 0, chain: 0, banner: null })
  const [rewards, setRewards] = useState(null)
  const [hull, setHull] = useState([1, 1]) // hits the jet will still take, of how many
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
  })
  const ammoRef = useRef('')
  // a word in the middle of the frame for a moment: a missile thrown off, a counter-attack made
  const [note, setNote] = useState(null)
  const evadesRef = useRef(0)
  const countersRef = useRef(0)
  const noteN = useRef(0)
  // which kind of game controller is flying the jet right now ('' while it is the pointer, keys or fingers)
  const padInputRef = useRef('')
  const [padInput, setPadInput] = useState('')
  const padBusyRef = useRef(false) // true while its stick or trigger is being held
  // the pointer, a finger or a key takes over from the controller: the tutorial's words go back to theirs
  const padLetGo = () => {
    if (!padInputRef.current || padBusyRef.current) return
    padInputRef.current = ''
    setPadInput('')
  }
  const padLetGoRef = useRef(padLetGo)
  padLetGoRef.current = padLetGo
  const heldRef = useRef(new Set()) // the flying keys held down (and the Boost button)
  const sendKeysRef = useRef(() => {})
  // the finger that is steering: which one, when and where it came down, and whether it has moved since
  const steerRef = useRef(null)
  if (noFire) params.flameStyle = 'pixel'
  const signature = JSON.stringify(params)
  const wrapRef = useRef(null)
  const canvasRef = useRef(null)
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
  })
  const mixRef = useRef(null)
  mixRef.current = { sound, volume, radio, announcer, engineVolume, combatVolume, alertVolume, voiceVolume }
  const scaleRef = useRef(4)
  const layoutRef = useRef(() => {})
  // Intel: a list of the controls, opened from its button. The game stands still while it is open.
  const [intel, setIntel] = useState(false)
  const intelRef = useRef(false)
  const [lessonFor, setLessonFor] = useState('pointer') // whose controls it is showing
  const openIntel = (open) => {
    if (open === intelRef.current) return
    intelRef.current = open
    setIntel(open)
    soundRef.current?.pause(open || document.hidden)
    if (open) {
      setLessonFor(padInputRef.current || (buttonsRef.current ? 'touch' : 'pointer'))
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
  const openIntelRef = useRef(openIntel)
  openIntelRef.current = openIntel
  // The tutorial: a training flight through everything the jet does, a step at a time (see tutorial.js).
  const tutorialRef = useRef(null)
  const [step, setStep] = useState(null) // the step it is on (null: not running)
  const flyerNow = () => padInputRef.current || (buttonsRef.current ? 'touch' : 'pointer')
  const runTutorial = (run) => {
    const t = tutorialRef.current
    if (!t || run === t.on) return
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
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    const scene = createScene(paramsRef.current, undefined, undefined, map)
    sceneRef.current = scene
    const noise = createSound(mixRef.current)
    soundRef.current = noise
    const tutor = createTutorial(scene, {
      change: setStep,
      chime: (n) => noise.chime(n),
    })
    tutorialRef.current = tutor
    const onHide = () => noise.pause(document.hidden || intelRef.current)
    document.addEventListener('visibilitychange', onHide)
    let image = null
    // the smooth flames have a canvas of their own over the picture, at the screen's full sharpness
    const fire = fireRef.current
    let layer = null
    let fireDead = false
    const onFireLost = (e) => {
      e.preventDefault()
      layer = null
      fireDead = true
      setNoFire(true)
    }
    fire?.addEventListener('webglcontextlost', onFireLost)
    const layout = () => {
      const cw = wrap.clientWidth
      const ch = wrap.clientHeight
      if (!cw || !ch) return
      const auto = Math.min(12, Math.max(2, Math.round(Math.sqrt((cw * ch) / 100000))))
      const px = pixelRef.current > 0 ? Math.round(pixelRef.current) : auto
      const lw = Math.ceil(cw / px)
      const lh = Math.ceil(ch / px)
      if (canvas.width !== lw || canvas.height !== lh) {
        canvas.width = lw
        canvas.height = lh
        scene.resize(lw, lh)
        image = null
      }
      canvas.style.width = lw * px + 'px'
      canvas.style.height = lh * px + 'px'
      canvas.style.left = Math.round((cw - lw * px) / 2) + 'px'
      canvas.style.top = Math.round((ch - lh * px) / 2) + 'px'
      if (fire) {
        const dpr = Math.min(2, window.devicePixelRatio || 1)
        const fw = Math.round(lw * px * dpr)
        const fh = Math.round(lh * px * dpr)
        if (fire.width !== fw || fire.height !== fh) {
          fire.width = fw
          fire.height = fh
        }
        fire.style.width = canvas.style.width
        fire.style.height = canvas.style.height
        fire.style.left = canvas.style.left
        fire.style.top = canvas.style.top
      }
      scaleRef.current = px
    }
    layoutRef.current = layout
    layout()
    const ro = new ResizeObserver(layout)
    ro.observe(wrap)
    let raf = 0
    let last = performance.now()
    const triggers = triggersRef.current // who is holding the cannon's trigger
    triggers.pad = false
    triggers.mouse = false
    triggers.touch = false
    // A game controller (a PS5 pad, say): the left stick or the D-pad flies, Cross rolls, R2 fires
    // the thrusters as hard as it is squeezed, Triangle changes the view. A controller sends no
    // events when it moves: it is read every frame.
    const pad = {
      turn: 0,
      climb: 0,
      thrust: 0,
      roll: false,
      gun: false,
      missile: false,
      view: false,
      back: false,
      fwd: false,
      menu: false,
      train: false,
      skip: false,
      off: false,
    }
    const padTakes = (kind) => {
      if (padInputRef.current === kind) return
      padInputRef.current = kind
      setPadInput(kind)
    }
    const readPad = () => {
      if (pad.off || !navigator.getGamepads) return
      let gp = null
      try {
        const all = navigator.getGamepads()
        for (let i = 0; i < all.length; i++) {
          const g = all[i]
          if (g && g.connected && (!gp || (g.mapping === 'standard' && gp.mapping !== 'standard'))) gp = g
        }
      } catch {
        pad.off = true // controllers are not allowed here (a page embedded without leave to use them)
        return
      }
      let turn = 0
      let climb = 0
      let thrust = 0
      let roll = false
      let gun = false
      let missile = false
      let view = false
      let back = false
      let fwd = false
      let menu = false
      let train = false
      let skip = false
      if (gp) {
        const g = gp
        const dead = (v) => (Math.abs(v) < 0.16 ? 0 : (Math.sign(v) * (Math.abs(v) - 0.16)) / 0.84)
        const button = (i) => {
          const b = g.buttons[i]
          return b ? b.value || (b.pressed ? 1 : 0) : 0
        }
        // left stick, plus the D-pad; stick up counts as the Up key (the scene decides what Up does)
        turn = dead(g.axes[0] || 0) + (button(15) > 0.5 ? 1 : 0) - (button(14) > 0.5 ? 1 : 0)
        climb = -dead(g.axes[1] || 0) + (button(12) > 0.5 ? 1 : 0) - (button(13) > 0.5 ? 1 : 0)
        thrust = button(7) < 0.06 ? 0 : button(7) // R2
        roll = button(0) > 0.5 // Cross
        missile = button(1) > 0.5 // Circle: a missile
        gun = button(2) > 0.5 // Square: the cannon, for as long as it is held
        view = button(3) > 0.5 // Triangle
        back = button(4) > 0.5 // L1: a loop back over the top
        fwd = button(5) > 0.5 // R1: a loop forward and under
        menu = button(9) > 0.5 // Options: intel
        train = button(8) > 0.5 // Create: the tutorial, begun or ended
        skip = button(11) > 0.5 // the right stick, pressed in: on to its next step
        if (turn || climb || thrust || roll || gun || missile || view || back || fwd || menu || train || skip)
          padTakes(padKind(g.id))
        if (roll || gun || missile || view || back || fwd || menu || train || skip) wakeRef.current()
      }
      if (menu && !pad.menu) openIntelRef.current(!intelRef.current)
      if (train && !pad.train && !intelRef.current) runTutorialRef.current(!tutor.on)
      if (skip && !pad.skip && !intelRef.current) tutor.skip()
      pad.menu = menu
      pad.train = train
      pad.skip = skip
      if (intelRef.current) {
        // (the game is standing still: the buttons do nothing until it is shut again)
        pad.roll = roll
        pad.missile = missile
        pad.view = view
        pad.back = back
        pad.fwd = fwd
        return
      }
      if (roll && !pad.roll) scene.roll()
      if (missile && !pad.missile) scene.missile()
      if (back && !pad.back) scene.loop(1)
      if (fwd && !pad.fwd) scene.loop(-1)
      if (gun !== pad.gun) {
        triggers.pad = gun
        scene.setFire(triggers.pad || triggers.mouse || triggers.touch)
      }
      if (view && !pad.view) cycleView(scene)
      const changed = turn !== pad.turn || climb !== pad.climb || thrust !== pad.thrust
      pad.turn = turn
      pad.climb = climb
      pad.thrust = thrust
      pad.roll = roll
      pad.gun = gun
      pad.missile = missile
      pad.back = back
      pad.fwd = fwd
      pad.view = view
      padBusyRef.current = turn !== 0 || climb !== 0 || thrust !== 0
      // (sent every frame while the stick is held, so a nudge of the mouse cannot take the jet away)
      if (changed || turn !== 0 || climb !== 0) sendKeys()
    }
    const onPadOn = (e) => padTakes(padKind(e.gamepad.id))
    const onPadOff = () => {
      padBusyRef.current = false
      padLetGoRef.current()
    }
    window.addEventListener('gamepadconnected', onPadOn)
    window.addEventListener('gamepaddisconnected', onPadOff)
    let lastRewards = null
    let lastScore = null
    let rescuing = false
    const frame = (now) => {
      raf = requestAnimationFrame(frame)
      const dt = Math.min(0.05, Math.max(0, (now - last) / 1000))
      last = now
      if (!scene.width) return
      readPad()
      if (!intelRef.current) {
        scene.step(dt)
        if (tutor.on) {
          tutor.setFlyer(padInputRef.current || (buttonsRef.current ? 'touch' : 'pointer'))
          tutor.tick(dt)
        }
      }
      // what has just happened, and how things stand, for the sound
      const happened = scene.takeSounds()
      for (let i = 0; i < happened.length; i++) noise.play(happened[i])
      const audio = scene.audio
      if (intelRef.current) audio.gun = 0
      noise.update(audio)
      if (scene.rewards !== lastRewards) {
        if (scene.rewards?.notice && scene.rewards.notice !== lastRewards?.notice) noise.reward(scene.rewards.notice.effect)
        lastRewards = scene.rewards
        setRewards(lastRewards)
      }
      if (scene.score !== lastScore) {
        if (scene.score.banner && scene.score.banner !== lastScore?.banner) noise.announce(scene.score.banner)
        lastScore = scene.score
        setScore(lastScore)
      }
      const health = scene.hull + '/' + scene.hullMax
      if (health !== hullRef.current) {
        hullRef.current = health
        setHull([scene.hull, scene.hullMax])
      }
      {
        // (the bars of a reload move in twentieths: no more often than that is the readout redrawn)
        const a = scene.ammo
        const gl = Math.ceil(a.gunLoad * 20) / 20
        const ml = Math.ceil(a.missileLoad * 20) / 20
        const focused = scene.magnification > 1.02
        const sig = `${a.type}|${focused}|${a.rounds}|${a.roundsMax}|${gl}|${a.missiles}|${a.missilesMax}|${ml}`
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
          })
        }
      }
      if (rescuing && !scene.rescuing && !tutor.on) {
        const model = scene.aircraft
        setNote({
          n: ++noteN.current,
          text: model.label,
          sub: model.hasRails
            ? `巡航 ${Math.round(model.speed)}　机炮 ${model.gunRate} 发/秒　导弹 ${model.missiles || '∞'}`
            : '手动机头炮塔　四座自动炮塔',
        })
      }
      rescuing = scene.rescuing
      if (scene.evades !== evadesRef.current) {
        evadesRef.current = scene.evades
        setNote({
          n: ++noteN.current,
          text: '闪避成功',
          sub: scene.counterOpen ? '立即发射导弹，触发三连反击' : '',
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
      const bytes = scene.render()
      if (!image) image = new ImageData(bytes, scene.width, scene.height)
      ctx.putImageData(image, 0, 0)
      // smooth flames, if the scene asked for any this frame
      const flames = scene.flames
      if (fire && flames.count > 0 && !layer && !fireDead) {
        layer = createFlameLayer(fire)
        if (!layer) {
          fireDead = true
          setNoFire(true)
        }
      }
      if (fire && layer) layer.draw(flames.count, flames.data, fire.width / scene.width, now / 1000)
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
      scene.setKeys(turn + pad.turn, climb + pad.climb, boost, pad.thrust)
    }
    sendKeysRef.current = sendKeys
    const typing = (e) => {
      const el = e.target
      return !!el && el !== wrap && (/^(INPUT|TEXTAREA|SELECT|BUTTON|A)$/.test(el.tagName) || el.isContentEditable)
    }
    const onKey = (e) => {
      if (e.target?.closest?.('aside, header')) return
      // I opens intel; I or Escape shuts it (wherever the focus is); while it is open the keys that
      // fly the jet do nothing
      if (intelRef.current) {
        if (e.code === 'Escape' || e.code === 'KeyI') openIntelRef.current(false)
        else if (e.code.startsWith('Arrow')) e.preventDefault()
        return
      }
      if (typing(e)) return
      wakeRef.current()
      padLetGoRef.current()
      const plain = !e.repeat && !e.metaKey && !e.ctrlKey && !e.altKey
      if (e.code === 'KeyI' && plain) {
        openIntelRef.current(true)
        return
      }
      // T begins the tutorial, or ends it (so does Escape); Enter skips the step it is on
      if ((e.code === 'KeyT' && plain) || (e.code === 'Escape' && tutor.on)) {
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
      if (held.delete(e.code)) sendKeys()
    }
    const onBlur = () => {
      triggers.mouse = false
      triggers.touch = false
      scene.setFire(triggers.pad)
      held.clear()
      sendKeys()
      setBoosting(false)
      setShooting(false)
    }
    window.addEventListener('keydown', onKey)
    window.addEventListener('keyup', onKeyUp)
    window.addEventListener('blur', onBlur)
    return () => {
      cancelAnimationFrame(raf)
      ro.disconnect()
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('keyup', onKeyUp)
      window.removeEventListener('blur', onBlur)
      window.removeEventListener('gamepadconnected', onPadOn)
      window.removeEventListener('gamepaddisconnected', onPadOff)
      fire?.removeEventListener('webglcontextlost', onFireLost)
      layer?.dispose()
      document.removeEventListener('visibilitychange', onHide)
      noise.dispose()
      soundRef.current = null
      tutorialRef.current = null
      sceneRef.current = null
    }
  }, [])
  useEffect(() => {
    sceneRef.current?.setParams(paramsRef.current, map)
  }, [signature, map])
  useEffect(() => {
    layoutRef.current()
  }, [pixelSize])
  useEffect(() => {
    soundRef.current?.configure(mixRef.current)
  }, [sound, volume, radio, announcer, engineVolume, combatVolume, alertVolume, voiceVolume])
  const toScene = (e) => {
    const r = canvasRef.current.getBoundingClientRect()
    return [(e.clientX - r.left) / scaleRef.current, (e.clientY - r.top) / scaleRef.current]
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
    const { pad, mouse, touch } = triggersRef.current
    scene.setFire(pad || mouse || touch)
  }
  // the mouse's right button holds the cannon's trigger
  const fire = (on) => {
    const t = triggersRef.current
    t.mouse = on
    sceneRef.current?.setFire(on || t.pad || t.touch)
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
    sceneRef.current?.setFire(t.pad || t.mouse)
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
  return (
    <div
      ref={wrapRef}
      tabIndex={0}
      className="flight-screen"
      onContextMenu={(e) => e.preventDefault()}
      onPointerEnter={() =>
        wrapRef.current?.focus({
          preventScroll: true,
        })
      }
      onPointerMove={(e) => {
        if (intel) return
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
        padLetGo()
        const [x, y] = toScene(e)
        sceneRef.current?.pointerMove(x, y)
      }}
      onPointerDown={(e) => {
        wake()
        if (intel) {
          openIntel(false)
          return
        }
        padLetGo()
        const [x, y] = toScene(e)
        if (byFinger(e)) {
          if (!fingerScreen) setFingerScreen(true)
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
        if (byFinger(e)) endFinger(e, true)
        else if (e.button === 0) sceneRef.current?.release()
        else if (e.button === 2) fire(false)
      }}
      onPointerLeave={(e) => {
        if (byFinger(e)) endFinger(e, false)
        else {
          fire(false)
          sceneRef.current?.pointerLeave()
        }
      }}
      onPointerCancel={(e) => {
        if (byFinger(e)) endFinger(e, false)
        else {
          fire(false)
          sceneRef.current?.pointerLeave()
        }
      }}
    >
      <canvas
        ref={canvasRef}
        aria-label="像素空战。方向键或 WASD 驾驶，Shift 加力，空格切换视角，右键开火，M 发射导弹，I 查看操作说明。"
        role="img"
      />
      <canvas ref={fireRef} aria-hidden="true" />
      {showHint && (
        <FlightHelp
          intel={intel} openIntel={openIntel} step={step} runTutorial={runTutorial}
          lessonFor={lessonFor} setLessonFor={setLessonFor} wake={wake} params={params} ammo={ammo}
        />
      )}
      {step && (
        <TutorialCard step={step} flyer={padInput || (buttons ? 'touch' : 'pointer')} invertY={params.invertY} skipStep={skipStep} />
      )}
      <CombatDisplay
        note={note} step={step} rewards={rewards} weapons={params.weapons} intel={intel}
        score={score} hull={hull} buttons={buttons} ammo={ammo}
      />
      {buttons && (
        <TouchControls
          nextView={nextView} loop={loop} boosting={boosting} boostOn={boostOn} boostOff={boostOff}
          shooting={shooting} gunOn={gunOn} gunOff={gunOff} missileTap={missileTap}
          ammo={ammo} weapons={params.weapons} accentColor={params.accentColor}
        />
      )}
    </div>
  )
}
