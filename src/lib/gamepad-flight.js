export function axisResponse(value, deadZone, curve) {
  if (!value || Math.abs(value) <= deadZone) return 0
  return Math.sign(value) * ((Math.abs(value) - deadZone) / (1 - deadZone)) ** curve
}

export function gamepadFlight(scene, triggers, sendKeys, actions) {
  let active = false
  let armed = false
  const axes = { turn: 0, climb: 0, thrust: 0 }
  function stick(turn, climb, thrust) {
    if (turn === axes.turn && climb === axes.climb && thrust === axes.thrust) return
    axes.turn = turn
    axes.climb = climb
    axes.thrust = thrust
    sendKeys()
  }
  function cannon(fire) {
    if (triggers.pad === fire) return
    triggers.pad = fire
    scene.setFire(fire || triggers.mouse || triggers.keyboard || triggers.touch)
  }
  function release() {
    if (!active) return
    active = false
    armed = false
    cannon(false)
    stick(0, 0, 0)
  }
  function update(frame, settings) {
    if (!frame) return release()
    if (frame.edge) actions.wake()
    if (frame.pressed(9)) return actions.pause()
    if (scene.movie) {
      release()
      if (frame.pressed(0)) scene.skipFilm()
      return
    }
    if (frame.pressed(10)) return actions.help()
    if (frame.pressed(8)) return actions.train()
    if (frame.pressed(11)) actions.skip()
    if (!active) {
      active = true
      scene.pointerLeave()
      triggers.mouse = false
      scene.setFire(triggers.touch || triggers.keyboard)
    }
    if (frame.pressed(0)) scene.roll()
    if (frame.pressed(1)) scene.missile()
    if (frame.pressed(3)) actions.view()
    if (frame.pressed(4)) scene.loop(1)
    if (frame.pressed(5)) scene.loop(-1)
    if (frame.pressed(6)) scene.selectNode()
    if (!frame.held(2) || frame.pressed(2)) armed = true
    cannon(armed && frame.held(2))
    const { axes, buttons } = frame.pad
    const dead = settings.padDeadZone
    const curve = settings.padCurve
    const turn = axisResponse(axes[0], dead, curve) + Number(frame.held(15)) - Number(frame.held(14))
    const climb = -axisResponse(axes[1], dead, curve) + Number(frame.held(12)) - Number(frame.held(13))
    const thrust = buttons[7]?.value || Number(frame.held(7))
    stick(turn, climb, thrust > 0.06 ? thrust : 0)
  }
  return { axes, update, release }
}
