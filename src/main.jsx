import { useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import FighterJetEject from './components/fighter-jet-eject.jsx'
import { defaults, sections, optionLabels } from './controls.js'
import { aircraft, countAvailable, MAX_ENEMIES } from './lib/aircraft.js'
import { NumberEntry } from './components/number-entry.jsx'
import { AircraftCounter } from './components/aircraft-counter.jsx'
import { RewardCatalog } from './components/reward-display.jsx'
import './style.css'

const paths = {
  restart: 'M3 8V3m0 5h5M3 8a8 8 0 1 1 0 8',
  panel: 'M3 5h9m4 0h5M3 12h3m4 0h11M3 19h11m4 0h3M13 2v6M8 9v6m8 1v6',
  down: 'm6 9 6 6 6-6',
  check: 'm4 12 5 5L20 6',
  search: 'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0m-2 5 6 6',
  remix: 'M12 12 8 8a4 4 0 1 0 0 8l8-8a4 4 0 1 1 0 8l-2-2',
}

function Icon({ name, size = 14 }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={paths[name]} />
    </svg>
  )
}

function VariantMenu({ restart, reset }) {
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const menu = useRef(null)
  useEffect(() => {
    if (!open) return
    const close = (event) => {
      if (event.key === 'Escape' || !menu.current.contains(event.target)) setOpen(false)
    }
    document.addEventListener('pointerdown', close)
    document.addEventListener('keydown', close)
    return () => {
      document.removeEventListener('pointerdown', close)
      document.removeEventListener('keydown', close)
    }
  }, [open])
  return (
    <div className="variant" ref={menu}>
      <button className="icon-btn" aria-label="重新开始" title="重新开始" onClick={restart}>
        <Icon name="restart" />
      </button>
      <button
        className="choose"
        aria-label="选择版本"
        aria-expanded={open}
        onClick={() => {
          setOpen(!open)
          setQuery('')
        }}
      >
        fighterv2
        <Icon name="down" size={12} />
      </button>
      {open && (
        <div className="variants" role="dialog" aria-label="游戏版本">
          <input
            autoFocus
            type="search"
            placeholder="搜索版本"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          {'fighterv2'.includes(query.toLowerCase()) && (
            <button onClick={() => setOpen(false)}>
              fighterv2
              <Icon name="check" />
            </button>
          )}
          <button
            onClick={() => {
              reset()
              setOpen(false)
            }}
          >
            恢复默认设置
          </button>
        </div>
      )}
    </div>
  )
}

function Numeric({ control, value, change }) {
  const { label, prop, min, max, step, default: initial } = control
  const slider = control.control === 'slider'
  const fill = slider ? ((value - min) / (max - min)) * 100 : 0
  return (
    <div className="param num" title={label}>
      {slider && (
        <>
          <span className="fill" style={{ width: fill + '%' }} />
          <input
            type="range"
            aria-label={label}
            min={min}
            max={max}
            step={step}
            value={value}
            onChange={(e) => change(e.target.valueAsNumber)}
            onDoubleClick={() => change(initial)}
          />
        </>
      )}
      <label htmlFor={prop}>{label}</label>
      <NumberEntry id={prop} label={label} min={min} max={max} step={step ?? 1} value={value} change={change} />
    </div>
  )
}

function Parameter({ control, value, change }) {
  const { label, prop, options } = control
  if (control.control === 'switch')
    return (
      <button className="param" title={label} role="checkbox" aria-checked={value} onClick={() => change(!value)}>
        <span>{label}</span>
        <i className="switch" />
      </button>
    )
  if (control.control === 'segmented')
    return (
      <div className="param segments" role="radiogroup" aria-label={label} title={label}>
        <span>{label}</span>
        {options.map((option) => (
          <button key={option} role="radio" aria-checked={option === value} onClick={() => change(option)}>
            {optionLabels[option]}
          </button>
        ))}
      </div>
    )
  if (control.control === 'color')
    return (
      <label className="param color" htmlFor={prop}>
        <span>{label}</span>
        <i style={{ background: value }} />
        <span>
          {value
            .slice(1)
            .match(/../g)
            .map((c) => parseInt(c, 16))
            .join(' ')}{' '}
          · {value.slice(1).toUpperCase()}
        </span>
        <input id={prop} type="color" aria-label={label} value={value} onChange={(e) => change(e.target.value)} />
      </label>
    )
  return <Numeric control={control} value={value} change={change} />
}

