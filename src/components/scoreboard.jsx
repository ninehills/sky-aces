import { useEffect, useRef, useState } from 'react'
import { CARRIER_POINTS } from '../lib/carrier/layout.js'
import { LEAGUES, NAME_LENGTH, PLACES, pilotName, placement } from '../lib/leaderboard.js'
import { ASSIST_POINTS, DIRECT_POINTS } from '../lib/eject/score.js'
import { ranks } from '../lib/career.js'
import { optionLabels } from '../controls.js'
import { MenuButton } from './menus.jsx'
import { PadKey, useControllerLayer, useInput } from './input.jsx'
import { Insignia } from './insignia.jsx'
import { ScoreEmblem } from './score-emblem.jsx'
import { PixelIcon } from './pixel-icon.jsx'

const initials = 'ACE'
const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789'
const format = value => value.toLocaleString('en-US')
const two = value => String(value).padStart(2, '0')
const time = seconds => two(Math.floor(seconds / 60)) + ':' + two(seconds % 60)

function Points({ result, place, practice }) {
  const { cannon, missile, ally, bonus, best, seconds, total, rank, points, chainPoints, difficulty } = result
  const ground = practice && result.ground
  return (
    <section className="round-sheet" aria-label="本局战绩">
      <div className="points-total">
        <span>{optionLabels[difficulty]}难度</span>
        <strong>{format(points)}</strong>
        <b>{practice ? '试飞' : place ? '第 ' + place + ' 名' : '未进前十'}</b>
      </div>
      <div className="round-strip">
        <span><Insignia rank={rank} />{ranks[rank]}</span>
        {ground ? <>
          <span>剩余 {result.lives} 架</span>
          <span>核心 {Math.ceil(ground.hp)} / {ground.hpMax}</span>
        </> : <>
          <span>击落 {total} 架</span>
          <span>最高 {best} 连杀</span>
        </>}
        <span><PixelIcon name="clock" scale={1} />{time(seconds)}</span>
      </div>
      <dl className="points-detail">
        {ground ? <>
          <dt>机炮命中</dt><dd>{result.hits} / {result.shots}</dd><dd>{result.shots ? Math.round(result.hits * 100 / result.shots) + '%' : '—'}</dd>
          {ground.bombs > 0 && <><dt>炸弹命中</dt><dd>{ground.bombHits} / {ground.bombs}</dd><dd>伤害 {format(ground.bombDamage)}</dd></>}
          <dt>主炮应对</dt><dd>挡炮 {ground.interceptions} 次</dd><dd>打断 {ground.interrupts} 次</dd>
        </> : <>
          <dt>亲自击落</dt><dd>{cannon + missile} × {DIRECT_POINTS}</dd><dd>{format((cannon + missile) * DIRECT_POINTS)}</dd>
          <dt>友机与奖励击落</dt><dd>{ally + bonus} × {ASSIST_POINTS}</dd><dd>{format((ally + bonus) * ASSIST_POINTS)}</dd>
          <dt>连杀加分</dt><dd /><dd>+{format(chainPoints)}</dd>
        </>}
        {result.finale && <>
          <dt>{result.boss === 'zhulong' ? '导弹兽与肩炮' : '护盾节点'}</dt><dd>{result.nodes} / {result.boss === 'zhulong' ? 6 : 5}</dd><dd>+{format(result.objectivePoints - (result.victory ? CARRIER_POINTS : 0))}</dd>
          {result.victory && <><dt>{result.boss === 'zhulong' ? '摧毁烛龙' : '击沉母舰'}</dt><dd>任务完成</dd><dd>+{format(CARRIER_POINTS)}</dd></>}
        </>}
      </dl>
    </section>
  )
}

