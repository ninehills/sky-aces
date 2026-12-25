const limit = value => Math.max(0, Math.min(1, value))

export function createFlightSound(mixer) {
  let nextAlert = 0
  let alert = ''
  let rounds = 0
  let nextShot = 0
  let pitchIndex = 0
  let burst = 0
  let tailAt = 0
  const variation = [1.01, 0.974, 1.045, 0.993, 0.953, 1.039, 1.017]

  function alerts(s) {
    const state = s.threat >= 1 ? 'roll' : s.threat > 0 ? 'danger' : s.lock >= 1 ? 'lock' : s.lock > 0 ? 'tracking' : ''
    const first = alert !== state
    alert = state
    if (!state || !first && mixer.now < nextAlert) return
    if (state === 'roll' || state === 'danger') {
      const urgent = state === 'roll'
      const f = urgent ? 1510 : 660 + s.threat * 140
      mixer.signal(f, f * 1.1, urgent ? 0.16 : 0.105, 0.103, 0, s.threatPan)
      if (!urgent) mixer.signal(f * 0.81, f * 0.81, 0.084, 0.09, 0.09, s.threatPan)
      nextAlert = mixer.now + (urgent ? 0.118 : 0.53 - 0.33 * s.threat)
      return
    }
    if (state === 'lock') {
      mixer.signal(1290, 1290, first ? 0.073 : 0.035, 0.11, 0, 0)
      if (first) mixer.signal(1520, 1520, 0.064, 0.135, 0.095, 0)
      nextAlert = mixer.now + 0.75
      return
    }
    mixer.signal(870, 900, 0.055, 0.086, 0, 0)
    nextAlert = mixer.now + 0.27 - 0.163 * s.lock
  }

  function cannon(s) {
    const n = Math.min(6, s.rounds - rounds)
    rounds = s.rounds
    const t = mixer.now
    const interval = 1 / s.rate
    if (n > 0) {
      const rate = (s.type === 'bomber' ? 0.79 : s.type === 'interceptor' ? 1.08 : 0.96) * (1 - 0.3 * s.slow)
      const volume = 0.58 * Math.min(1, Math.sqrt(15 / s.rate))
      nextShot = Math.max(t, Math.min(t + interval, nextShot))
      for (let i = 0; i < n; i++) {
        const pitch = rate * variation[pitchIndex++ % variation.length]
        const pan = s.type === 'bomber' ? 0 : pitchIndex & 1 ? 0.16 : -0.16
        mixer.play('shot' + (pitchIndex & 3), 'cannon', volume, pitch, pan, nextShot - t)
        nextShot += interval
      }
      burst += n
      tailAt = t + Math.max(0.085, 1.5 * interval)
    }
    const firing = burst >= 2 && t < tailAt
    if (burst && t >= tailAt) {
      if (burst >= 4) mixer.play('guntail', 'cannon', 0.31, 0.87, 0, 0)
      burst = 0
      nextShot = 0
    }
    const belt = firing && s.rate >= 12 ? 0.12 + 0.16 * limit(s.rate / 60) : 0
    mixer.loop('gun', belt, 0.8 + limit(s.rate / 72) * 0.52, 0.015)
    return firing
  }

  return function update(s, speaking, live) {
    if (!live) {
      rounds = s.rounds
      burst = 0
      alert = ''
      return
    }
    const firing = cannon(s)
    const boost = limit(s.boost)
    const speed = Math.min(1.8, Math.max(0, s.speed))
    const pressure = 0.68 + 0.23 * speed + 0.22 * boost
    const pitch = (0.8 + 0.18 * speed + 0.126 * boost) * (1 - 0.23 * s.slow)
    const power = s.jet * pressure
    mixer.mix(limit(s.cockpit), limit(s.slow), speaking, firing)
    mixer.loop('turbine', s.type === 'fighter' ? power * 1.07 : 0, pitch, 0.125)
    mixer.loop('twin', s.type === 'interceptor' ? power * 0.375 : 0, pitch * 1.14, 0.125)
    mixer.loop('radial', s.type === 'bomber' ? power * 0.35 : 0, pitch * 0.94, 0.13)
    mixer.loop('engine', power * (s.type === 'bomber' ? 0.076 : 0.21), pitch, 0.12)
    mixer.loop('afterburner', power * boost * boost * 0.47, pitch, 0.087)
    mixer.loop('wind', Math.max(s.air * 0.42, s.jet * (0.027 * speed ** 2 + 0.046 * s.gust + 0.079 * s.cloud + 0.025 * s.bank)), 0.7 + speed * 0.31, 0.21)
    mixer.loop('rain', s.rain * (0.64 + 0.25 * s.cockpit), 0.89 + speed * 0.11 + 0.04 * s.gust, 0.21)
    mixer.loop('wake', s.jet * limit(s.spray) * 0.67, 0.75 + speed * 0.22, 0.07)
    mixer.loop('alarm', s.alarm ? 0.43 : 0, 1, 0.04)
    alerts(s)
  }
}
