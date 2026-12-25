import { DIVE, STEEP, readControls, steer } from './flight-controls.js'
import { LOOP_T, loopOf } from './kinematics.js'
import { clamp } from './math.js'

export function createFlightState() {
  return {
    climbV: 0, climbTilt: 0, climbCmd: 0, climbNow: 0, flipping: false, flipDir: 1,
    headX: 0, headY: 0, headVX: 0, headVY: 0, hands: false, warn: false,
  }
}

export function flyPlayer(lead, flight, input, view, options) {
  const { dt, p, speed, boost, maxRate, groundAt, altLo, altHi, clearance, crashOn, time, did, pushing } = options
  let { want, ask, flown, commit, gain } = readControls(input, view, lead, options)
  steer(lead, want, dt, flown)
  const bankMax = (p.bank * Math.PI) / 180
  const rollTarget = clamp(lead.yawRate / maxRate, -1, 1) * bankMax
  lead.roll += (rollTarget - lead.roll) * (1 - Math.exp(-dt * 5))
  const trick = lead.loop >= 0 && lead.loopDelay <= 0
  const turnRate = ((Math.PI * 2) / LOOP_T) * (1 + 0.15 * boost)
  const pushRate = turnRate * 0.85 // (a pilot can pull a little harder than he can push)
  const hardBack = ask >= STEEP * 0.97 && !commit
  const hardFwd = ask <= -DIVE * 0.97 && !commit
  // (the thrusters, opened by the pilot: not the push the jet gives itself as it flies off after a rescue)
  const thrusting = boost > 0.3 && (pushing || input.thrust > 0.3)
  // (left to itself, it makes its own way back to its cruising height)
  if (!flown) ask = clamp((p.altitude - lead.z) * 0.012, -0.3, 0.35)
  if (trick) {
    flight.flipping = false
    flight.climbCmd = 0 // (a loop flown for him ends level, wherever it began)
  } else if (flight.flipping) {
    const held = flight.flipDir > 0 ? hardBack : hardFwd
    const on = held || Math.abs(flight.climbCmd) > Math.PI / 2
    flight.climbCmd += flight.flipDir * (on ? 1 : -1) * (flight.flipDir > 0 ? turnRate : pushRate) * dt
    if (Math.abs(flight.climbCmd) >= Math.PI * 2) {
      // right round: a whole turn is no turn
      if (flight.flipDir > 0) did.back++
      else did.fwd++
      flight.climbCmd -= flight.flipDir * Math.PI * 2
      lead.pitch -= flight.flipDir * Math.PI * 2
      if (!held || !thrusting) flight.flipping = false
    } else if (!on && Math.abs(flight.climbCmd) <= (flight.flipDir > 0 ? STEEP : DIVE)) flight.flipping = false
  } else if (thrusting && hardBack) {
    flight.climbCmd += turnRate * dt
    if (flight.climbCmd >= STEEP) { flight.flipping = true; flight.flipDir = 1 }
  } else if (thrusting && hardFwd) {
    flight.climbCmd -= pushRate * dt
    if (flight.climbCmd <= -DIVE) { flight.flipping = true; flight.flipDir = -1 }
  } else {
    // (it settles gently on the angle asked for; a dive that is meant goes steeper than the stick alone will)
    const desired = commit ? -0.9 : ask
    const gainLimit = Math.abs(desired) < Math.abs(flight.climbCmd) ? 1 : gain
    const delta = (desired - flight.climbCmd) * (1 - Math.exp(-dt * 8))
    flight.climbCmd += clamp(delta, -pushRate * dt * gainLimit, turnRate * dt * gainLimit)
  }
  flight.hands = flown
  const inLoop = trick || flight.flipping
  const round = trick ? loopOf(lead) : flight.climbCmd
  const zWas = lead.z
  // up or down by as much as its nose points up or down …
  let dz = speed * Math.sin(round) * dt
  if (!inLoop && !commit) {
    // … flattening out as it comes to the ground, or to its ceiling
    if (dz > 0) dz *= lead.condition.climb
    if (dz < 0) dz *= clamp((lead.z - altLo) / 14, 0, 1)
    else dz *= clamp((altHi - lead.z) / 14, 0, 1)
  }
  // … and along by the rest
  const along = inLoop ? Math.cos(round) : Math.sqrt(Math.max(0.03, 1 - clamp(dz / Math.max(speed * dt, 1e-6), -1, 1) ** 2))
  lead.vx = Math.sin(lead.yaw) * speed * along
  lead.vy = -Math.cos(lead.yaw) * speed * along
  lead.x += lead.vx * dt
  lead.y += lead.vy * dt
  const hard = groundAt(lead.x, lead.y) + clearance * 0.7
  lead.z += dz + (inLoop ? 0 : Math.cos(time * 0.9) * 1.35 * dt) // (level, it is never quite still)
  let struck = false
  if (inLoop) {
    // a loop is flown as it is: without the air for it under the jet, it ends in the ground.
    // (The pilot is thrown clear a moment before, as from any crash.)
    const ground = Math.max(groundAt(lead.x, lead.y), groundAt(lead.x + lead.vx * 0.12, lead.y + lead.vy * 0.12))
    if (crashOn) struck = dz < 0 && lead.z - ground < Math.max(3.4, (-dz / Math.max(dt, 1e-4)) * 0.1)
    else if (lead.z < hard) lead.z = hard // (with crashes turned off, the ground only stops it)
    commit = false
  } else if (!commit) {
    // the ground rising under it lifts it; and, last resort, it is never closer to what is right
    // underneath than most of the clearance
    if (lead.z < altLo) lead.z += Math.min(speed * dt, (altLo - lead.z) * (1 - Math.exp(-dt * 4)))
    if (lead.z < hard) lead.z += (hard - lead.z) * (1 - Math.exp(-dt * 22))
  }
  dz = lead.z - zWas
  const riseNow = dz / Math.max(dt, 1e-4)
  // the warning: a dive that is meant, or a loop that is about to meet the ground
  flight.warn = commit || input.diveHold > 0.05 || (inLoop && crashOn && riseNow < -6 && (lead.z - hard) / -riseNow < 1.1)
  flight.climbV += (riseNow - flight.climbV) * (1 - Math.exp(-dt * 6))
  // nose up in a climb, down in a dive (the gentle cruise bob does not count)
  const climbing = Math.sign(flight.climbV) * Math.max(0, Math.abs(flight.climbV) - 3)
  flight.climbTilt = clamp((climbing / Math.max(20, speed)) * 1.25, -0.5, 0.5)
  const rising = Math.sign(riseNow) * Math.max(0, Math.abs(riseNow) - 2)
  flight.climbNow = inLoop ? 0 : Math.asin(clamp(rising / Math.max(20, speed), -0.995, 0.995))
  if (inLoop) lead.pitch += (round - lead.pitch) * (1 - Math.exp(-dt * 14))
  else {
    // (coming out of a loop its nose is already where it should be: a whole turn is no turn)
    if (lead.pitch > Math.PI) lead.pitch -= Math.PI * 2
    else if (lead.pitch < -Math.PI) lead.pitch += Math.PI * 2
    const pitchTarget = Math.abs(lead.yawRate / maxRate) * 0.1 + flight.climbNow
    lead.pitch += (pitchTarget - lead.pitch) * (1 - Math.exp(-dt * 14))
  }
  // the pilot's head: it leans into a turn, sinks in a climb and under thrust, lifts in a
  // dive, and is never quite still. On a soft spring, so it overshoots a little and settles.
  const hxGoal = clamp(lead.yawRate / maxRate, -1, 1) * 6.4 + Math.sin(time * 0.53) * 0.3
  const hyGoal = clamp(flight.climbTilt / 0.5, -1, 1) * 3.4 + boost * 1.6 + Math.sin(time * 0.71 + 1) * 0.25
  flight.headVX += ((hxGoal - flight.headX) * 64 - flight.headVX * 11) * dt
  flight.headVY += ((hyGoal - flight.headY) * 64 - flight.headVY * 11) * dt
  flight.headX = clamp(flight.headX + flight.headVX * dt, -8, 8)
  flight.headY = clamp(flight.headY + flight.headVY * dt, -5, 5)
  // a dive that was meant: a moment before the jet meets the ground, the pilot is thrown clear
  if (commit) {
    const under = Math.max(
      groundAt(lead.x, lead.y),
      groundAt(lead.x + lead.vx * 0.2, lead.y + lead.vy * 0.2),
      groundAt(lead.x + lead.vx * 0.4, lead.y + lead.vy * 0.4),
    )
    const gap = lead.z - under
    if (gap < 3.4 || gap < Math.max(8, -flight.climbV) * 0.4) struck = true
  }
  return { riseNow, struck }
}
