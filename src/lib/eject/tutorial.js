const STEPS = [
  { id: 'turn', group: 'Fly', drill: 'calm' },
  { id: 'climb', group: 'Fly', drill: 'calm' },
  { id: 'dive', group: 'Fly', drill: 'calm' },
  { id: 'thrust', group: 'Fly', drill: 'calm' },
  { id: 'view', group: 'Fly', drill: 'calm' },
  { id: 'roll', group: 'Tricks', drill: 'calm' },
  { id: 'backflip', group: 'Tricks', drill: 'calm' },
  { id: 'frontflip', group: 'Tricks', drill: 'calm' },
  { id: 'lock', group: 'Fight', drill: 'target' },
  { id: 'cannon', group: 'Fight', drill: 'target' },
  { id: 'missile', group: 'Fight', drill: 'target' },
  { id: 'dodge', group: 'Fight', drill: 'attack' },
  { id: 'counter', group: 'Fight', drill: 'attack' },
  { id: 'eject', group: 'Bail out', drill: 'calm' },
]

export function lessonWords(id, flyer, stick, view) {
  const pad = flyer === 'ps' || flyer === 'pad'
  const touch = flyer === 'touch'
  const control = (pointer, finger, sony, other) => pad ? (flyer === 'ps' ? sony : other) : touch ? finger : pointer
  const pitch = up => {
    const down = up === stick
    const dir = down ? '下' : '上'
    const key = down ? 'S' : 'W'
    const mouse = view === 'top' ? '' : `向${up ? '上' : '下'}移动鼠标，或`
    if (pad) return down ? '向后拉左摇杆。' : '向前推左摇杆。'
    return touch ? `向${dir}拖动。` : `${mouse}按住 ${key} 键。`
  }
  const missile = control('单击鼠标右键', '点击导弹', '按 ○', '按 B')
  const roll = control('按空格键', '轻触画面', '按 ×', '按 A')
  switch (id) {
    case 'turn':
      return { title: '转向', how: pad ? '左右移动左摇杆。' : touch ? '左右拖动。' : '左右移动鼠标，或按住 A / D 键。' }
    case 'climb':
      return { title: '爬升', how: pitch(true) }
    case 'dive':
      return { title: '俯冲', how: pitch(false) + '接近地面时及时改平。' }
    case 'thrust':
      return { title: '加力', how: '按住' + control(' Shift 键。', '加力。', ' R2。', ' RT。') }
    case 'view':
      return { title: '切换视角', how: control('按回车键', '点击视角', '按 △', '按 Y') + '，在俯视、追尾和座舱之间切换。' }
    case 'roll':
      return { title: '横滚', how: roll + '，完成一次横滚。' }
    case 'backflip':
      return { title: '后空翻', how: '加力并保持最大角度爬升，直到翻转一周。也可' + control('按 F 键。', '点击筋斗。', '按 L1。', '按 LB。') }
    case 'frontflip':
      return { title: '前空翻', how: '先升高，再加力并保持最大角度俯冲，直到翻转一周。' + control('也可按 G 键。', '', '也可按 R1。', '也可按 RB。') }
    case 'lock':
      return { title: '锁定目标', how: '转向前方的靶机，将它保持在正前方，直到目标框变红。' }
    case 'cannon':
      return { title: '机炮射击', how: '对准靶机，按住' + control('鼠标左键', '机炮', ' □', ' X') + '连续射击。' }
    case 'missile':
      return { title: '发射导弹', how: `等目标框变红后${missile}，导弹会自动追踪靶机。` }
    case 'dodge':
      return { title: '闪避导弹', how: `来袭导弹的两道圆环重合时${roll}，用横滚闪避。训练时不会受伤。` }
    case 'counter':
      return { title: '闪避反击', how: `再次闪避导弹，成功后立即${missile}，触发三连反击。` }
    case 'eject':
      return { title: '弹射逃生', how: '松开加力，持续俯冲至触地，弹射后等待救援。' }
  }
}

/**
 * `change` is told whenever what the card should show changes (null: the tutorial is over);
 * `chime` when a step has been done (2) or all of them (3).
 */
