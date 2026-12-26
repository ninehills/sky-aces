import '../src/main.jsx'

const store = new Map([['sky-aces.settings.v1', JSON.stringify({
  enemies: 0, interceptors: 0, bombers: 0, playerType: 'fighter', stunts: false, intro: false,
  sound: false, crash: false, terrain: 'ocean',
})]])
Object.defineProperty(window, 'localStorage', { value: {
  getItem: k => store.get(k) ?? null,
  setItem: (k, v) => store.set(k, v),
} })
const pad = id => ({
  id, mapping: 'standard', connected: true, axes: [0.03, -0.04, 0, 0],
  buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })),
})
const pads = [pad('Xbox Wireless Controller'), pad('DualSense Wireless Controller (054c)')]
Object.defineProperty(navigator, 'getGamepads', { value: () => pads })
const $ = selector => document.querySelector(selector)
const text = selector => $(selector)?.textContent ?? ''
const tick = () => new Promise(resolve => requestAnimationFrame(resolve))
async function frames(count) {
  for (let i = 0; i < count; i++) await tick()
}
async function until(condition, message) {
  const deadline = performance.now() + 8000
  while (!condition() && performance.now() < deadline) await tick()
  check(condition(), message)
}
const checked = []
function check(value, message) {
  if (!value) throw new Error(message)
  checked.push(message)
}
function key(code) {
  for (const type of ['keydown', 'keyup']) document.body.dispatchEvent(new KeyboardEvent(type, { bubbles: true, code }))
}
function mouse(type, button, buttons) {
  $('.flight-screen').dispatchEvent(new PointerEvent(type, {
    bubbles: true, pointerType: 'mouse', pointerId: 1, button, buttons, clientX: innerWidth / 2, clientY: innerHeight / 2,
  }))
}
function hold(id, index, value) {
  const button = pads[id].buttons[index]
  button.value = value
  button.pressed = value > 0.5
}
async function press(id, index) {
  hold(id, index, 1)
  await frames(3)
  hold(id, index, 0)
  await frames(2)
}

