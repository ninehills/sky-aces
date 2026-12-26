import { loadRecordings, loops } from './library.js'

const ceiling = Float32Array.from({ length: 4097 }, (_, i) => {
  const x = (i - 2048) / 2048
  const level = Math.abs(x)
  return level <= 0.66 ? x : Math.sign(x) * (0.66 + 0.28 * Math.tanh((level - 0.66) / 0.28))
})

export function createMixer(context) {
  const samples = new Map()
  const beds = new Map()
  const active = new Set()
  const targets = new WeakMap()
  const gain = (level, output) => {
    const node = context.createGain()
    node.gain.value = level
    node.connect(output)
    return node
  }
  const filter = output => {
    const node = context.createBiquadFilter()
    node.frequency.value = 19000
    node.Q.value = -1
    node.connect(output)
    return node
  }
  const glide = (param, value, lag) => {
    if (targets.get(param) === value) return
    targets.set(param, value)
    param.setTargetAtTime(value, context.currentTime, lag)
  }
  const safety = context.createWaveShaper()
  safety.curve = ceiling
  safety.connect(context.destination)
  const master = gain(0, safety)
  const compressor = context.createDynamicsCompressor()
  compressor.threshold.value = -10
  compressor.knee.value = 8
  compressor.ratio.value = 5
  compressor.attack.value = 0.004
  compressor.release.value = 0.14
  compressor.connect(master)
  const game = gain(1, compressor)
  const duck = gain(1, game)
  const world = filter(duck)
  const ambient = gain(1, world)
  const cockpit = filter(ambient)
  const voices = gain(1, game)
  const channels = {
    engine: gain(1, cockpit), air: gain(1, cockpit), world: gain(1, cockpit), cannon: gain(1, world),
    alerts: gain(1, game), promotion: gain(1, compressor), radio: gain(1, voices), speech: gain(1, voices),
  }

  const wing = gain(0, channels.radio)
  channels.wing = wing

  function adjust(settings) {
    glide(master.gain, settings.sound ? settings.volume * 1.25 : 0, 0.016)
    for (const group of ['engine', 'air']) glide(channels[group].gain, settings.engineVolume, 0.04)
    for (const group of ['world', 'cannon']) glide(channels[group].gain, settings.combatVolume, 0.04)
    glide(channels.alerts.gain, settings.alertVolume, 0.04)
    glide(channels.promotion.gain, settings.alertVolume, 0.04)
    glide(voices.gain, settings.voiceVolume, 0.025)
    glide(channels.radio.gain, Number(settings.radio), 0.018)
    glide(channels.speech.gain, Number(settings.announcer), 0.018)
  }

  function load(name, buffer, offset, duration) {
    if (!loops[name]) {
      samples.set(name, { buffer, offset, duration })
      return
    }
    const source = context.createBufferSource()
    const amplitude = gain(0, channels[loops[name]])
    source.buffer = buffer
    source.loop = true
    source.connect(amplitude)
    source.start()
    beds.set(name, { source, amplitude })
  }

  function loop(name, level, rate, lag) {
    const bed = beds.get(name)
    if (!bed) return
    glide(bed.amplitude.gain, level, lag)
    glide(bed.source.playbackRate, rate, 0.11)
  }

  function play(name, channel, volume, rate, pan, delay) {
    const sample = samples.get(name)
    if (!sample || volume < 0.008 || (active.size >= 44 && channel !== 'speech' && channel !== 'alerts')) return 0
    const source = context.createBufferSource()
    const out = channels[channel]
    const stereo = Math.abs(pan) > 0.015 && context.createStereoPanner ? context.createStereoPanner() : null
    if (stereo) {
      stereo.pan.value = Math.min(1, Math.max(-1, pan))
      stereo.connect(out)
    }
    const amplitude = gain(0, stereo || out)
    const when = context.currentTime + delay
    const duration = sample.duration / rate
    amplitude.gain.setValueAtTime(0, when)
    amplitude.gain.linearRampToValueAtTime(volume, when + 0.002)
    amplitude.gain.setValueAtTime(volume, when + duration * 0.91)
    amplitude.gain.linearRampToValueAtTime(0, when + duration)
    source.buffer = sample.buffer
    source.playbackRate.value = rate
    source.connect(amplitude)
    active.add(source)
    source.onended = () => {
      active.delete(source)
      source.disconnect()
      amplitude.disconnect()
      stereo?.disconnect()
    }
    source.start(when, sample.offset, sample.duration)
    return duration + delay
  }

  function signal(frequency, end, level, duration, delay, pan, channel = 'alerts') {
    const osc = context.createOscillator()
    osc.type = 'triangle'
    const stereo = pan && context.createStereoPanner ? context.createStereoPanner() : null
    if (stereo) {
      stereo.pan.value = pan
      stereo.connect(channels[channel])
    }
    const levelNode = gain(0, stereo || channels[channel])
    const t = context.currentTime + delay
    osc.frequency.setValueAtTime(frequency, t)
    osc.frequency.exponentialRampToValueAtTime(end, t + duration * 0.54)
    levelNode.gain.setValueAtTime(0, t)
    levelNode.gain.linearRampToValueAtTime(level, t + 0.004)
    levelNode.gain.setValueAtTime(level * 0.78, t + duration * 0.32)
    levelNode.gain.exponentialRampToValueAtTime(0.0001, t + duration)
    osc.connect(levelNode)
    osc.onended = () => {
      osc.disconnect()
      levelNode.disconnect()
      stereo?.disconnect()
    }
    osc.start(t)
    osc.stop(t + duration)
  }

  loadRecordings(context, load)
  return {
    adjust, loop, play, signal,
    focus(active) {
      glide(game.gain, active ? 0 : 1, active ? 0.035 : 0.085)
    },
    transmit(call) {
      glide(wing.gain, Number(!!call), 0.012)
      return call ? play(call.cue, 'wing', 0.64, 1, call.pan, 0) : 0
    },
    get now() { return context.currentTime },
    mix(inside, slow, speech, firing) {
      glide(duck.gain, speech ? 0.42 : 1, speech ? 0.03 : 0.22)
      glide(cockpit.frequency, 19000 * Math.pow(0.094, inside), 0.11)
      glide(world.frequency, 19000 * Math.pow(0.03, slow), 0.045)
      glide(ambient.gain, firing ? 0.71 : 1, 0.04)
    },
  }
}