export function createTutorial(scene, tell) {
  let steps = []
  let at = -1 // the step it is on (-1: not running)
  let phase = 'do'
  let wait = 0 // seconds until it moves on
  let flyer = 'pointer'
  // how things stood when the step began, and what has been done in it since
  const base = { rolls: 0, back: 0, fwd: 0, rounds: 0, launched: 0, missileKills: 0, struck: 0, evades: 0, counters: 0 }
  let turned = 0
  let rose = 0
  let fell = 0
  let held = 0
  let lastYaw = 0
  let lastZ = 0
  let view0 = 'top'
  let bailed = false
  let hitT = 0 // seconds since a missile last got through
  let shown = ''

  const mark = () => {
    const d = scene.did
    base.rolls = d.rolls
    base.back = d.back
    base.fwd = d.fwd
    base.rounds = d.rounds
    base.launched = d.launched
    base.missileKills = d.missileKills
    base.struck = d.struck
    base.evades = d.evades
    base.counters = d.counters
  }
  const enter = (n) => {
    at = n
    phase = 'do'
    turned = 0
    rose = 0
    fell = 0
    held = 0
    bailed = false
    hitT = 99
    const d = scene.did
    lastYaw = d.yaw
    lastZ = d.z
    view0 = scene.view
    scene.drill(steps[n].drill)
  }
  const next = () => {
    if (at + 1 < steps.length) enter(at + 1)
    else {
      // that was the last: the sky fills up again
      phase = 'end'
      wait = 4
      scene.drill('')
      tell.chime(3)
    }
  }
  const send = (progress, hint) => {
    const s = steps[at]
    const view = scene.view
    const p = Math.round(Math.min(1, Math.max(0, progress)) * 40) / 40
    const sig = `${at}|${phase}|${p}|${hint}|${view}`
    if (sig === shown) return
    shown = sig
    tell.change({ index: at, count: steps.length, id: s.id, group: s.group, phase, progress: p, hint, view })
  }
  const over = () => phase === 'end' // (asked through a function: the compiler loses track of it across next())
  const stop = () => {
    if (at < 0) return
    at = -1
    shown = ''
    scene.drill('')
    tell.change(null)
  }

  return {
    get on() { return at >= 0 },
    /** who is flying (it changes which things can be asked for, and a hint or two) */
    setFlyer(f) { flyer = f },
    /** begin, with the steps that can be done as things are set up: `armed` with weapons, `crash` with crashes on */
    start(o) {
      steps = STEPS.filter((s) => {
        if (s.group === 'Fight') return o.armed
        if (s.id === 'eject') return o.crash
        return true
      })
      shown = ''
      mark()
      enter(0)
      send(0, '')
    },
    stop,
    /** on to the next step without doing this one */
    skip() {
      if (at < 0 || phase === 'end') return
      mark()
      next()
      send(over() ? 1 : 0, '')
    },
    /** once a frame, with the time that has really passed */
    tick(dt) {
      if (at < 0) return
      const d = scene.did
      if (phase === 'end') {
        wait -= dt
        if (wait <= 0) stop()
        else send(1, '')
        return
      }
      if (phase === 'done') {
        wait -= dt
        if (wait <= 0) next()
        send(over() || phase === 'done' ? 1 : 0, '')
        return
      }
      const id = steps[at].id
      let progress = 0
      let hint = ''
      const turn = Math.atan2(Math.sin(d.yaw - lastYaw), Math.cos(d.yaw - lastYaw))
      const dz = d.z - lastZ
      lastYaw = d.yaw
      lastZ = d.z
      if (d.struck > base.struck) { base.struck = d.struck; hitT = 0 }
      hitT += dt
      const flat = scene.view === 'top' && flyer === 'touch' ? '俯视时拖动只能转向，请先切换视角。' : ''
      if (d.out && id !== 'eject') hint = '救援飞机正在接近。'
      else {
        switch (id) {
          case 'turn':
            if (d.hands && Math.abs(turn) < 0.5) turned += Math.abs(turn)
            progress = turned / 1.3
            break
          case 'climb':
            if (d.hands && dz > 0 && dz < 30) rose += dz
            progress = rose / 45
            hint = flat
            break
          case 'dive':
            if (d.hands && dz < 0 && dz > -30) fell -= dz
            progress = fell / 45
            hint = flat || (d.height < 50 ? '高度过低，先爬升再俯冲。' : '')
            break
          case 'thrust':
            if (d.boost > 0.6) held += dt
            progress = held / 1.5
            break
          case 'view':
            progress = scene.view !== view0 ? 1 : 0
            break
          case 'roll':
            progress = d.rolls > base.rolls ? 1 : 0
            break
          case 'backflip':
            progress = d.back > base.back ? 1 : 0
            hint = flat
            break
          case 'frontflip':
            progress = d.fwd > base.fwd ? 1 : 0
            hint = flat || (d.height < 170 ? '继续爬升，为翻转留出高度。' : '')
            break
          case 'cannon':
            progress = (d.rounds - base.rounds) / 24
            hint = d.gunDry ? '机炮正在装填。' : ''
            break
          case 'lock':
            progress = d.lock
            hint = d.foe ? '' : '下一架靶机正在接近。'
            break
          case 'missile':
            progress = d.missileKills > base.missileKills ? 1 : 0
            hint = !d.foe ? '下一架靶机正在接近。' : d.missilesDry ? '导弹正在装填。' : d.lock < 1 && d.launched === base.launched ? '保持靶机在前方，等待目标框变红。' : ''
            break
          case 'dodge':
            progress = d.evades > base.evades ? 1 : 0
            hint = d.threat < 90 ? '导弹来袭，两环重合时横滚。' : hitT < 3.5 ? '本次未能闪避，准备下一次。' : '敌机正在接近机尾。'
            break
          case 'counter':
            progress = d.counters > base.counters ? 1 : 0
            hint = d.counterOpen ? '立即发射导弹！' : d.threat < 90 ? '导弹来袭，准备闪避。' : '等待下一枚导弹。'
            break
          case 'eject':
            if (d.out) bailed = true
            progress = bailed ? (d.out ? 0.5 : 1) : 0
            hint = bailed ? '弹射成功，等待救援。' : d.boost > 0.3 ? '请松开加力，避免触发前空翻。' : ''
            break
        }
      }
      if (progress >= 1) {
        phase = 'done'
        wait = id === 'dodge' ? 0.3 : 1
        hint = ''
        mark() // (what is done from here on counts towards the next step: a counter fired at once, say)
        tell.chime(2)
      }
      send(progress, hint)
    },
  }
}
