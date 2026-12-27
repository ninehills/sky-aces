import { AmmoReadout, BoostReadout, RollReadout } from './combat-display.jsx'
import { PixelIcon } from './pixel-icon.jsx'

const stop = event => event.stopPropagation()

function TouchButton({ icon, label, press, release, held, tap, children }) {
  return (
    <button
      type="button"
      className="touch-button pixel-box"
      data-button={icon}
      aria-pressed={held}
      onClick={tap}
      onPointerDown={press ?? stop}
      onPointerMove={stop}
      onPointerUp={release ?? stop}
      onPointerCancel={release}
      onLostPointerCapture={release}
      onContextMenu={event => event.preventDefault()}
    >
      <span><PixelIcon name={icon} scale={1} /> {label}</span>
      {children}
    </button>
  )
}

export function TouchControls({
  nextView, loop, roll, boosting, boostOn, boostOff, shooting, gunOn, gunOff, missileTap, ammo, weapons, accentColor,
}) {
  return (
    <div className="touch-panel" style={{ '--accent': accentColor }}>
      <TouchButton icon="view" label="视角" tap={nextView} />
      <TouchButton icon="loop" label="筋斗" tap={loop} />
      <TouchButton icon="agility" label="翻滚" tap={roll}>
        <RollReadout ammo={ammo} />
      </TouchButton>
      <TouchButton icon="boost" label="加力" press={boostOn} release={boostOff} held={boosting}>
        <BoostReadout ammo={ammo} />
      </TouchButton>
      {weapons && (
        <TouchButton icon="gun" label={ammo.focused ? '精瞄' : '机炮'} press={gunOn} release={gunOff} held={shooting}>
          <AmmoReadout ammo={ammo} missile={false} />
        </TouchButton>
      )}
      {weapons && (
        <TouchButton icon={ammo.hasRails ? 'missiles' : 'bomb'} label={ammo.hasRails ? '导弹' : '投弹'} press={missileTap}>
          <AmmoReadout ammo={ammo} missile />
        </TouchButton>
      )}
    </div>
  )
}
