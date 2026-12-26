const padType = id => /054c|dualsense|dualshock|playstation/i.test(id) ? 'ps' : 'pad'
export const isGamepad = kind => kind === 'ps' || kind === 'pad'

function buttonsOf(pad) {
  let mask = 0
  for (let i = 0; i < pad.buttons.length && i < 31; i++) {
    const b = pad.buttons[i]
    if (b.pressed || b.value > (i === 6 || i === 7 ? 0.14 : 0.5)) mask |= 1 << i
  }
  return mask
}

function navigate(pad, mask, calibrating) {
  const x = calibrating ? 0 : pad.axes[0] || 0
  const y = calibrating ? 0 : pad.axes[1] || 0
  if ((mask & (1 << 12)) || y < -0.6) return 'up'
  if ((mask & (1 << 13)) || y > 0.6) return 'down'
  if ((mask & (1 << 14)) || x < -0.6) return 'left'
  if ((mask & (1 << 15)) || x > 0.6) return 'right'
  return ''
}

export function createInputDevice(initial, notify) {
  let device = initial, active = -1, previous = '', repeatAt = 0, available = !!navigator.getGamepads
  let lastPad = 'pad'
  const masks = []
  const suppressed = []
  const layers = new Set()
  let initialPoll = true
  let probe = null
  const frame = {
    pad: null, mask: 0, edge: 0, direction: '',
    pressed(i) { return !!(this.edge & (1 << i)) },
    held(i) { return !!(this.mask & (1 << i)) },
  }
  function change(kind) {
    if (device === kind) return
    device = kind
    notify(kind)
  }
  function local(kind) {
    active = -1
    previous = ''
    change(kind)
  }
  function disconnect(index) {
    if (masks[index]) suppressed[index] = masks[index]
    masks[index] = 0
    if (active === index) local(initial)
  }
  function bind() {
    const key = e => {
      if (!e.repeat && !e.metaKey && !e.ctrlKey && !e.altKey) local('pointer')
    }
    const pointer = e => {
      if (e.type === 'pointermove' && !(e.movementX || e.movementY)) return
      local(e.pointerType === 'touch' ? 'touch' : 'pointer')
    }
    const wheel = () => local('pointer')
    const remove = e => disconnect(e.gamepad.index)
    const bindings = { keydown: key, pointerdown: pointer, pointermove: pointer, wheel, gamepaddisconnected: remove }
    for (const [name, fn] of Object.entries(bindings)) window.addEventListener(name, fn, { capture: true, passive: true })
    return () => {
      for (const [name, fn] of Object.entries(bindings)) window.removeEventListener(name, fn, true)
    }
  }
  function read(now) {
    if (!available) return null
    let pads
    try {
      pads = navigator.getGamepads()
    } catch {
      available = false
      if (active >= 0) disconnect(active)
      return null
    }
    frame.edge = 0
    for (let i = 0; i < Math.max(pads.length, masks.length); i++) {
      const pad = pads[i]
      if (!pad?.connected) {
        if (masks[i] || i === active) disconnect(i)
        continue
      }
      const raw = buttonsOf(pad)
      if (initialPoll) suppressed[i] = raw
      suppressed[i] &= raw
      const mask = raw & ~suppressed[i]
      const edge = mask & ~masks[i]
      masks[i] = mask
      if (!edge || document.hidden) continue
      if (active !== i) previous = ''
      active = i
      lastPad = padType(pad.id)
      change(lastPad)
      frame.edge = edge
    }
    initialPoll = false
    if (active < 0 || document.hidden) return null
    const pad = pads[active]
    frame.pad = pad
    frame.mask = masks[active]
    const calibrating = probe?.(pad)
    const dir = navigate(pad, frame.mask, calibrating)
    frame.direction = ''
    if (dir && (dir !== previous || now >= repeatAt)) {
      frame.direction = dir
      repeatAt = now + (dir === previous ? 110 : 360)
    }
    previous = dir
    if (!layers.size) return frame
    let top
    for (const fn of layers) top = fn
    if (frame.edge || frame.direction) top(frame)
    return null
  }
  return {
    bind, read, calibrating: false,
    get device() { return device },
    get lastPad() { return lastPad },
    observe(fn) {
      probe = fn
      return () => { probe = null }
    },
    listen(fn) {
      layers.add(fn)
      return () => layers.delete(fn)
    },
  }
}