function Standings({ rows, savedPlace, level, select, table }) {
  useEffect(() => {
    const box = table.current
    if (!box) return
    const saved = box.querySelector('[data-current=true]')
    if (saved) saved.scrollIntoView({ block: 'nearest' })
    else box.scrollTop = 0
  }, [table, level, savedPlace])
  return (
    <>
      <div className="league-tabs" role="group" aria-label="排行榜难度">
        <PadKey index={4} />
        {LEAGUES.map(key => (
          <button key={key} aria-pressed={key === level} onClick={() => select(key)}>{optionLabels[key]}</button>
        ))}
        <PadKey index={5} />
      </div>
      {rows.length ? (
        <div className="standings-scroll" ref={table}>
          <table aria-label={optionLabels[level] + '难度积分前十'}>
            <thead><tr><th>名次</th><th>飞行员</th><th>军衔</th><th>击落</th><th>最高连杀</th><th>积分</th></tr></thead>
            <tbody>
              {rows.map((row, i) => (
                <tr key={i} data-current={savedPlace === i + 1}>
                  <td><b>{two(i + 1)}</b></td>
                  <td><span dir="auto" title={row.name}>{row.victory && <i aria-label={row.boss === 'zhulong' ? '摧毁烛龙' : '击沉母舰'} title={row.boss === 'zhulong' ? '摧毁烛龙' : '击沉母舰'}><PixelIcon name={row.boss === 'zhulong' ? 'dragon' : 'carrier'} scale={1} /></i>}{row.name}</span></td>
                  <td><span><Insignia rank={row.rank} />{ranks[row.rank]}</span></td>
                  <td>{row.total}</td><td>{row.best}</td><td>{format(row.points)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="standings-empty">
          <div><PixelIcon name="ally-fighter" /><PixelIcon name="jet" scale={3} /><PixelIcon name="ally-interceptor" /></div>
          <strong>暂无上榜记录</strong>
          <span>完成一局{optionLabels[level]}难度的空战，登记你的名字。</span>
        </div>
      )}
    </>
  )
}

export function Scoreboard({ leaderboard, level: initial, result, restart, close, retry, practice }) {
  const { input, pad, device } = useInput()
  const [level, setLevel] = useState(initial)
  const [rows, setRows] = useState(() => leaderboard.load(initial))
  const [summary, setSummary] = useState(!!result)
  const [name, setName] = useState('')
  const [letters, setLetters] = useState(initials)
  const [cursor, setCursor] = useState(0)
  const [receipt, setReceipt] = useState(null)
  const [invalid, setInvalid] = useState(false)
  const submitted = useRef(false)
  const field = useRef(null)
  const table = useRef(null)
  const scroll = up => table.current?.scrollBy(0, up ? -38 : 38)
  const place = summary && !practice ? placement(rows, result.points) : 0
  const leave = restart && !practice ? retry : close
  const exitText = restart ? '重新开始' : '返回主菜单'
  const usingPad = pad && !name
  const visit = key => {
    setRows(leaderboard.load(key))
    setLevel(key)
  }
  const change = offset => visit(LEAGUES[(LEAGUES.indexOf(level) + offset + LEAGUES.length) % LEAGUES.length])

  function submit() {
    if (!summary || submitted.current) return
    if (practice) return retry()
    if (!place) return setSummary(false)
    const value = pilotName(usingPad ? letters : name)
    if (!value) {
      setInvalid(true)
      field.current?.focus()
      return
    }
    submitted.current = true
    const entry = leaderboard.enter(result, value)
    setReceipt(entry)
    setRows(entry.rows)
    setSummary(false)
  }

  useControllerLayer(frame => {
    if (frame.pressed(1)) return leave()
    if (frame.pressed(0) || frame.pressed(9)) return summary ? submit() : leave()
    const back = frame.direction === 'left' || frame.pressed(4)
    const next = frame.direction === 'right' || frame.pressed(5)
    if (!summary) {
      if (back || next) change(back ? -1 : 1)
      if (frame.direction === 'up' || frame.direction === 'down') scroll(frame.direction === 'up')
      return
    }
    if (!place || name) return
    if (back || next) return setCursor((cursor + (back ? 2 : 1)) % 3)
    if (!frame.direction) return
    const n = alphabet.indexOf(letters[cursor]) + (frame.direction === 'up' ? 1 : -1)
    setLetters(letters.slice(0, cursor) + alphabet[(n + alphabet.length) % alphabet.length] + letters.slice(cursor + 1))
  })

  useEffect(() => {
    let frame
    const read = now => {
      input.read(now)
      frame = requestAnimationFrame(read)
    }
    frame = requestAnimationFrame(read)
    return () => cancelAnimationFrame(frame)
  }, [input])
  useEffect(() => {
    if (summary && place && device === 'pointer') field.current?.focus()
  }, [device, place, summary])
  useEffect(() => {
    const key = event => {
      if (event.isComposing || event.ctrlKey || event.altKey || event.metaKey) return
      if (!summary && ['ArrowUp', 'ArrowDown'].includes(event.code)) {
        event.preventDefault()
        return scroll(event.code === 'ArrowUp')
      }
      if (event.repeat) return
      if (event.code === 'Escape') return leave()
      if (!summary && ['ArrowLeft', 'ArrowRight'].includes(event.code)) {
        event.preventDefault()
        return change(event.code === 'ArrowLeft' ? -1 : 1)
      }
      if (event.target.closest?.('button')) return
      if (event.code === 'Enter' || event.code === 'NumpadEnter') {
        event.preventDefault()
        return summary ? submit() : leave()
      }
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  })

  const heading = summary ? (result.victory ? (result.boss === 'zhulong' ? '烛龙已摧毁' : '击沉空中母舰') : result.lives ? '本局结算' : '战机耗尽') : '积分排行榜'
  const note = receipt && !receipt.place ? '榜单已更新，本局未进前十' :
    leaderboard.temporary ? '浏览器无法保存，成绩仅在当前页面保留' : '本机记录 · 各难度前 ' + PLACES + ' 名 · 同分按上榜顺序排列'
  return (
    <div className="score-room" role="dialog" aria-modal="true" aria-label={heading}>
      <section className="score-surface pixel-box" data-summary={summary} data-victory={summary && result.victory}>
        <header>
          <ScoreEmblem />
          <h2>{heading}</h2>
          <div>{summary ? '本局积分' : '长空王牌  /  TOP 10'}</div>
        </header>
        {summary ? (
          <>
            <Points result={result} place={place} practice={practice} />
            {place > 0 && (
              <div className="pilot-entry">
                <label htmlFor="pilot-name">上榜留名</label>
                {usingPad ? (
                  <div className="pad-initials" aria-label="手柄输入名字">
                    {Array.from(letters, (char, i) => <b key={i} data-active={cursor === i}>{char}</b>)}
                    <span>左右选位　上下换字</span>
                  </div>
                ) : (
                  <input ref={field} id="pilot-name" value={name} autoComplete="off" spellCheck="false"
                    placeholder="输入飞行员名字" enterKeyHint="done" aria-invalid={invalid} maxLength={NAME_LENGTH}
                    onChange={event => { setName(event.target.value); setInvalid(false) }} />
                )}
              </div>
            )}
            <div role="status" className="board-note" data-error={invalid}>
              {practice ? 'BOSS 战模式的成绩不计入排行榜' : invalid ? '请输入有效的名字' : place ? '保存至本机排行榜，跳过后不保留本局名次' : '本局未进前十，当前第十名为 ' + format(rows.at(-1).points) + ' 分'}
            </div>
          </>
        ) : (
          <>
            <Standings table={table} level={level} rows={rows} select={visit} savedPlace={level === initial ? receipt?.place : 0} />
            <div role="status" className="board-note">{note}</div>
          </>
        )}
        <footer className="score-actions">
          {summary && <MenuButton icon={restart ? 'restart' : 'home'} label={practice ? '返回主菜单' : place ? (restart ? '跳过并重开' : '跳过留名') : exitText} action={leave} padButton={1} />}
          <MenuButton icon={practice ? 'restart' : summary ? 'trophy' : restart ? 'restart' : 'home'} primary padButton={0}
            label={practice ? '再次挑战' : summary ? place ? '保存上榜' : '查看排行' : exitText} action={summary ? submit : leave} />
        </footer>
      </section>
    </div>
  )
}
