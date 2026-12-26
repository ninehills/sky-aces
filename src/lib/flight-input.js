import { gamepadFlight } from './gamepad-flight.js'

const controls = {
  ArrowLeft: 'left', KeyA: 'left',
  ArrowRight: 'right', KeyD: 'right',
  ArrowUp: 'up', KeyW: 'up',
  ArrowDown: 'down', KeyS: 'down',
  ShiftLeft: 'boost', ShiftRight: 'boost', TouchBoost: 'boost',
}

function editing(target, wrap) {
  return target && target !== wrap &&
    (/^(INPUT|TEXTAREA|SELECT|BUTTON|A)$/.test(target.tagName) || target.isContentEditable)
}

export function bindFlightInput({ scene, wrap, held, triggers, state, actions }) {
  held.clear()
  for (const key of Object.keys(triggers)) triggers[key] = false
  const pad = gamepadFlight(scene, triggers, sendKeys, actions)

  function sendKeys() {
    let turn = 0
    let climb = 0
    let boost = false
    for (const code of held) {
      const control = controls[code]
      if (control === 'left') turn--
      else if (control === 'right') turn++
      else if (control === 'up') climb++
      else if (control === 'down') climb--
      else if (control === 'boost') boost = true
    }
    scene.setKeys(turn + pad.axes.turn, climb + pad.axes.climb, boost, pad.axes.thrust)
  }

  function onKeyDown(event) {
    const { code, target, repeat } = event
    if (state.panel || target?.closest?.('aside')) return
    const modified = event.metaKey || event.ctrlKey || event.altKey
    const plain = !repeat && !modified
    if (state.help) {
      if (plain && (code === 'Escape' || code === 'KeyI')) actions.closeHelp()
      return
    }
    const typing = editing(target, wrap)
    if (plain && (code === 'KeyP' || code === 'Escape' || state.paused && code === 'Enter' && !typing)) {
      event.preventDefault()
      actions.togglePause()
      return
    }
    if (state.paused || scene.promotion || typing) return
    if (scene.movie) {
      if (plain && (code === 'Enter' || code === 'Space')) {
        event.preventDefault()
        scene.skipFilm()
      }
      return
    }
    actions.wake()
    pad.release()
    if (modified) return
    if (code === 'Space' || event.key === ' ' || code === 'KeyR') {
      event.preventDefault()
      if (!repeat) scene.roll()
      return
    }
    if (code === 'KeyM') return scene.missile()
    if (controls[code]) {
      if (code.startsWith('Arrow')) event.preventDefault()
      held.add(code)
      sendKeys()
      return
    }
    if (repeat) return
    switch (code) {
      case 'KeyI': return actions.help()
      case 'KeyJ':
        triggers.keyboard = true
        return scene.setFire(true)
      case 'KeyQ': return scene.selectNode()
      case 'KeyT': return actions.train()
      case 'KeyN': return actions.skip()
      case 'Enter':
      case 'NumpadEnter':
        event.preventDefault()
        return actions.view()
      case 'KeyF': return scene.loop(1)
      case 'KeyG': return scene.loop(-1)
    }
  }

  function onKeyUp({ code }) {
    if (code === 'KeyJ') {
      triggers.keyboard = false
      scene.setFire(triggers.pad || triggers.mouse || triggers.touch)
    }
    if (held.delete(code)) sendKeys()
  }

  function onBlur() {
    if (!state.blocked) actions.pause()
  }

  window.addEventListener('keydown', onKeyDown)
  window.addEventListener('keyup', onKeyUp)
  window.addEventListener('blur', onBlur)
  function dispose() {
    window.removeEventListener('keydown', onKeyDown)
    window.removeEventListener('keyup', onKeyUp)
    window.removeEventListener('blur', onBlur)
  }
  return { update: pad.update, sendKeys, dispose }
}
