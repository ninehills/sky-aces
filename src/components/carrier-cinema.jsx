import { useInput, buttonName } from './input.jsx'
import { PixelIcon } from './pixel-icon.jsx'

const captions = {
  inbound: ['大型目标接近', ''],
  charge: ['护盾发生器启动', ''],
  arrival: ['空中母舰', '依次击破五个护盾节点，再攻击舰体'],
  collapse: ['舰体失控', ''],
  impact: ['空中母舰击沉', '制空权已夺回'],
}

export function filmCue(scene) {
  if (scene.movie === 'arrival') return scene.filmTime < 2.1 ? 'inbound' : scene.filmTime < 4.46 ? 'charge' : 'arrival'
  if (scene.movie === 'fall') return scene.filmTime < 4.75 ? 'collapse' : 'impact'
  return ''
}

export function CarrierCinema({ cue, skip }) {
  const { pad, device } = useInput()
  const [title, line] = captions[cue]
  const key = pad ? buttonName(device, 0) : device === 'touch' ? '' : 'ENTER'
  return <section className="cinema" data-cue={cue} aria-label="空中母舰过场">
    <div className="film-bar">
      <button aria-label="跳过动画" onClick={skip}>跳过 {key && <kbd>{key}</kbd>} <i>▶▶</i></button>
    </div>
    <div className="film-caption" key={cue} role="status">
      <h2><i/>{title}<i/></h2>
      {line && <span><PixelIcon name={cue === 'impact' ? 'medal' : 'shield'} scale={1}/>{line}</span>}
    </div>
  </section>
}
