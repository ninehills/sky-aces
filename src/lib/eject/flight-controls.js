import { clamp, hash8, wrapAngle } from './math.js'

export const STEEP = 1.4
export const DIVE = 0.62
export const FOCUS_GAIN = 0.4
export const FOCUS_ZOOM = 1.16

export function createFlightControls() {
  const input = {
    turn: 0, climb: 0, boost: false, thrust: 0, keys: false,
    pointer: null, idle: 0, diveHold: 0, autoStunt: 7,
  }

  function setKeys(turn, climb, boost, thrust = 0) {
    input.turn = clamp(turn, -1, 1)
    input.climb = clamp(climb, -1, 1)
    input.boost = boost
    input.thrust = clamp(thrust, 0, 1)
    if (input.turn || input.climb) input.keys = true
  }

  function pointerMove(x, y, pointerType = 'mouse') {
    if (input.turn || input.climb) return
    input.keys = false
    input.pointer = { x, y, pointerType }
    input.idle = 0
  }

  return { input, setKeys, pointerMove }
}

function curve(value, deadZone) {
  const t = clamp((Math.abs(value) - deadZone) / (1 - deadZone), 0, 1)
  return Math.sign(value) * t * (0.28 + 0.72 * t)
}

function pointAhead({ x, y }, view, stick, crashOn) {
  const { width, height, steerY } = view
  const turn = curve((x - (width >> 1)) / (width * 0.26), 0.045)
  const raw = (steerY - y) / Math.max(1, y < steerY ? steerY : height - steerY)
  const up = stick * Math.sign(raw) * Math.max(0, Math.abs(raw) - 0.08) / 0.92
  const scale = up >= 0 ? 0.86 : crashOn ? 0.84 : 1
  return { turn, climb: curve(up / scale, 0), dive: crashOn && up < -0.84 }
}

function pointOverhead(pointer, view, yaw, maxRate) {
  const x = pointer.x - view.jetX
  const y = pointer.y - view.jetY
  if (x * x + y * y <= 18 * 18) return 0
  const bearing = Math.atan2(x * view.cos + y * view.sin, x * view.sin - y * view.cos)
  const turn = wrapAngle(bearing - yaw) * 2.6 / maxRate
  return curve(turn, 0)
}

export function readControls(input, view, lead, {
  p, dt, time, introDone, drill, boost, crashOn, altLo, maxRate, focused, startRoll, holdCourse,
}) {
  const stick = p.invertY ? -1 : 1
  const gain = focused ? FOCUS_GAIN : 1
  const steering = p.followPointer && input.pointer && (input.idle < 5 || focused)
  const canDive = crashOn && !focused && boost <= 0.3
  let turn = 0
  let climb = 0
  let commit = false
  if (!introDone) return { want: 0, ask: 0, commit, flown: false, gain }
  if (input.keys && canDive && input.climb * stick < -0.8 && lead.z <= altLo + 3) input.diveHold += dt
  else input.diveHold = 0

  if (input.keys) {
    turn = input.turn
    climb = input.climb * stick
    commit = input.diveHold > 0.4
  } else if (steering && view.chase) {
    const cursor = pointAhead(input.pointer, view, input.pointer.pointerType === 'mouse' ? 1 : stick, crashOn)
    turn = cursor.turn
    climb = cursor.climb
    commit = canDive && cursor.dive
  } else if (steering && view.visible) {
    turn = pointOverhead(input.pointer, view, lead.yaw, maxRate)
  } else if (!focused && !holdCourse) {
    turn = 0.62 * Math.sin(time * 0.31 + 1.3) + 0.38 * Math.sin(time * 0.73 + 0.4) + 0.22 * Math.sin(time * 0.17)
    if (p.stunts && !drill) {
      input.autoStunt -= dt
      if (input.autoStunt <= 0) {
        startRoll(false)
        input.autoStunt = 9 + (hash8((time * 10) | 0) / 255) * 7
      }
    }
    return { want: clamp(turn, -1, 1) * maxRate, ask: 0, commit, flown: false, gain }
  }
  const ask = climb * (climb > 0 ? STEEP : DIVE) * gain
  return { want: turn * maxRate * gain, ask, commit, flown: true, gain }
}

export function steer(lead, want, dt, manual) {
  const previous = lead.yawRate
  if (!manual) {
    lead.yawRate += (want - previous) * (1 - Math.exp(-dt * 2.6))
    lead.yaw += lead.yawRate * dt
    return
  }
  const reversing = want * previous < 0
  const braking = reversing || Math.abs(want) < Math.abs(previous)
  const response = braking ? 20 : 2.6
  const target = reversing ? want * 2.6 / response : want
  const delta = (target - previous) * (1 - Math.exp(-dt * response))
  lead.yawRate += delta
  // Integrating the rate over the frame keeps short taps consistent at different frame rates.
  lead.yaw += target * dt - delta / response
}
