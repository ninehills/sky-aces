import { lessonWords } from '../lib/eject/tutorial.js'

const lessonsFor = (input, o) => {
  const pad = input === 'ps' || input === 'pad'
  const ps = input !== 'pad'
  const touch = input === 'touch'
  const fly = pad
    ? [
        ['Turn', 'Left stick'],
        ['Climb / dive', o.stick ? 'Stick back climbs, forward dives' : 'Stick forward climbs, back dives'],
        ['Thrusters', `Hold ${ps ? 'R2' : 'RT'}`],
        ['Change view', ps ? '△' : 'Y'],
      ]
    : touch
      ? [
          ['Turn', 'Drag left or right'],
          ['Climb / dive', o.stick ? 'Drag down to climb, up to dive' : 'Drag up to climb, down to dive'],
          ['Thrusters', 'Hold Boost'],
          ['Change view', 'View'],
        ]
      : [
          ['Turn', 'Pointer, or A D / ← →'],
          [
            'Climb / dive',
            o.stick
              ? 'Pointer below the jet climbs, above dives (S / W)'
              : 'Pointer above the jet climbs, below dives (W / S)',
          ],
          ['Thrusters', 'Hold left mouse, or Shift'],
          ['Change view', 'Space'],
        ]
  const tricks = [
    ['Roll', pad ? (ps ? '✕' : 'A') : touch ? 'Tap' : 'Click'],
    ['Back flip', 'Full climb with thrusters, held'],
    ['Front flip', 'Full dive with thrusters, held. Needs height.'],
    [
      'Loop, flown for you',
      pad ? (ps ? 'L1 back · R1 forward' : 'LB back · RB forward') : touch ? 'Loop' : 'F back · G forward',
    ],
  ]
  if (o.crash) tricks.push(['Eject', 'Hold a dive into the ground, thrusters off'])
  const fight = [
    ['Cannon', pad ? (ps ? 'Hold □' : 'Hold X') : touch ? 'Hold Gun' : 'Hold right mouse'],
    ['Lock on', 'Keep an enemy ahead until the box turns red'],
    ['Missile', pad ? (ps ? '○' : 'B') : touch ? 'Missile' : 'M'],
  ]
  if (o.gunFocus) fight.push(['Precision', 'Hold fire to zoom in and make finer turns and climbs.'])
  if (o.gunSight) fight.push(['Lead sight', o.aimAssist > 0
    ? `Aim at the cyan ring. Green indicates a firing solution. Shots adjust by up to ${o.aimAssist}°.`
    : 'Place the cross on the cyan ring. Green means the shot is lined up.'])
  if (o.hunted) {
    fight.push(['Dodge a missile', 'Roll as the two rings meet'])
    fight.push(['Counter', `Missile straight after a dodge fires three${o.missiles > 0 ? ', and costs none' : ''}`])
  }
  if (o.ammo > 0 || o.missiles > 0) {
    const load = [
      o.ammo > 0 ? `${Math.round(o.ammo)} rounds` : '',
      o.missiles > 0 ? `${Math.round(o.missiles)} missiles` : '',
    ]
      .filter(Boolean)
      .join(', ')
    fight.push(['Ammo', `${load}. Run out and it takes ${+o.reload.toFixed(1)} s to reload`])
  }
  const out = [
    {
      title: 'Fly',
      rows: fly,
    },
    {
      title: 'Tricks',
      rows: tricks,
    },
  ]
  if (o.armed)
    out.push({
      title: 'Fight',
      rows: fight,
    })
  return out
}

const mine = (event) => event.stopPropagation()
const cornerLook =
  'cursor-pointer rounded-[3px] bg-[#0b1a33]/55 px-2.5 py-1.5 font-mono text-[11px] uppercase leading-none tracking-[0.14em] text-white/90 outline-none transition-colors duration-100 hover:bg-[#0b1a33]/80 focus-visible:ring-1 focus-visible:ring-white'

