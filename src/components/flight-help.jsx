import { useEffect, useRef, useState } from 'react'
import { buttonName, PadKey, useControllerLayer, useInput } from './input.jsx'
import { ROLL_BUFFER } from '../lib/eject/kinematics.js'
import { REFILL_SECONDS } from '../lib/eject/afterburner.js'
import { MISSILE_RANGE } from '../lib/gunnery.js'
import { lessonWords } from '../lib/eject/tutorial.js'
import { PixelIcon } from './pixel-icon.jsx'

const stop = event => event.stopPropagation()
const capture = { onPointerDown: stop, onPointerMove: stop, onPointerUp: stop }
const topics = { Fly: '飞行', Tricks: '特技', Fight: '空战', 'Bail out': '弹射' }

function lessonsFor(input, params, model) {
  const ps = input === 'ps'
  const pad = ps || input === 'pad'
  const touch = input === 'touch'
  const first = (pointer, finger, sony, other) => pad ? (ps ? sony : other) : touch ? finger : pointer
  const pull = params.invertY
  const fly = [
    ['左右转向', first('移动鼠标，或按 A / D', '左右拖动', '左摇杆', '左摇杆')],
    ['爬升 / 俯冲', (pull ? '向下 / 向上' : '向上 / 向下') + (pad || touch ? '' : pull ? '，或按 S / W' : '，或按 W / S')],
    ['加力', '按住' + first('左键或 Shift', '加力', ' R2', ' RT') +
      (model.boostSeconds ? `，可持续 ${+model.boostSeconds.toFixed(2)} 秒，松开 ${REFILL_SECONDS} 秒回满` : '，不限时')],
    ['切换视角', first('空格键', '视角', '△', 'Y')],
  ]
  const tricks = [
    ['横滚', first('单击左键或按 R', '轻触画面', '×', 'A') + `。结束前 ${ROLL_BUFFER} 秒内再按一次可连续横滚`],
    ['后空翻', '加力并持续最大角度爬升'],
    ['前空翻', '升到高处后加力，持续最大角度俯冲'],
    ['自动筋斗', first('F 后翻，G 前翻', '筋斗', 'L1 后翻，R1 前翻', 'LB 后翻，RB 前翻')],
  ]
  if (params.crash) tricks.push(['弹射', '松开加力，持续俯冲至触地'])
  fly.push(['暂停 / 继续', first('Esc 或 P', '右上角暂停键', 'Options', 'Menu')])
  if (!pad && !touch) fly.push(['声音 / 全屏', 'U 切换静音，V 切换全屏'])
  const sections = [['飞行', fly], ['特技', tricks]]
  if (!params.weapons) return sections
  const fight = [
    [model.hasRails ? '机炮' : '前炮联射', '按住' + first('鼠标右键或 J', '机炮', ' □', ' X')],
  ]
  if (params.tacticalRadar) fight.push(['战术雷达', '机头朝上，全图搜索。空心红点为远处或云后敌机，进入视野后变实心。蓝色为友机，黄色尾迹为来袭导弹'])
  if (params.gunFocus) fight.push(['开火精瞄', '按住开火可放大视野，转向和俯仰灵敏度降至 40%'])
  if (params.gunSight) fight.push(['提前量', '将十字准星对准青色圆环，绿色表示已对准'])
  if (params.aimAssist > 0) fight.push(['辅助瞄准', `仅修正玩家手动机炮，最大偏角 ${params.aimAssist}°`])
  if (model.hasRails) {
    fight.push(['锁定目标', `距离不超过 ${MISSILE_RANGE} 时，将敌机保持在正前方 ${+model.lockTime.toFixed(3)} 秒，等目标框变红`])
    fight.push(['发射导弹', first('M', '导弹', '○', 'B')])
  } else {
    fight.push(['自动炮塔', '机头和两翼三门前炮同步向前射击。机尾和机腹独立防御，无导弹'])
  }
  if (params.foeFire && params.enemies + params.interceptors > 0) {
    fight.push(['闪避导弹', '两道圆环重合时横滚'])
    if (model.hasRails) fight.push(['反击', '闪避成功后立即发射导弹，可免费三连射'])
  }
  if (model.ammo || model.missiles) {
    fight.push(['重新装填', `弹药耗尽后自动装填，耗时 ${+model.reload.toFixed(2)} 秒`])
  }
  if (params.autoRepair) fight.push(['自动回血', `未受击时每 ${model.repairInterval} 秒恢复 1 格。绿色进度显示在下一格生命内，无敌期间受击不影响计时`])
  if (params.killRewards) fight.push(['友军增援', '蓝色标记为友机。己方机炮和导弹不会误伤友军。重复增援时同型友机满血重置'])
  sections.push(['空战', fight])
  sections.push(['军衔与晋升', [
    ['战斗经验', '每 6 秒内，首次机炮命中或亲自击落加 5 点，手动躲过导弹加 2 点。参战后友机或奖励击落加 1 点。三项各计一次。'],
    ['击落经验', '每亲自击落一架再加 3 点，驾驶轰炸机时加 5 点。训练和弹射期间不计经验。'],
    ['晋升', '晋升时从三项被动中选一项，补满生命和弹药，获得 10 秒无敌。每升一级增加一架敌机，最多 13 架。'],
    ['换机', '军衔、经验与被动保留至返回主菜单。轰炸机将导弹挂载与锁定强化换成炮塔连射与跟踪。'],
    ['敌方长机', '雷达上的金色标记表示长机。敌方击落你得 6 点，击落友机得 4 点。只有长机升级，继任长机保留进度。'],
  ]])
  return sections
}

export function FlightHelp({ close, params, model }) {
  const { input, device } = useInput()
  const ref = useRef(null)
  const [lessonFor, setLessonFor] = useState(device)
  const pad = input.lastPad
  useEffect(() => setLessonFor(device), [device])
  useControllerLayer(frame => {
    if (frame.pressed(1) || frame.pressed(9) || frame.pressed(10)) return close()
    if (frame.direction === 'up' || frame.direction === 'down') ref.current.scrollTop += frame.direction === 'up' ? -74 : 74
  })
  return (
    <div className="modal-shade" {...capture}>
      <div id="fj-intel" ref={ref} role="dialog" aria-label="操作说明" className="pixel-box">
          <div className="input-tabs" role="tablist" aria-label="操作方式">
            {[['pointer', '键鼠'], [pad, '手柄'], ['touch', '触屏']].map(([id, label]) => (
              <button key={id} role="tab" aria-selected={id === lessonFor} onClick={() => setLessonFor(id)}>
                {label}
              </button>
            ))}
            <button className="close-help" onClick={close} aria-label="关闭操作说明"><PadKey index={1} /><PixelIcon name="close" /></button>
          </div>
          {lessonsFor(lessonFor, params, model).map(([title, rows]) => (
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
          {lessonFor === 'pointer' && <p>I 键查看操作说明，T 键开始或结束训练。</p>}
          {lessonFor === 'touch' && <p>左侧拖动控制方向，右侧按住机炮或加力。</p>}
          {(lessonFor === 'pad' || lessonFor === 'ps') && <p>按 {buttonName(pad, 8)} 开始或结束训练，按 {buttonName(pad, 11)} 跳过当前步骤。上下移动左摇杆可滚动说明。</p>}
      </div>
    </div>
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
              跳过{flyer === 'pointer' ? ' ENTER' : flyer === 'touch' ? '' : ' ' + buttonName(flyer, 11)}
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
