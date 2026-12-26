import { SUPER_KILLS } from './eject/score.js'
import { carrierCue } from './audio/carrier.js'
import { createMixer } from './audio/mixer.js'
import { createFlightSound } from './audio/flight.js'
import { pickupCue, shots } from './audio/library.js'

const intervals = {
  blast: 0.095, kill: 0.115, explosion: 0.13, pass: 0.86, splash: 0.145,
  ratchet: 0.13, deflect: 0.185, confirm: 0.064, hit: 0.065, missile: 0.08, automatic: 0.046,
}

export function createSound(initial) {
  let settings = initial
  let context = null
  let mixer = null
  let flight = null
  let suspended = false
  let choosing = false
  let retired = false
  let spokenUntil = 0
  let wingUntil = 0
  let queued = null
  let lastLaunch = -2
  let take = 0
  let radioIn = 0
  let radioOut = 0
  const cooldown = new Map()
  const audible = () => context?.state === 'running' && settings.sound && !suspended

  function unlock() {
    if (retired || suspended || !settings.sound) return
    if (!context) {
      const Audio = window.AudioContext || window.webkitAudioContext
      if (!Audio) return
      try {
        context = new Audio({ latencyHint: 'interactive' })
        mixer = createMixer(context)
        mixer.adjust(settings)
        mixer.focus(choosing)
        flight = createFlightSound(mixer)
      } catch {
        dispose()
        return
      }
    }
    if (context.state !== 'running') context.resume().catch(() => {})
  }

  function play(event) {
    if (!audible()) return
    const { name, level = 1, pan = 0 } = typeof event === 'string' ? { name: event } : event
    if (intervals[name]) {
      if (cooldown.get(name) > mixer.now) return
      cooldown.set(name, mixer.now + intervals[name])
    }
    const rate = 1 + Math.sin(++take * 27.131) * 0.058
    if (name === 'ratchet') {
      mixer.play('empty', 'cannon', 0.62, 0.8, 0, 0)
      mixer.signal(2600, 620, 0.106, 0.021, 0, -0.09)
      mixer.signal(1030, 155, 0.128, 0.045, 0.051, 0.09)
      return
    }
    if (name === 'missile') {
      const gain = mixer.now - lastLaunch < 0.65 ? 0.45 : 0.65
      mixer.play('ignition', 'cannon', gain, rate, pan, 0)
      lastLaunch = mixer.now
      return
    }
    if (name === 'release') {
      mixer.signal(230, 100, 0.16, 0.087, 0, 0)
      mixer.play('shot0', 'cannon', 0.13, 0.51, 0, 0)
      return
    }
    if (name === 'confirm') {
      mixer.signal(1670, 1190, 0.061, 0.082, 0, pan)
      mixer.signal(660, 510, 0.054, 0.06, 0.016, pan)
      return
    }
    if (name === 'radioIn' || name === 'radioOut') {
      if (!settings.radio || !settings.voiceVolume) return
      const cue = name === 'radioIn' ? 'radio-in' + (++radioIn % 3 + 1) : 'radio-out' + (++radioOut % 3 + 1)
      spokenUntil = mixer.now + mixer.play(cue, 'radio', 0.48, 1, 0, 0)
      return
    }
    if (name === 'automatic') {
      mixer.play('shot' + (take % 4), 'world', 0.33 * level, rate * 0.83, pan, 0)
      return
    }
    const shot = shots[name]
    if (!shot) return carrierCue(mixer, name, pan, level)
    const [cue, channel, gain] = shot
    mixer.play(cue, channel, gain * level, rate, pan, 0)
    if (name === 'blast' || name === 'kill') {
      mixer.play('blast', 'world', 0.115 * level, rate * 0.85, pan, 0.037)
    }
  }

  function announce(banner) {
    if (!audible() || banner.id === 'debrief') {
      queued = null
      return
    }
    const { id, tier } = banner
    const medal = tier >= 2 ? 'epic' : tier === 1 ? 'major' : 'minor'
    mixer.play(medal, 'alerts', tier === 3 ? 0.68 : tier ? 0.47 : 0.34, 1, 0, 0)
    if (!settings.announcer || !settings.voiceVolume) return
    if (queued && queued.tier > tier) return
    queued = { id: banner.century > SUPER_KILLS ? 'godlike' : id, tier, at: mixer.now + (tier === 3 ? 0.14 : 0.072) }
  }

  function update(state) {
    if (!flight) return
    const live = audible()
    const t = mixer.now
    if (live && queued && t >= Math.max(queued.at, spokenUntil)) {
      const duration = mixer.play(queued.id, 'speech', 1.05, 1, 0, 0)
      if (duration || t - queued.at > 1.5) queued = null
      spokenUntil = t + duration
    }
    flight(state, t < Math.max(spokenUntil, wingUntil), live)
  }

  function dispose() {
    retired = true
    if (context) context.close().catch(() => {})
    context = mixer = flight = queued = null
  }

  return {
    play, announce, update, unlock, dispose,
    report(call) {
      if (!mixer) return
      const clear = call && audible() && settings.radio && settings.voiceVolume && mixer.now >= spokenUntil && !queued
      wingUntil = mixer.now + mixer.transmit(clear ? call : null)
    },
    reward(effect) {
      if (!audible()) return
      mixer.play(pickupCue(effect), 'alerts', 0.34, 1, 0, 0.24)
    },
    promotion(rank) {
      choosing = !!rank
      mixer?.focus(choosing)
      if (!rank || !audible()) return
      const general = rank >= 8
      const stamp = rank === 10 ? 0.82 : general ? 0.72 : 0.63
      mixer.play(general ? 'epic' : 'major', 'promotion', stamp, general ? 0.91 : 1.08, 0, 0.19)
      mixer.signal(92, 630, 0.11, 0.32, 0, 0, 'promotion')
      mixer.signal(210, 47, 0.28, 0.48, 0.23, 0, 'promotion')
      for (const side of [-1, 1]) {
        mixer.play('ignition', 'promotion', 0.16, 1.57, side * 0.68, 0.11)
        mixer.signal(960, 2020 + 55 * side, 0.057, 0.47, 0.29, side * 0.72, 'promotion')
        if (general) mixer.signal(2640, 3540 + 70 * side, 0.036, 0.61, 0.52, side * 0.58, 'promotion')
      }
    },
    hover(index) {
      if (audible()) mixer.signal(1280, 710, 0.047, 0.049, 0, (index - 1) * 0.32, 'promotion')
    },
    choose() {
      if (!audible()) return
      mixer.signal(420, 1510, 0.1, 0.18, 0, 0, 'promotion')
      mixer.signal(1560, 2120, 0.08, 0.26, 0.054, 0, 'promotion')
      mixer.play('minor', 'promotion', 0.45, 1.26, 0, 0.068)
    },
    chime(count) {
      if (!audible()) return
      const pitches = count > 2 ? [660, 880, 1320] : [880, 1320]
      pitches.forEach((f, i) => mixer.signal(f, f, 0.12, 0.3, i * 0.088, 0))
    },
    configure(next) {
      settings = next
      if (!next.sound || !next.announcer || !next.voiceVolume) {
        queued = null
        spokenUntil = 0
      }
      mixer?.adjust(settings)
    },
    pause(hidden) {
      if (suspended === hidden) return
      suspended = hidden
      if (!context) return
      if (hidden) context.suspend().catch(() => {})
      else if (settings.sound) context.resume().catch(() => {})
    },
  }
}
