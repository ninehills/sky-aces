import { lessonWords } from '../lib/eject/tutorial.js'
import { PixelIcon } from './pixel-icon.jsx'

const stop = event => event.stopPropagation()
const capture = { onPointerDown: stop, onPointerMove: stop, onPointerUp: stop }
const topics = { Fly: '飞行', Tricks: '特技', Fight: '空战', 'Bail out': '弹射' }

function lessonsFor(input, params, ammo) {
  const ps = input === 'ps'
  const pad = ps || input === 'pad'
  const touch = input === 'touch'
  const first = (pointer, finger, sony, other) => pad ? (ps ? sony : other) : touch ? finger : pointer
  const pull = params.invertY
  const fly = [
    ['左右转向', first('移动鼠标，或按 A / D', '左右拖动', '左摇杆', '左摇杆')],
    ['爬升 / 俯冲', (pull ? '向下 / 向上' : '向上 / 向下') + (pad || touch ? '' : pull ? '，或按 S / W' : '，或按 W / S')],
    ['加力', '按住' + first('左键或 Shift', '加力', ' R2', ' RT')],
    ['切换视角', first('空格键', '视角', '△', 'Y')],
  ]
  const tricks = [
    ['横滚', first('单击左键', '轻触画面', '×', 'A')],
    ['后空翻', '加力并持续最大角度爬升'],
    ['前空翻', '升到高处后加力，持续最大角度俯冲'],
    ['自动筋斗', first('F 后翻，G 前翻', '筋斗', 'L1 后翻，R1 前翻', 'LB 后翻，RB 前翻')],
  ]
  if (params.crash) tricks.push(['弹射', '松开加力，持续俯冲至触地'])
  const sections = [['飞行', fly], ['特技', tricks]]
  if (!params.weapons) return sections
  const fight = [
    [ammo.hasRails ? '机炮' : '机头炮塔', '按住' + first('鼠标右键', '机炮', ' □', ' X')],
  ]
  if (params.gunFocus) fight.push(['开火精瞄', '按住开火可放大视野，转向和俯仰灵敏度降至 40%'])
  if (params.gunSight) fight.push(['提前量', '将十字准星对准青色圆环，绿色表示已对准'])
  if (params.aimAssist > 0) fight.push(['辅助瞄准', `仅修正玩家手动机炮，最大偏角 ${params.aimAssist}°`])
  if (ammo.hasRails) {
    fight.push(['锁定目标', '保持敌机在正前方，等待目标框变红'])
    fight.push(['发射导弹', first('M', '导弹', '○', 'B')])
  } else {
    fight.push(['自动炮塔', '机尾、机腹及两翼自动射击，轰炸机不挂载导弹'])
  }
  if (params.foeFire && params.enemies + params.interceptors > 0) {
    fight.push(['闪避导弹', '两道圆环重合时横滚'])
    if (ammo.hasRails) fight.push(['反击', '闪避成功后立即发射导弹，可免费三连射'])
  }
  if (ammo.roundsMax || ammo.missilesMax) {
    fight.push(['重新装填', `弹药耗尽后自动装填，耗时 ${params.reload} 秒`])
  }
  if (params.killRewards) fight.push(['友军增援', '蓝色标记为友机。己方机炮和导弹不会误伤友军。重复增援时同型友机满血重置'])
  sections.push(['空战', fight])
  return sections
}

export function FlightHelp({ intel, openIntel, step, runTutorial, lessonFor, setLessonFor, wake, params, ammo }) {
  const pad = lessonFor === 'pad' ? 'pad' : 'ps'
  return (
    <>
      <div className="help-actions" {...capture}>
        <button
          className="pixel-box"
          aria-expanded={intel}
          aria-controls="fj-intel"
          onClick={() => { wake(); openIntel(!intel) }}
        >
          <PixelIcon name={intel ? 'close' : 'help'} scale={1} />{intel ? '关闭' : '操作'}
        </button>
        <button className="pixel-box" aria-pressed={!!step} onClick={() => { wake(); runTutorial(!step) }}>
          <PixelIcon name={step ? 'close' : 'play'} scale={1} />{step ? '结束训练' : '教程'}
        </button>
      </div>
      {intel && (
        <div id="fj-intel" role="dialog" aria-label="操作说明" className="pixel-box" {...capture}>
          <div className="input-tabs" role="tablist" aria-label="操作方式">
            {[['pointer', '键鼠'], [pad, '手柄'], ['touch', '触屏']].map(([id, label]) => (
              <button key={id} role="tab" aria-selected={id === lessonFor} onClick={() => setLessonFor(id)}>
                {label}
              </button>
            ))}
            <span>已暂停</span>
          </div>
          {lessonsFor(lessonFor, params, ammo).map(([title, rows]) => (
            <section key={title}>
              <h3>{title}</h3>
              <dl>
                {rows.map(([what, how]) => (
                  <div key={what}>
                    <dt>{what}</dt>
                    <dd>{how}</dd>
                  </div>
                ))}
              </dl>
            </section>
          ))}
          <p>{lessonFor === 'pointer' ? 'I 键开关操作说明，T 键开始或结束训练。'
            : lessonFor === 'touch' ? '点击画面返回游戏，点击教程开始训练。'
            : `Options 开关操作说明，${pad === 'ps' ? 'Create' : 'View'} 开始或结束训练。`}</p>
        </div>
      )}
    </>
  )
}

export function TutorialCard({ step, flyer, invertY, skipStep }) {
  const ended = step.phase === 'end'
  const passed = ended || step.phase === 'done'
  const words = ended
    ? { title: '训练完成', how: '已返回空战。可随时打开操作说明查看按键。' }
    : lessonWords(step.id, flyer, invertY, step.view)
  return (
    <div className="lesson pixel-box" data-passed={passed} role="status" aria-live="polite">
      <div className="lesson-heading">
        飞行训练{!ended && ' / ' + topics[step.group]}
        {!ended && (
          <>
            <span>{String(step.index + 1).padStart(2, '0')} / {step.count}</span>
            <button aria-label="跳过当前步骤" onClick={skipStep} {...capture}>
              跳过{flyer === 'pointer' ? ' ENTER' : flyer === 'touch' ? '' : ' R3'}
            </button>
          </>
        )}
      </div>
      <h2>{passed && <PixelIcon name="check" />}{words.title}</h2>
      <p>{words.how}</p>
      {step.hint && <p className="lesson-hint">{step.hint}</p>}
      <div className="lesson-progress" aria-hidden="true">
        {Array.from({ length: step.count }, (_, i) => {
          const fill = i < step.index || ended ? 1 : i === step.index ? step.progress : 0
          return <span key={i}><i style={{ width: (fill * 100) + '%' }} /></span>
        })}
      </div>
    </div>
  )
}
