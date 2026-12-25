import { RewardDisplay } from './reward-display.jsx'

export function CombatDisplay({ note, step, rewards, weapons, intel, kills, hull, buttons, ammo }) {
  return (
    <>
      {note && (
        <div
          key={note.n}
          className="pointer-events-none absolute inset-x-0 text-center font-mono uppercase leading-none text-white"
          style={{
            top: step ? 'max(30%, 11.5rem)' : '20%',
            textShadow: '0 1px 0 rgba(0,0,0,.6), 0 0 12px rgba(255,255,255,.5)',
            animation: 'fj-note 1.7s ease-out forwards',
          }}
          aria-live="polite"
        >
          <p className="text-[14px] tracking-[0.32em]">{note.text}</p>
          {note.sub && <p className="mt-2 text-[10px] tracking-[0.2em] text-white/80">{note.sub}</p>}
          <style>
            {
              '@keyframes fj-note{0%{opacity:0;transform:scale(1.5)}8%{opacity:1;transform:scale(1)}80%{opacity:1}100%{opacity:0}}@media (prefers-reduced-motion: reduce){@keyframes fj-note{0%,80%{opacity:1}100%{opacity:0}}}'
            }
          </style>
        </div>
      )}
      {rewards && weapons && !intel && <RewardDisplay hud={rewards} />}
      {(kills > 0 || hull[0] < hull[1]) && weapons && (
        <p
          className="pointer-events-none absolute flex items-center gap-2.5 rounded-[3px] bg-[#0b1a33]/55 px-2.5 py-1.5 font-mono text-[11px] uppercase leading-none tracking-[0.14em] text-white/90"
          style={{
            left: 'max(16px, env(safe-area-inset-left))',
            top: 'max(16px, env(safe-area-inset-top))',
            textShadow: '0 1px 0 rgba(0,0,0,.45)',
          }}
          aria-live="polite"
        >
          <span>
            {'Kills '}
            {String(kills).padStart(2, '0')}
          </span>
          {hull[0] < hull[1] && (
            <span className="flex items-center gap-[3px]" aria-label={`Hull ${hull[0]} of ${hull[1]}`}>
              <span aria-hidden="true">Hull</span>
              {Array.from(
                {
                  length: hull[1],
                },
                (_, i) => (
                  <span
                    key={i}
                    aria-hidden="true"
                    className="block h-[9px] w-[4px]"
                    style={{
                      backgroundColor: i < hull[0] ? (hull[0] <= 2 ? '#ff4a3d' : '#ffffff') : 'rgba(255,255,255,.22)',
                    }}
                  />
                ),
              )}
            </span>
          )}
        </p>
      )}
      {weapons && !buttons && (
        <p
          className="pointer-events-none absolute flex items-center gap-3.5 rounded-[3px] bg-[#0b1a33]/55 px-2.5 py-1.5 font-mono text-[11px] uppercase leading-none tracking-[0.14em] text-white/90"
          style={{
            left: 'max(16px, env(safe-area-inset-left))',
            bottom: 'max(16px, env(safe-area-inset-bottom))',
            textShadow: '0 1px 0 rgba(0,0,0,.45)',
          }}
        >
          <span
            className="flex items-center gap-2"
            aria-label={
              ammo.gunLoad > 0 ? 'Cannon reloading' : `Cannon: ${ammo.roundsMax > 0 ? ammo.rounds : 'unlimited'} rounds`
            }
          >
            <span aria-hidden="true">Ammo</span>
            {ammo.gunLoad > 0 ? (
              <span aria-hidden="true" className="block h-[9px] w-[2.6rem] bg-white/20">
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
                className="inline-block w-[2.6rem]"
                style={{
                  color: ammo.roundsMax > 0 && ammo.rounds <= ammo.roundsMax * 0.15 ? '#ff6a5e' : undefined,
                }}
              >
                {ammo.roundsMax > 0 ? String(ammo.rounds).padStart(3, '0') : '∞'}
              </span>
            )}
          </span>
          <span
            className="flex items-center gap-2"
            aria-label={
              ammo.missileLoad > 0
                ? 'Missiles reloading'
                : `Missiles: ${ammo.missilesMax > 0 ? ammo.missiles : 'unlimited'}`
            }
          >
            <span aria-hidden="true">Msl</span>
            {ammo.missilesMax <= 0 ? (
              <span aria-hidden="true">{'∞'}</span>
            ) : ammo.missilesMax > 12 ? (
              <span aria-hidden="true" className="relative inline-block w-[2rem]">
                {ammo.missileLoad > 0 ? (
                  <span className="block h-[9px] bg-white/20">
                    <span
                      className="block h-full bg-[#ffd27a]"
                      style={{
                        width: `${ammo.missileLoad * 100}%`,
                      }}
                    />
                  </span>
                ) : (
                  String(ammo.missiles).padStart(2, '0')
                )}
              </span>
            ) : (
              <span aria-hidden="true" className="flex items-center gap-[3px]">
                {Array.from(
                  {
                    length: ammo.missilesMax,
                  },
                  (_, i) => {
                    const loading = ammo.missileLoad > 0
                    const full = loading ? i < Math.floor(ammo.missileLoad * ammo.missilesMax) : i < ammo.missiles
                    return (
                      <span
                        key={i}
                        className="block h-[9px] w-[4px]"
                        style={{
                          backgroundColor: full ? (loading ? '#ffd27a' : '#ffffff') : 'rgba(255,255,255,.22)',
                        }}
                      />
                    )
                  },
                )}
              </span>
            )}
          </span>
        </p>
      )}
    </>
  )
}
