import { hz, schedule } from './series.js'
import { runTrial, startTrial } from './simulation.js'

let replay, timer, speed = 1
function render(steps) {
  const finished = replay.advance(steps)
  const { scene, frame } = replay
  const pixels = scene.render().slice()
  self.postMessage({
    kind: 'image', pixels, frame, hp: scene.rescuing ? 0 : scene.hull, kills: scene.rescuing ? scene.score.banner.total : scene.kills,
    rank: scene.career.rank, xp: scene.career.xp, commander: scene.command.rank,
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
    for (const trial of schedule(data.config)) self.postMessage({ kind: 'result', result: runTrial(trial) })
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
