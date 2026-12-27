import { useState } from 'react'
import { share } from '../../project.json'
import { repository } from '../../package.json'
import { defaults, sections, tunable, optionLabels } from '../controls.js'
import { aircraft, loadout, countAvailable, MAX_INITIAL_ENEMIES } from '../lib/aircraft.js'
import { NumberEntry } from './number-entry.jsx'
import { AircraftCounter } from './aircraft-counter.jsx'
import { AircraftStats } from './aircraft-stats.jsx'
import { PanelPadHelp, usePanelPad, StickPreview } from './panel-input.jsx'
import { useInput } from './input.jsx'
import { RewardCatalog } from './reward-display.jsx'
import { PixelIcon as Icon } from './pixel-icon.jsx'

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
        {prop !== 'playerType' && prop !== 'terrain' && prop !== 'weather' && <span>{label}</span>}
        {options.map((option) => (
          <button key={option} role="radio" aria-checked={option === value} onClick={() => change(option)}>
            {prop === 'playerType' && (
              option === 'random' ? <Icon name="help" scale={3} /> : <Icon name={`ally-${option}`} />
            )}
            {prop === 'playerType' && option === 'random' ? '随机重生' : optionLabels[option]}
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

export function Controls({ selectedType, terrain, settings, update, reset, close, saved }) {
  const [confirm, setConfirm] = useState(false)
  const [query, setQuery] = useState('')
  const [collapsed, setCollapsed] = useState({})
  const { pad } = useInput()
  const stock = loadout(selectedType, defaults)
  const model = loadout(selectedType, settings)
  const values = { ...settings }
  for (const c of tunable) values[c.prop] = model[c.prop]
  const panel = usePanelPad(values, update, close, query)
  const filter = query.trim().toLowerCase()
  const total = aircraft.reduce((sum, m) => sum + settings[m.prop], 0)
  return (
    <aside aria-label="游戏参数" ref={panel}>
      <div className="panel-title">
        <Icon name="panel" /> 参数设置
        <span>{saved ? '已保存' : '仅本次有效'}</span>
        <button className="command pixel-box" aria-label="关闭参数设置" onClick={close}><Icon name="close" /></button>
      </div>
      <div className="filter">
        <Icon name="search" />
        <input type="search" placeholder="搜索参数" value={query} onChange={(e) => setQuery(e.target.value)} />
      </div>
      <div className="groups" key={filter}>
        {sections.map(({ title, controls }) => {
          const visible = controls.filter(
              ({ label, prop, detail, options, visibleWhen, keywords }) =>
              (!visibleWhen || settings[visibleWhen.prop] === visibleWhen.equals) &&
              [title, label, prop, detail || '', keywords || '', ...(options || []).map((option) => optionLabels[option])].some(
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
                <Icon name="down" scale={1} />
                {title}
                {controls[0].control === 'aircraft' && (
                  <span className="total" aria-live="polite" data-full={total === MAX_INITIAL_ENEMIES}>
                    {total} / {MAX_INITIAL_ENEMIES} 架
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
                        <Parameter control={c.perAircraft ? { ...c, default: stock[c.prop] } : c}
                          value={values[c.prop]} change={(value) => update(c.prop, value)} />
                      )}
                      {c.control === 'aircraft' && c === visible.at(-1) && (
                        <div className="ai-key">每次晋升增援 1 架，最多 13 架。弹射后保留敌机名额。初始设为 0 架可自由飞行。</div>
                      )}
                      {c.prop === 'terrain' && terrain && (
                        <div className="ai-key">本局从{optionLabels[terrain]}起飞。地貌沿航线变化，地图种子和陆地密度决定整张地图。</div>
                      )}
                      {c.prop === 'timeOfDay' && (
                        <div className="ai-key">自动模式从起飞时间开始推进，选择具体时段可固定光照。</div>
                      )}
                      {c.prop === 'weather' && (
                        <div className="ai-key">自动模式会根据时段、地形和前期天气演变。积雨云下有局地阵雨，雨幕和厚云会干扰锁定。雷达紫色区域为带电云体，停留越久越容易遭雷击，每次伤害 3 格。</div>
                      )}
                      {c.prop === 'clouds' && (
                        <div className="ai-key">云量设为 0 时关闭云、雾、降雨和雷击。重新选择自动天气或有云天气时恢复默认云量。</div>
                      )}
                      {c.prop === 'allyDifficulty' && (
                        <div className="ai-key">金色标记表示长机与上将。长机升到上将后由下一架升级，替补继承军衔。本局按实战中最低敌军难度计榜。</div>
                      )}
                      {c.prop === 'padCurve' && pad && <StickPreview settings={settings} />}
                      {c.prop === 'playerType' && <AircraftStats settings={settings} current={model} />}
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
        {!filter && <div className="credits">
          <a href="https://ui8.ai/forge" target="_blank" rel="noreferrer">UI8 Forge</a>
          <a href={share} target="_blank" rel="noreferrer">原项目 ↗</a>
          <a href={repository.url} target="_blank" rel="noreferrer">源代码 ↗</a>
        </div>}
      </div>
      <PanelPadHelp />
      <div className="panel-footer">
        {confirm ? (
          <>
            <button onClick={() => { reset(); setConfirm(false) }}>确认恢复默认参数</button>
            <button onClick={() => setConfirm(false)}>取消</button>
          </>
        ) : (
          <>
            <button onClick={() => setConfirm(true)}>恢复默认</button>
            <button className="panel-done" onClick={close}>完成</button>
          </>
        )}
      </div>
    </aside>
  )
}
