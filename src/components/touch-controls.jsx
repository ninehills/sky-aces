const mine = (event) => event.stopPropagation()
const buttonLook =
  'absolute flex h-14 w-[4.5rem] cursor-pointer select-none flex-col items-center justify-center gap-1.5 rounded-[4px] border font-mono text-[11px] uppercase leading-none tracking-[0.14em] text-white/90 outline-none transition-colors duration-100 focus-visible:border-white'

export function TouchControls({
  nextView, loop, boosting, boostOn, boostOff, shooting, gunOn, gunOff, missileTap, ammo, weapons, accentColor,
}) {
  return (
    <>
      <button
        type="button"
        aria-label="Change view"
        className={`${buttonLook} border-white/30 bg-[#0b1a33]/60 active:bg-[#0b1a33]/90`}
        style={{
          left: 'max(14px, env(safe-area-inset-left))',
          bottom: 'max(14px, env(safe-area-inset-bottom))',
          touchAction: 'none',
        }}
        onClick={nextView}
        onPointerDown={mine}
        onPointerMove={mine}
        onPointerUp={mine}
      >
        View
      </button>
      <button
        type="button"
        aria-label="Loop"
        className={`${buttonLook} border-white/30 bg-[#0b1a33]/60 active:bg-[#0b1a33]/90`}
        style={{
          left: 'max(14px, env(safe-area-inset-left))',
          bottom: 'calc(max(14px, env(safe-area-inset-bottom)) + 4.25rem)',
          touchAction: 'none',
        }}
        onClick={loop}
        onPointerDown={mine}
        onPointerMove={mine}
        onPointerUp={mine}
      >
        Loop
      </button>
      <button
        type="button"
        aria-label="Thrusters: hold to fire"
        aria-pressed={boosting}
        className={`${buttonLook} ${boosting ? 'border-white/70' : 'border-white/30 bg-[#0b1a33]/60'}`}
        style={{
          right: 'max(14px, env(safe-area-inset-right))',
          bottom: 'max(14px, env(safe-area-inset-bottom))',
          touchAction: 'none',
          backgroundColor: boosting ? accentColor : undefined,
        }}
        onPointerDown={boostOn}
        onPointerMove={mine}
        onPointerUp={boostOff}
        onPointerCancel={boostOff}
        onLostPointerCapture={boostOff}
        onContextMenu={(e) => e.preventDefault()}
      >
        Boost
      </button>
      {weapons && (
        <>
          <button
            type="button"
            aria-label={
              ammo.gunLoad > 0
                ? 'Cannon: reloading'
                : `Cannon: hold to fire${ammo.roundsMax > 0 ? `, ${ammo.rounds} rounds left` : ''}`
            }
            aria-pressed={shooting}
            className={`${buttonLook} ${shooting ? 'border-white/70' : 'border-white/30 bg-[#0b1a33]/60'}`}
            style={{
              right: 'calc(max(14px, env(safe-area-inset-right)) + 5.25rem)',
              bottom: 'max(14px, env(safe-area-inset-bottom))',
              touchAction: 'none',
              backgroundColor: shooting ? accentColor : undefined,
            }}
            onPointerDown={gunOn}
            onPointerMove={mine}
            onPointerUp={gunOff}
            onPointerCancel={gunOff}
            onLostPointerCapture={gunOff}
            onContextMenu={(e) => e.preventDefault()}
          >
            <span>Gun</span>
            {ammo.gunLoad > 0 ? (
              <span aria-hidden="true" className="block h-[7px] w-9 bg-white/20">
                <span
                  className="block h-full bg-[#ffd27a]"
                  style={{
                    width: `${ammo.gunLoad * 100}%`,
                  }}
                />
              </span>
            ) : (
              <span
                aria-hidden="true"
                className="text-[10px] tracking-[0.1em]"
                style={{
                  color:
                    ammo.roundsMax > 0 && ammo.rounds <= ammo.roundsMax * 0.15
                      ? '#ff6a5e'
                      : 'rgba(255,255,255,.75)',
                }}
              >
                {ammo.roundsMax > 0 ? String(ammo.rounds).padStart(3, '0') : '∞'}
              </span>
            )}
          </button>
          <button
            type="button"
            aria-label={
              ammo.missileLoad > 0
                ? 'Missiles: reloading'
                : `Fire a missile${ammo.missilesMax > 0 ? `, ${ammo.missiles} left` : ''}`
            }
            className={`${buttonLook} border-white/30 bg-[#0b1a33]/60 active:bg-[#0b1a33]/90`}
            style={{
              right: 'max(14px, env(safe-area-inset-right))',
              bottom: 'calc(max(14px, env(safe-area-inset-bottom)) + 4.25rem)',
              touchAction: 'none',
            }}
            onPointerDown={missileTap}
            onPointerMove={mine}
            onPointerUp={mine}
            onContextMenu={(e) => e.preventDefault()}
          >
            <span>Missile</span>
            {ammo.missileLoad > 0 ? (
              <span aria-hidden="true" className="block h-[7px] w-9 bg-white/20">
                <span
                  className="block h-full bg-[#ffd27a]"
                  style={{
                    width: `${ammo.missileLoad * 100}%`,
                  }}
                />
              </span>
            ) : ammo.missilesMax <= 0 ? (
              <span aria-hidden="true" className="text-[10px] text-white/75">
                {'∞'}
              </span>
            ) : ammo.missilesMax > 8 ? (
              <span aria-hidden="true" className="text-[10px] tracking-[0.1em] text-white/75">
                {String(ammo.missiles).padStart(2, '0')}
              </span>
            ) : (
              <span aria-hidden="true" className="flex gap-[2px]">
                {Array.from(
                  {
                    length: ammo.missilesMax,
                  },
                  (_, i) => (
                    <span
                      key={i}
                      className="block h-[7px] w-[3px]"
                      style={{
                        backgroundColor: i < ammo.missiles ? '#ffffff' : 'rgba(255,255,255,.22)',
                      }}
                    />
                  ),
                )}
              </span>
            )}
          </button>
        </>
      )}
    </>
  )
}
