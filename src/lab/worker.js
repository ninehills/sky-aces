import { hz, schedule } from './series.js'
import { runTrial, startTrial } from './simulation.js'

let replay, timer, speed = 1
function render(steps) {
  const finished = replay.advance(steps)
  const { scene, frame } = replay
  const { stamina, staminaMax, rolls } = scene.ammo
  const pixels = scene.render().slice()
  const kills = scene.match.total
  const boss = scene.boss
  self.postMessage({
    kind: 'image', pixels, frame, hp: scene.rescuing ? 0 : scene.hull, kills,
    stamina: Math.floor(stamina + 1e-7), staminaMax, rolls, refused: scene.did.rollDenied,
    nodes: boss?.remaining, losses: replay.losses, rank: scene.career.rank, xp: scene.career.xp, commander: scene.command.rank,
    ground: boss?.kind === 'zhulong' ? {
      hp: Math.ceil(boss.hp), beam: boss.beams, cover: boss.interceptions, breaks: boss.interrupts, action: boss.action,
      bombs: scene.did.bombs, hits: scene.did.bombHits, damage: scene.did.bombDamage,
    } : null,
    award: scene.rewards?.notice?.effect.id, finished, report: finished ? replay.result() : null,
  }, [pixels.buffer])
  if (finished) clearInterval(timer)
}

function play() {
  clearInterval(timer)
  timer = setInterval(() => render(hz / 24 * speed), 1000 / 24)
}

self.onmessage = ({ data }) => {
  if (data.kind === 'run') {
    clearInterval(timer)
    replay = null
    let results = [], sentAt = -Infinity
    for (const trial of schedule(data.config)) {
      results.push(runTrial(trial))
      if (performance.now() - sentAt < 140) continue
      self.postMessage({ kind: 'results', results })
      results = []
      sentAt = performance.now()
    }
    if (results.length) self.postMessage({ kind: 'results', results })
    self.postMessage({ kind: 'complete' })
  } else if (data.kind === 'open') {
    clearInterval(timer)
    speed = data.speed
    replay = startTrial(data.trial)
    render(0)
    if (data.play) play()
  } else if (data.kind === 'pause') {
    clearInterval(timer)
  } else if (data.kind === 'play') {
    play()
  } else if (data.kind === 'speed') {
    speed = data.speed
  }
}