export function FlightHelp({ intel, openIntel, step, runTutorial, lessonFor, setLessonFor, wake, params }) {
  return (
    <>
      <div
        className="absolute flex gap-1.5"
        style={{
          right: 'max(16px, env(safe-area-inset-right))',
          top: 'max(16px, env(safe-area-inset-top))',
        }}
        onPointerDown={mine}
        onPointerMove={mine}
        onPointerUp={mine}
      >
        <button
          type="button"
          aria-expanded={intel}
          aria-controls="fj-intel"
          className={cornerLook}
          style={{
            textShadow: '0 1px 0 rgba(0,0,0,.45)',
            touchAction: 'manipulation',
          }}
          onClick={() => {
            wake()
            openIntel(!intel)
          }}
        >
          {intel ? 'Close' : 'Intel'}
        </button>
        <button
          type="button"
          aria-pressed={!!step}
          className={cornerLook}
          style={{
            textShadow: '0 1px 0 rgba(0,0,0,.45)',
            touchAction: 'manipulation',
          }}
          onClick={() => {
            wake()
            runTutorial(!step)
          }}
        >
          {step ? 'End tutorial' : 'Tutorial'}
        </button>
      </div>
      {intel && (
        <div
          id="fj-intel"
          role="dialog"
          aria-label="Intel: the controls"
          className="absolute z-10 w-[min(23rem,calc(100%-2rem))] cursor-default overflow-y-auto rounded-[4px] bg-[#0b1a33]/90 p-3 font-mono text-[11px] leading-snug text-white/90"
          style={{
            right: 'max(16px, env(safe-area-inset-right))',
            top: 'calc(max(16px, env(safe-area-inset-top)) + 2.25rem)',
            maxHeight: 'calc(100% - 4.5rem)',
          }}
          onPointerDown={mine}
          onPointerMove={mine}
          onPointerUp={mine}
          onContextMenu={mine}
        >
          <div className="flex items-center justify-between gap-3">
            <div className="flex gap-1" role="tablist" aria-label="Controls for">
              {[
                ['pointer', 'Mouse + keys'],
                [lessonFor === 'pad' ? 'pad' : 'ps', 'Controller'],
                ['touch', 'Touch'],
              ].map(([k, label]) => {
                const on = k === lessonFor || (k === 'ps' && lessonFor === 'pad')
                return (
                  <button
                    key={label}
                    type="button"
                    role="tab"
                    aria-selected={on}
                    className={`cursor-pointer rounded-[3px] px-2 py-1 uppercase leading-none tracking-[0.12em] outline-none focus-visible:ring-1 focus-visible:ring-white ${on ? 'bg-white text-[#0b1a33]' : 'bg-white/10 text-white/80 hover:bg-white/20'}`}
                    onClick={() => setLessonFor(k)}
                  >
                    {label}
                  </button>
                )
              })}
            </div>
            <span className="uppercase tracking-[0.14em] text-white/50">Paused</span>
          </div>
          {lessonsFor(lessonFor, {
            stick: params.invertY,
            crash: params.crash,
            armed: params.weapons,
            hunted: params.weapons && params.foeFire && params.enemies + params.interceptors > 0,
            gunSight: params.gunSight,
            gunFocus: params.gunFocus,
            aimAssist: params.aimAssist,
            ammo: params.ammo,
            missiles: params.missiles,
            reload: params.reload,
          }).map((l) => (
            <div key={l.title} className="mt-3">
              <p className="uppercase tracking-[0.18em] text-white/50">{l.title}</p>
              <dl className="mt-1.5 grid grid-cols-[7.5rem_1fr] gap-x-3 gap-y-1.5">
                {l.rows.map(([what, how]) => (
                  <div key={what} className="contents">
                    <dt className="uppercase tracking-[0.1em] text-white/70">{what}</dt>
                    <dd className="text-white">{how}</dd>
                  </div>
                ))}
              </dl>
            </div>
          ))}
          <p className="mt-3 text-white/50">
            {lessonFor === 'ps' || lessonFor === 'pad'
              ? `Options opens and shuts this. ${lessonFor === 'ps' ? 'Create' : 'View'} begins the tutorial.`
              : lessonFor === 'touch'
                ? 'Tap outside to shut this. Tutorial flies you through it all.'
                : 'I opens and shuts this. T begins the tutorial.'}
          </p>
        </div>
      )}
    </>
  )
}

export function TutorialCard({ step, flyer, invertY, skipStep }) {
  const ended = step.phase === 'end'
  const ticked = step.phase === 'done'
  const words = ended
    ? {
        title: 'Tutorial complete',
        how: 'That is all of it. Intel has the list if anything slips. Good hunting.',
      }
    : lessonWords(step.id, flyer, invertY, step.view)
  return (
    <div
      role="status"
      aria-live="polite"
      className="pointer-events-none absolute left-1/2 top-[calc(max(16px,env(safe-area-inset-top))_+_2.5rem)] w-[min(25rem,calc(100%-2rem))] -translate-x-1/2 rounded-[4px] bg-[#0b1a33]/80 px-3 pb-3 pt-2.5 font-mono text-[11px] leading-snug text-white/90 @min-[940px]:top-[max(16px,env(safe-area-inset-top))]"
    >
      <div className="flex items-center justify-between gap-3 uppercase leading-none tracking-[0.16em] text-white/55">
        <span>{ended ? 'Tutorial' : `Tutorial · ${step.group}`}</span>
        <span className="flex items-center gap-2.5">
          {!ended && (
            <span>
              {String(step.index + 1).padStart(2, '0')}
              {' / '}
              {String(step.count).padStart(2, '0')}
            </span>
          )}
          {!ended && (
            <button
              type="button"
              className="pointer-events-auto cursor-pointer rounded-[3px] bg-white/10 px-1.5 py-1 uppercase leading-none tracking-[0.14em] text-white/85 outline-none hover:bg-white/20 focus-visible:ring-1 focus-visible:ring-white"
              style={{
                touchAction: 'manipulation',
              }}
              aria-label="Skip this step"
              onClick={skipStep}
              onPointerDown={mine}
              onPointerMove={mine}
              onPointerUp={mine}
            >
              Skip{flyer === 'pointer' ? ' ↵' : flyer === 'touch' ? '' : ' R3'}
            </button>
          )}
        </span>
      </div>
      <p
        className="mt-2.5 text-[14px] uppercase leading-none tracking-[0.2em]"
        style={{
          color: ticked || ended ? '#8dffb0' : '#ffffff',
        }}
      >
        {ticked ? '✓ ' : ''}
        {words.title}
      </p>
      <p className="mt-2 min-h-[2.75em] text-white/90">{words.how}</p>
      <p
        className="mt-1 min-h-[1.4em]"
        style={{
          color: '#ffd27a',
        }}
      >
        {step.hint}
      </p>
      <div className="mt-1.5 flex gap-[3px]" aria-hidden="true">
        {Array.from(
          {
            length: step.count,
          },
          (_, i) => (
            <span key={i} className="relative block h-[4px] flex-1 overflow-hidden bg-white/20">
              <span
                className="absolute inset-y-0 left-0 block"
                style={{
                  width: `${(i < step.index || ended ? 1 : i === step.index ? step.progress : 0) * 100}%`,
                  backgroundColor: i < step.index || ended || ticked ? '#8dffb0' : '#ffffff',
                  transition: 'width 120ms linear',
                }}
              />
            </span>
          ),
        )}
      </div>
    </div>
  )
}
