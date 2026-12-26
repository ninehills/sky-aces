import { CRT } from '../cockpit-art.js'
import { RADAR_FOCUS } from '../eject/contacts.js'
import view from './view.wgsl?raw'
import world from './world.wgsl?raw'
import landscape from './landscape.wgsl?raw'
import clouds from './clouds.wgsl?raw'
import air from './atmosphere.wgsl?raw'
import panel from './panel.wgsl?raw'
import shield from './shield.wgsl?raw'
import surface from './surface.wgsl?raw'
import post from './post.wgsl?raw'
import output from './present.wgsl?raw'
import fleet from './fleet.wgsl?raw'
import { carrierPipeline } from './carrier.js'
import hull from './carrier.wgsl?raw'
import hullLayer from './carrier-layer.wgsl?raw'
import { JET_ENGINE_A, JET_ENGINE_R, JET_ENGINE_Y, JET_NOZZLE_K, JET_PIVOT_K } from '../jet-model.js'

const engines = `
const engineOffset: f32 = ${JET_ENGINE_A};
const engineRadius: f32 = ${JET_ENGINE_R};
const engineHeight: f32 = ${JET_ENGINE_Y};
const nozzle: f32 = ${JET_PIVOT_K - JET_NOZZLE_K};
`

let boot

async function compile() {
  const adapter = await navigator.gpu.requestAdapter({ powerPreference: 'high-performance' })
  if (!adapter) return null
  const device = await adapter.requestDevice()
  const format = navigator.gpu.getPreferredCanvasFormat()
  let healthy = true
  function fail(problem) {
    if (!healthy) return
    healthy = false
    boot = null
    console.warn('GPU 渲染已切换为软件模式', problem)
  }
  device.addEventListener('uncapturederror', e => fail(e.error.message))
  device.lost.then(info => fail(info.message))
  const shader = (label, code) => device.createShaderModule({ label, code })
  const land = shader('地形深度', view + world + landscape)
  const fleetShader = shader('飞机体素', view + engines + fleet)
  const carrier = shader('空中母舰', view + hull)
  const cloud = shader('像素云团', view + clouds)
  const tones = 'const crt = array<u32, 6>(' + CRT.map(color => color + 'u').join(',') + ');\n'
  const scope = `const radarFocus: f32 = ${RADAR_FOCUS};\n`
  const color = shader('地表与天空', view + world + air + tones + scope + panel + shield + hullLayer + surface)
  const effects = shader('光照与色彩', view + post)
  const show = shader('像素输出', output)
  const pipelines = {}
  async function compute(module, entryPoint) {
    pipelines[entryPoint] = await device.createComputePipelineAsync({
      label: entryPoint, layout: 'auto', compute: { module, entryPoint },
    })
  }
  try {
    const jobs = [compute(land, 'landscape'), compute(fleetShader, 'aircraft'), compute(cloud, 'pixelClouds'), compute(color, 'composite')]
    for (const name of ['highlights', 'horizontal', 'vertical', 'finish']) jobs.push(compute(effects, name))
    jobs.push(carrierPipeline(device, carrier).then(p => { pipelines.carrier = p }))
    jobs.push(device.createRenderPipelineAsync({
      layout: 'auto',
      vertex: { module: show, entryPoint: 'fullScreen' },
      fragment: { module: show, entryPoint: 'present', targets: [{ format }] },
    }).then(p => { pipelines.present = p }))
    await Promise.all(jobs)
  } catch (e) {
    const info = await Promise.all([land, fleetShader, carrier, cloud, color, effects, show].map(module => module.getCompilationInfo()))
    const messages = info.flatMap(item => item.messages.filter(m => m.type === 'error').map(m => m.lineNum + ' ' + m.message))
    fail(messages.join('\n') || e.message)
    device.destroy()
    return null
  }
  return { device, format, pipelines, get healthy() { return healthy } }
}

export function prepareGraphics() {
  if (!navigator.gpu) return Promise.resolve(null)
  boot ??= compile().catch(error => {
    console.warn('无法初始化 WebGPU', error.message)
    return null
  })
  return boot
}