async function run() {
  await until(() => $('.launch-buttons .primary:not([disabled])'), '机库已加载')
  await frames(4)
  check(text('.primary kbd') === 'ENTER', '只连接手柄和摇杆微动时维持键鼠提示')
  await press(0, 15)
  check(text('.primary kbd') === 'A' && text('.pick-plane').includes('高速截击机'), '方向键选机和 Xbox 提示')
  await press(0, 14)
  await press(0, 4)
  check($('dialog[open]') && text('fieldset[data-current=true] legend').includes('起飞地形'), '左肩键进入起飞地形')
  await press(0, 15)
  await press(0, 13)
  await press(0, 14)
  await press(0, 13)
  await press(0, 15)
  const start = JSON.parse(store.get('sky-aces.settings.v1'))
  check(start.terrain === 'forest' && start.startHour === 14 && start.initialWeather === 'overcast', '十字键选择森林、起飞时间和初始天气')
  check(start.weather === 'auto' && start.timeOfDay === 'auto' && !$('.terrain-loading'), '地形切换复用地图并保留自然天气与昼夜')
  await press(0, 0)
  check(!$('dialog[open]') && $('.hangar'), '完成起飞选项后停留在机库')
  await press(1, 11)
  check(text('fieldset[data-current=true] legend').includes('起飞时间'), '右摇杆按下进入起飞时间')
  await press(1, 1)
  await press(0, 5)
  check(text('fieldset[data-current=true] legend').includes('初始天气'), '右肩键进入初始天气')
  await press(0, 1)
  key('KeyI')
  await until(() => text('#fj-intel').includes('鼠标'), '键鼠打开操作说明')
  check(['鼠标上移 / 下移', '鼠标左键或 J', '鼠标右键或 M', '空格键或 R', '回车键'].every(s => text('#fj-intel').includes(s)), '键鼠说明与飞行按键一致')
  await press(1, 7)
  check(text('#fj-intel').includes('R2') && text('#fj-intel').includes('○'), '已打开的说明切换至 PlayStation')
  await press(0, 7)
  check(text('#fj-intel').includes('RT') && !text('#fj-intel').includes('R2'), '两只手柄之间自动切换')
  await press(0, 1)
  await press(1, 3)
  check($('aside') && text('.panel-pad').includes('返回'), '按三角键进入设置')
  await press(1, 5)
  await press(1, 5)
  await press(1, 13)
  await press(1, 15)
  check(text('[data-prop=enemyDifficulty] [aria-checked=true]') === '困难', '设置敌军困难')
  await press(1, 13)
  await press(1, 14)
  check(text('[data-prop=allyDifficulty] [aria-checked=true]') === '简单', '独立设置友军简单')
  await press(1, 1)
  hold(1, 0, 1)
  await until(() => $('.flight-screen[data-input=ps] .ordnance'), '手柄启动后保留提示')
  await frames(6)
  hold(1, 0, 0)
  check(!$('.pause-menu') && text('.ordnance').includes('□') && text('.ordnance').includes('○'), '按住启动键不会再次触发菜单')
  check(!$('.flight-screen').getAttribute('aria-label') && !$('canvas[aria-label]').getAttribute('aria-label').includes('WASD'), '无残留键鼠朗读提示')
  await press(1, 3)
  check(JSON.parse(store.get('sky-aces.settings.v1')).view === 'cockpit', '切换视角')
  hold(1, 2, 1)
  await until(() => Number(text('.ordnance .ammo-count')) < 300, '方块键开火')
  pads[1].connected = false
  await until(() => !$('.ordnance kbd'), '断开当前手柄恢复键鼠')
  await frames(3)
  const left = text('.ordnance .ammo-count')
  await frames(8)
  check(left === text('.ordnance .ammo-count'), '断开后停止开火')
  await press(0, 9)
  check($('.pause-menu canvas[aria-label="地图和当前位置"]') && text('.position-map').includes('森林'), '暂停显示当前航向、飞行位置和起飞地形')
  check(text('.pause-options .primary kbd') === 'A', '暂停菜单显示 Xbox 提示')
  await press(0, 2)
  check(text('#fj-intel').includes('RT'), '暂停时手柄打开说明')
  key('KeyU')
  await until(() => text('#fj-intel').includes('鼠标'), '说明页实时恢复键鼠')
  key('Escape')
  await until(() => text('.pause-options .primary kbd') === 'ESC', '键盘返回暂停菜单')
  key('Escape')
  await until(() => !$('.pause-menu'), '恢复飞行')
  const view = () => JSON.parse(store.get('sky-aces.settings.v1')).view
  const bullets = () => Number(text('.ordnance .ammo-count'))
  const rails = () => document.querySelectorAll('.ordnance .rails [data-filled=true]').length
  const stamina = () => Number($('.roll-meter').getAttribute('aria-valuenow'))
  const beforeTap = bullets()
  mouse('pointerdown', 0, 1)
  mouse('pointerup', 0, 0)
  await until(() => bullets() < beforeTap, '短点左键可以开火')
  const beforeBurst = bullets(), loaded = rails()
  mouse('pointerdown', 0, 1)
  await until(() => bullets() <= beforeBurst - 8, '左键按住连续射击')
  mouse('pointermove', 2, 3)
  mouse('pointermove', 2, 1)
  await until(() => rails() === loaded - 1, '左键射击时右键发射一枚导弹')
  const afterMissile = bullets()
  await until(() => bullets() < afterMissile, '右键松开后继续机炮射击')
  mouse('pointerup', 0, 0)
  await frames(4)
  const released = bullets()
  await frames(10)
  check(released === bullets() && stamina() === 120 && $('.boost-track').dataset.on === 'false', '松开左键停火，未触发加力或翻滚')
  key('Space')
  await until(() => stamina() === 90, '空格触发翻滚')
  check(view() === 'cockpit', '空格保持当前视角')
  key('Enter')
  await until(() => view() === 'top', '回车切换视角')
  await press(0, 8)
  check(text('.lesson').includes('左摇杆') && text('.lesson').includes('RS'), '训练步骤和跳过提示切到手柄')
  await press(0, 11)
  check(text('.lesson').includes('02 /'), '右摇杆按下可跳过步骤')
  document.body.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerType: 'mouse' }))
  await until(() => text('.lesson').includes('跳过 N'), '鼠标接管恢复键鼠提示')
  key('Enter')
  await until(() => view() === 'chase' && text('.lesson').includes('02 /'), '训练中回车只切视角')
  key('KeyN')
  await until(() => text('.lesson').includes('03 /'), '训练中 N 键跳过当前步骤')
  await press(0, 8)
  await press(0, 9)
  await press(0, 12)
  await press(0, 15)
  await press(0, 0)
  await until(() => $('.pad-initials'), '主动退出后手柄进入上榜留名')
  await press(0, 12)
  await press(0, 15)
  await press(0, 13)
  await press(0, 0)
  await until(() => text('tr[data-current=true]').includes('BBE'), '手柄选择三位名字并保存成绩')
  check(text('.league-tabs [aria-pressed=true]') === '困难', '按战斗中实际使用的难度计榜')
  await press(0, 4)
  check(text('.standings-empty').includes('中等'), '肩键切换独立排行榜')
  await press(0, 1)
  await until(() => text('.hangar .primary kbd') === 'A', '手柄导航返回机库')
  await press(0, 1)
  await until(() => text('.standings-scroll').includes('BBE'), '从机库打开排行榜并保留成绩')
  await press(0, 0)
  await until(() => $('.hangar'), '关闭排行榜')
  const before = store.get('sky-aces.top10.v1.hard')
  await press(0, 7)
  await until(() => $('.boss-chooser[open] .boss-profile'), 'RT 选择 BOSS 并显示空中母舰')
  await press(0, 1)
  check(!$('.boss-chooser[open]') && text('.launch-buttons .primary').includes('选择 BOSS'), 'B 返回主菜单并保留模式')
  await press(0, 6)
  check(text('.launch-buttons .primary').includes('开始飞行'), 'LT 切回正常模式')
  await press(0, 7)
  await press(0, 0)
  await until(() => $('.carrier-hud') || $('.cinema'), 'A 直接挑战空中母舰')
  if ($('.cinema')) await press(0, 0)
  await until(() => $('.node-strip [data-open=true]') && text('.career-panel').includes('上将'), '自动晋升上将并激活首个节点')
  check(text('.carrier-route').includes('LT') && text('.carrier-route').includes('节点优先'), '节点优先提示手柄操作')
  await press(0, 6)
  await until(() => text('.carrier-route').includes('自由瞄准'), '左扳机切换为自由瞄准')
  await press(0, 9)
  await press(0, 12)
  await press(0, 15)
  await press(0, 0)
  await until(() => text('.score-room').includes('再次挑战'), '试飞结算支持再次挑战')
  check(!$('.pilot-entry') && store.get('sky-aces.top10.v1.hard') === before, '试飞成绩不参与正式榜单')
  await press(0, 1)
  await until(() => $('.hangar'), '试飞结束后返回机库')
  await press(0, 6)
  pads[1].connected = true
  await frames(5)
  check($('.hangar') && text('.primary kbd') === 'A', '重连时忽略断开前仍按住的训练键')
  hold(1, 2, 0)
  await frames(2)
  await press(1, 3)
  check($('aside') && text('.panel-pad').includes('R1'), '重连后可操作菜单')
  for (let i = 0; i < 8 && !text('[data-pad-focus]').includes('操作辅助'); i++) await press(1, 5)
  for (let i = 0; i < 2; i++) await press(1, 13)
  check($('[data-prop=padDeadZone][data-pad-focus]') && text('.stick-preview b').includes('X 0%'), '小幅摇杆漂移处于死区')
  pads[1].axes[0] = 0.58
  await frames(5)
  check(text('.stick-preview b').includes('X 50%'), '死区外按曲线计算转向')
  await press(1, 15)
  check(JSON.parse(store.get('sky-aces.settings.v1')).padDeadZone === 0.17, '手柄更改校准值')
  pads[1].axes[0] = 0
  await press(1, 1)
  key('ArrowLeft')
  await until(() => text('.primary kbd') === 'ENTER', '键盘接管机库')
  key('Comma')
  await until(() => $('#clouds'), '从机库进入环境参数')
  const disable = async () => {
    const input = $('[data-prop=clouds] input[type=range]')
    input.valueAsNumber = 0
    input.dispatchEvent(new Event('input', { bubbles: true }))
    await until(() => JSON.parse(store.get('sky-aces.settings.v1')).clouds === 0, '关闭云层并保存')
  }
  await disable()
  $('[data-prop=weather] button:last-child').click()
  await until(() => text('[data-prop=weather] [aria-checked=true]') === '雷暴' && $('#clouds').valueAsNumber > 0, '固定雷暴后恢复云量')
  $('[data-prop=weather] button:first-of-type').click()
  await until(() => $('[data-prop=initialWeather]'), '恢复自动天气')
  await disable()
  $('[data-prop=initialWeather] button:last-child').click()
  await until(() => text('[data-prop=initialWeather] [aria-checked=true]') === '雷暴' && $('#clouds').valueAsNumber > 0, '选择初始雷暴后恢复云量')
}
const report = document.createElement('output')
report.style.cssText = 'position:fixed;inset:10px auto auto 10px;padding:12px;background:#071123;color:#edfbff;z-index:9999'
document.body.append(report)
run().then(() => {
  report.textContent = '操作验证通过，共 ' + checked.length + ' 项'
  document.body.dataset.checks = String(checked.length)
  document.body.dataset.status = 'pass'
}, error => {
  document.body.dataset.error = error.message + '，前一步为' + checked.at(-1)
  document.body.dataset.status = 'fail'
  report.textContent = '操作验证失败，' + document.body.dataset.error
})