function Controls({ settings, update }) {
  const [query, setQuery] = useState('')
  const [collapsed, setCollapsed] = useState({})
  const filter = query.trim().toLowerCase()
  const total = aircraft.reduce((sum, m) => sum + settings[m.prop], 0)
  return (
    <aside aria-label="游戏参数">
      <div className="panel-title">
        参数设置 <span>fighterv2</span>
      </div>
      <div className="filter">
        <Icon name="search" size={13} />
        <input type="search" placeholder="搜索参数" value={query} onChange={(e) => setQuery(e.target.value)} />
      </div>
      <div className="groups" key={filter}>
        {sections.map(({ title, controls }) => {
          const visible = controls.filter(
            ({ label, prop, detail, options, visibleWhen }) =>
              (!visibleWhen || settings[visibleWhen.prop] === visibleWhen.equals) &&
              [title, label, prop, detail || '', ...(options || []).map((option) => optionLabels[option])].some(
                (text) => text.toLowerCase().includes(filter),
              ),
          )
          if (!visible.length) return null
          const expanded = !collapsed[title] || !!filter
          return (
            <section key={title}>
              <button
                className="section-title"
                aria-expanded={expanded}
                onClick={() => setCollapsed({ ...collapsed, [title]: expanded })}
              >
                <Icon name="down" size={12} />
                {title}
                {controls[0].control === 'aircraft' && (
                  <span className="total" aria-live="polite" data-full={total === MAX_ENEMIES}>
                    {total} / {MAX_ENEMIES} 架
                  </span>
                )}
              </button>
              {expanded && (
                <ul data-kind={controls[0].control}>
                  {visible.map((c) => (
                    <li key={c.prop} data-prop={c.prop}>
                      {c.control === 'aircraft' ? (
                        <AircraftCounter
                          control={c}
                          value={settings[c.prop]}
                          max={countAvailable(settings, c.prop)}
                          change={(value) => update(c.prop, value)}
                        />
                      ) : (
                        <Parameter control={c} value={settings[c.prop]} change={(value) => update(c.prop, value)} />
                      )}
                      {c.prop === 'gunSight' && settings.gunSight && (
                        <div className="sight-key">
                          <span>
                            <b>+</b>机炮准星
                          </span>
                          <span>
                            <i />
                            提前量
                          </span>
                          <span>
                            <i />
                            已对准
                          </span>
                        </div>
                      )}
                      {c.prop === 'killRewards' && <RewardCatalog />}
                    </li>
                  ))}
                </ul>
              )}
            </section>
          )
        })}
        <p className="empty">未找到匹配的参数</p>
      </div>
    </aside>
  )
}

function App() {
  const [settings, setSettings] = useState(defaults)
  const [show, setShow] = useState(() => window.innerWidth >= 760)
  const [run, setRun] = useState(0)
  const restart = () => setRun((n) => n + 1)
  const reset = () => {
    setSettings(defaults)
    restart()
  }
  const update = (prop, value) =>
    setSettings((old) => {
      const count = aircraft.some((m) => m.prop === prop)
      const next = count ? Math.max(0, Math.min(countAvailable(old, prop), Math.round(value))) : value
      return old[prop] === next ? old : { ...old, [prop]: next }
    })
  return (
    <div className="workspace" data-panel={show}>
      <main>
        <header>
          <div className="brand">
            <a href="https://ui8.ai/forge" target="_blank" rel="noreferrer">
              Forge
            </a>
            <span>战斗机</span>
          </div>
          <VariantMenu restart={restart} reset={reset} />
          <div className="actions">
            <a
              className="remix"
              href="https://forge.ui8.ai/share/frag_1eb8944c-57b1-42ca-a909-5c2d7e517c24"
              target="_blank"
              rel="noreferrer"
            >
              <Icon name="remix" size={13} />
              在线原版
            </a>
            <button
              className="icon-btn"
              aria-label="参数设置"
              title="参数设置"
              aria-pressed={show}
              onClick={() => setShow(!show)}
            >
              <Icon name="panel" size={16} />
            </button>
          </div>
        </header>
        <div className="game" aria-label="游戏画面">
          <FighterJetEject key={run} {...settings} onViewChange={(view) => update('view', view)} />
        </div>
      </main>
      {show && (
        <>
          <button className="scrim" aria-label="收起参数设置" onClick={() => setShow(false)} />
          <Controls settings={settings} update={update} />
        </>
      )}
    </div>
  )
}

createRoot(document.querySelector('#root')).render(<App />)
