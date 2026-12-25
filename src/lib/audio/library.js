const files = import.meta.glob(['../../../assets/{audio,sounds}/*.mp3', '!../../../assets/sounds/missile.mp3'], {
  eager: true, query: '?url', import: 'default',
})
const urls = Object.entries(files).map(([path, url]) => [path.split('/').pop().slice(0, -4), url])

export const loops = {
  turbine: 'engine', twin: 'engine', radial: 'engine', engine: 'engine', afterburner: 'engine',
  rain: 'air', wind: 'air', wake: 'air', alarm: 'alerts', gun: 'cannon',
}

const recordings = {
  first: [0.138, 1.48], double: [2.165, 1.46], triple: [4.195, 1.43], quad: [6.154, 1.49],
  penta: [8.164, 1.43], rampage: [10.164, 1.52], ace: [12.16, 1.5], dominating: [14.25, 1.37],
  unstoppable: [16.13, 1.5], supremacy: [18.15, 1.52], legendary: [20.15, 1.46],
  godlike: [22.3, 1.46], target: [24.18, 1.55], century: [26.2, 3.65],
}
const awards = {
  minor: [0.09, 0.97], major: [2.13, 1.1], epic: [4.08, 1.51],
}
const weapons = {
  shot0: [0.096, 0.24], shot1: [1.766, 0.32], shot2: [3.399, 0.28], shot3: [5.065, 0.36],
  skim: [7.29, 1.14], burst: [9.92, 2.46], destroy: [14, 2.22],
}
const pickups = {
  repair: [0.075, 0.68], shield: [0.75, 2.02], charge: [4.08, 1.08],
  scan: [7.95, 0.78], wingman: [9.145, 0.59], deflect: [10.08, 0.63],
}
const storm = { crack: [0, 5.68], rumble: [5.69, 5.31], arc: [11.01, 0.89] }
const wing = {
  aceAhead: [0, 1.36], aceRight: [2, 1.44], aceBehind: [4, 1.5], aceLeft: [6, 1.48],
  banditAhead: [8, 1.18], banditRight: [10, 1.22], banditBehind: [12, 1.5], banditLeft: [14, 1.4],
  breaking: [16, 1.75], pullingAway: [18, 1.6],
}
const collections = { wing, storm, announcer: recordings, medals: awards, combat: weapons, rewards: pickups }

export const shots = {
  arc: ['arc', 'world', 0.62], crack: ['crack', 'world', 0.79], rumble: ['rumble', 'world', 0.72],
  roll: ['roll', 'air', 0.23], swish: ['swish', 'air', 0.36], cloud: ['cloud', 'air', 0.29],
  chute: ['chute', 'air', 0.44], seat: ['seat', 'air', 0.69], canopy: ['canopy', 'air', 0.37],
  kick: ['kick', 'engine', 0.22], flyby: ['flyby', 'air', 0.31], pass: ['skim', 'air', 0.64],
  eject: ['eject', 'air', 0.4], splash: ['splash', 'world', 0.35], explosion: ['explosion', 'world', 0.4],
  blast: ['burst', 'world', 0.77], kill: ['destroy', 'world', 0.98],
  foeMissile: ['ignition', 'world', 0.5],
  empty: ['empty', 'cannon', 0.59], reload: ['reload', 'cannon', 0.4],
  guntail: ['guntail', 'cannon', 0.32], hit: ['hit', 'world', 0.8],
  deflect: ['deflect', 'alerts', 0.52], evade: ['roll', 'alerts', 0.41], slowmo: ['slowmo', 'alerts', 0.66],
}

export function pickupCue({ id, group }) {
  if (group === 'ally') return 'wingman'
  if (id === 'repair' || id === 'regen') return 'repair'
  if (group === 'systems') return 'scan'
  if (group === 'super' || group === 'support' && id !== 'supply') return 'shield'
  return 'charge'
}

function foldLoop(context, original) {
  const { sampleRate, length, numberOfChannels } = original
  const overlap = Math.min((sampleRate * 0.34) | 0, length >> 3)
  const n = length - overlap
  const mixed = context.createBuffer(numberOfChannels, n, sampleRate)
  for (let ch = 0; ch < numberOfChannels; ch++) {
    const data = original.getChannelData(ch)
    const out = mixed.getChannelData(ch)
    out.set(data.subarray(0, n))
    for (let i = 0; i < overlap; i++) {
      const angle = i / overlap * Math.PI / 2
      out[i] = data[i + n] * Math.cos(angle) + data[i] * Math.sin(angle)
    }
  }
  return mixed
}

export async function loadRecordings(context, ready) {
  await Promise.all(urls.map(async ([name, url]) => {
    try {
      const res = await fetch(url)
      if (!res.ok) throw Error(String(res.status))
      const buffer = await context.decodeAudioData(await res.arrayBuffer())
      if (context.state === 'closed') return
      if (loops[name]) return ready(name, foldLoop(context, buffer), 0, buffer.duration)
      const cues = collections[name]
      if (!cues) return ready(name, buffer, 0, buffer.duration)
      for (const [key, [start, duration]] of Object.entries(cues)) {
        ready(key, buffer, start, Math.min(duration, buffer.duration - start))
      }
    } catch (error) {
      if (context.state !== 'closed') console.warn('无法解码音效', name, error.message)
    }
  }))
}
