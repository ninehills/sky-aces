import { useEffect, useRef, useState } from 'react'
import { buttonName, PadKey, useControllerLayer, useInput } from './input.jsx'
import { MAX_STAMINA, standardRoll, ROLL_REST, ROLL_REFILL } from '../lib/eject/roll.js'
import { ROLL_BUFFER } from '../lib/eject/kinematics.js'
import { REFILL_SECONDS } from '../lib/eject/afterburner.js'
import { NODE_POINTS, CARRIER_POINTS, NODE_ORDER, DRONE_LIMIT, DRONE_STOCK } from '../lib/carrier/layout.js'
import { BOMB_RELOAD, FAST_COUNTER_SPEED, BEAM_WIDTH, BEAM_DURATION, TRACK_TIME, INTERRUPT } from '../lib/zhulong/rules.js'
import { PROTECTION } from '../lib/career.js'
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
  const pitch = params.invertY ? '向下 / 向上' : '向上 / 向下'
  const keys = params.invertY ? 'S / W' : 'W / S'
  const mouse = params.followPointer && params.view !== 'top'
  const fly = [
    ['左右转向', first(params.followPointer ? '左右移动鼠标，或按 A / D' : 'A / D', '左右拖动', '左摇杆', '左摇杆')],
    ['爬升 / 俯冲', pad || touch ? pitch : mouse ? '鼠标上移 / 下移，或按 ' + keys : keys],
    ['加力', '按住' + first(' Shift', '加力', ' R2', ' RT') +
      (model.boostSeconds ? `，可持续 ${+model.boostSeconds.toFixed(2)} 秒，松开 ${REFILL_SECONDS} 秒回满` : '，不限时')],
    ['切换视角', first('回车键', '视角', '△', 'Y')],
  ]
  const capacity = Math.floor(model.mods.staminaMax / standardRoll.cost[model.type])
  const tricks = [
    ['翻滚', first('空格键或 R', '轻触画面或点翻滚', '×', 'A') + `。结束前 ${ROLL_BUFFER} 秒内再按一次可连续翻滚`],
    ['翻滚体力', `本机满体力可连续翻滚 ${capacity} 次，每次消耗一格。结束 ${ROLL_REST} 秒后开始恢复，从空到满需要 ${+(ROLL_REFILL * model.mods.staminaMax / MAX_STAMINA).toFixed(1)} 秒。自动翻滚同样消耗体力。`],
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
    [model.hasRails ? '机炮' : '前炮联射', '按住' + first('鼠标左键或 J', '机炮', ' □', ' X')],
  ]
  if (params.tacticalRadar) fight.push(['战术雷达', '机头朝上，全图搜索。空心红点为远处或云后敌机，进入视野后变实心。蓝色为友机，黄色尾迹为来袭导弹'])
  if (params.gunFocus) fight.push(['开火精瞄', '按住开火可放大视野，转向和俯仰灵敏度降至 40%'])
  if (params.gunSight) fight.push(['提前量', '将十字准星对准青色圆环，绿色表示已对准'])
  if (params.aimAssist > 0) fight.push(['辅助瞄准', `仅修正玩家手动机炮，最大偏角 ${params.aimAssist}°`])
  if (model.hasRails) {
    fight.push(['锁定目标', `距离不超过 ${MISSILE_RANGE} 时，将敌机保持在正前方 ${+model.lockTime.toFixed(3)} 秒，等目标框变红`])
    fight.push(['发射导弹', first('鼠标右键或 M', '导弹', '○', 'B')])
  } else {
    fight.push(['自动炮塔', '机头和两翼三门前炮同步向前射击。机尾和机腹独立对空防御。'])
    fight.push(['对地投弹', first('鼠标右键或 M', '点投弹', '○', 'B') + ' 齐投五枚炸弹，随后自动装填。按地面光圈提前瞄准，绿色表示预计命中。'])
  }
  if (params.foeFire && params.enemies + params.interceptors > 0) {
    fight.push(['闪避导弹', '两道圆环重合时横滚'])
    if (model.hasRails) fight.push(['反击', '闪避成功后立即发射导弹，可免费三连射'])
  }
  if (model.ammo || model.missiles) {
    fight.push(['重新装填', `${model.hasRails ? '机炮与导弹' : '机炮'}耗尽后自动装填，耗时 ${+model.reload.toFixed(2)} 秒`])
  }
  if (params.autoRepair) fight.push(['自动回血', `未受击时每 ${model.repairInterval} 秒恢复 1 格。绿色进度显示在下一格生命内，无敌期间受击不影响计时`])
  if (params.killRewards) fight.push(['友军增援', '蓝色标记为友机。己方机炮和导弹不会误伤友军。重复增援时同型友机满血重置'])
  sections.push(['空战', fight])
  sections.push(['军衔与晋升', [
    ['战斗经验', '每 6 秒内，首次机炮命中或亲自击落加 5 点，手动躲过导弹加 2 点。参战后友机或奖励击落加 1 点。三项各计一次。'],
    ['击落经验', '每亲自击落一架再加 3 点，驾驶轰炸机时加 5 点。训练和弹射期间不计经验。'],
    ['晋升', `每次晋升随机给出三项适用强化，选一项后补满生命和弹药，获得 ${PROTECTION} 秒无敌。前九级每级增派一架敌机，升到上将时进入最终战。`],
    ['生命上限', '三级分别提高 30%、60%、90%，按当前机型的基础生命计算，四舍五入到整格。'],
    ['备用战机', '初始 5 条命。第 3、6、9 级的三张卡中各有一张备用战机，每次选中只加 1 条命，最多额外获得 3 条。'],
    ['换机', '本局军衔、经验、被动和积分保留。轰炸机将导弹挂载与锁定强化换成炮塔连射与跟踪。'],
    ['敌方长机', '敌方击落你得 6 点，击落友机得 4 点。长机升至上将后，下一架开始升级。替补继承军衔与被动。'],
  ]])
  sections.push(['最终战 · 空中母舰', [
    ['模式', '起飞设置可指定最终 BOSS。选择随机后，正常模式在晋升上将时抽取，弹射后继续当前战斗。BOSS 战模式在出击时抽取，使用上将预设被动，成绩不计榜。'],
    ['防护罩', `依次攻击 ${NODE_ORDER.map(n => n+1).join(' → ')} 号节点。金色菱形标记当前目标，锁形标记暂时无法破坏的节点。`],
    ['目标选择', first('按 Q','点按目标栏','按 L2','按 LT') + '切换节点优先和自由瞄准。锁定时保持机头朝向目标，注意雷达上的方位。'],
    ['防空火力', '每个节点控制 4 座炮塔和 1 套防空导弹。摧毁节点后，对应区域停火，贴在外壳上的黄色护盾消失。可从失火的防区再次接近。'],
    ['无人机', `母舰搭载 ${DRONE_STOCK} 架无人机，同时最多出动 ${DRONE_LIMIT} 架。每架配备机炮和一枚导弹。无需全部击落。弹射后保留节点、舰体损伤和无人机余量。`],
    ['击沉母舰', `破坏一个节点得 ${NODE_POINTS} 分。五个节点全部摧毁后，攻击舰体，击沉母舰得 ${CARRIER_POINTS} 分并结算。`],
  ]])
  sections.push(['最终战 · 烛龙', [
    ['地面目标', first('按 Q', '点按目标栏', '按 L2', '按 LT') + '切换四只导弹兽、两门肩炮和核心。所有部件均可直接攻击。摧毁核心即可结束战斗。'],
    ['导弹齐射', '翻滚可躲过整波。摧毁导弹兽能减缓齐射，烛龙背部仍有独立弹舱。烛龙看得见你时可引导导弹穿云，飞进厚云可切断追踪。'],
    ['高速反击', `躲过导弹后立即反击，发射速度达到 ${FAST_COUNTER_SPEED} 时，三连反击对地面目标的伤害增加。`],
    ['主炮', `激光直径 ${BEAM_WIDTH} 米。黄虚线追踪 ${TRACK_TIME} 秒，变成红实线后方向固定。光束持续 ${BEAM_DURATION} 秒，每次发射最多命中一次。`],
    ['反击', '主炮锁向和发射时，肩炮和导弹齐射暂停。发射结束后核心暴露，承受全额伤害。装甲闭合时只受到 20% 伤害。'],
    ['肩炮与核心', `耐久降至 65% 时肩炮开始扫射。降至 30% 后，在追踪和锁向期间对核心造成 ${INTERRUPT} 点基础伤害可打断主炮，延长核心暴露时间 3 秒。`],
    ['对地投弹', '轰炸机的地面光圈随飞行速度和高度变化。使光圈覆盖导弹兽的前进方向或烛龙脚下，光圈变绿后投弹。每轮五枚，基础装填时间为 ' + BOMB_RELOAD + ' 秒。'],
  ]])
  sections.push(['积分与排行', [
    ['本局积分', '亲自击落得 100 分，友机或奖励击落得 50 分。亲自击落时，每多一连杀加 10 分，单次最多加 50 分。'],
    ['单机战绩', '每次弹射重计击落与连杀。单条命击落数每满 100 架触发一次超级全特效。'],
    ['排行榜', '击败最终 BOSS、战机耗尽、返回主菜单或重新开始时结算。按本局实战中最低敌军难度分榜，各保留前十名。同分先上榜者在前。'],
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
          {lessonFor === 'pointer' && <p>I 键查看操作说明，T 键开始或结束训练，N 键跳过当前步骤。</p>}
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
              跳过{flyer === 'pointer' ? ' N' : flyer === 'touch' ? '' : ' ' + buttonName(flyer, 11)}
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
