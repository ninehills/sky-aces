import { groundShadows, SHADOW_WORDS } from '../zhulong/shadows.js'
import { deckField, overDeck, sunlightAt } from '../weather/ceiling.js'
import { vaporField } from '../weather/vapor.js'
import { createWeatherMap } from '../weather/projection.js'
import { GRID } from '../weather/field.js'
import { N } from '../eject/world.js'
import { WIDTH, HEIGHT, cloudMap, ridges } from '../eject/horizon.js'
import { MAX_ROWS, projectDepths } from '../eject/depth-rows.js'
import { aircraftPlan } from '../airframes.js'
import { axes } from '../eject/kinematics.js'

const types = ['fighter', 'interceptor', 'bomber']
const atlasRows = HEIGHT + 162
const wrap = n => n - Math.floor(n / N) * N + N * 2

const released = new WeakMap()

export function createMaps(device) {
  const idle = released.get(device)
  if (idle) {
    released.delete(device)
    clearTimeout(idle.timer)
    return idle.maps
  }
  const { queue } = device
  const texture = (label, width, height) => device.createTexture({
    label, size: [width, height], format: 'r8uint', usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST,
  })
  const field = texture('地形高度', N, N)
  const land = texture('地表材质', N, N)
  const shadows = createWeatherMap()
  const clouds = device.createTexture({ label: '云影、雨区和地表湿度', size: [GRID, GRID], format: 'rgba8uint', usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST })
  const cuts = texture('穿云尾迹', GRID, GRID)
  const noise = texture('地表细节、水汽和高云', 512, 1024)
  const horizon = texture('天际线', WIDTH, atlasRows)
  const plans = texture('机体投影', 256, 128 * types.length)
  const put = (target, data, width, height, y) => queue.writeTexture(
    { texture: target, origin: [0, y] }, data, { bytesPerRow: width }, [width, height],
  )
  put(noise, vaporField, 256, 256, 256)
  put(noise, deckField, 512, 512, 512)
  put(horizon, cloudMap, WIDTH, HEIGHT, 0)
  put(horizon, ridges.heights, WIDTH, 1, HEIGHT)
  put(horizon, ridges.face, WIDTH, 160, HEIGHT + 1)
  types.forEach((type, i) => {
    const { cells, w, h } = aircraftPlan(type)
    put(plans, cells, w, h, i * 128)
  })
  const entries = [field, land, clouds, noise, horizon, plans, cuts]
  let map, ground
  let rev = -1
  let cloudRev = -1
  function sync(world, layer) {
    const changed = world !== map || rev !== world.revision
    if (changed && ground !== world.heightMap) {
      ground = world.heightMap
      put(field, world.heightMap, N, N, 0)
      put(land, world.matMap, N, N, 0)
      put(noise, world.nz, 256, 256, 0)
    }
    map = world
    rev = world.revision
    if (shadows.sync(layer)) {
      queue.writeTexture({ texture: clouds }, shadows.data, { bytesPerRow: GRID * 4 }, [GRID, GRID])
    }
    if (layer.disturbed && (changed || cloudRev !== layer.revision)) {
      queue.writeTexture({ texture: cuts }, layer.cuts, { bytesPerRow: GRID }, [GRID, GRID])
      cloudRev = layer.revision
    }
  }
  const maps = { sync, views: entries.map(t => t.createView()), dispose }
  function dispose() {
    map = null
    const timer = setTimeout(() => {
      if (released.get(device)?.maps === maps) released.delete(device)
      for (const t of entries) t.destroy()
    }, 300)
    released.set(device, { maps, timer })
  }
  return maps
}

function shadows(view, originX, originY, frame, state) {
  const { jets, wreck, scale, p, introT, sunlight } = state
  if (!p.shadow || introT <= 0.3 || state.air.direct < 0.12) return 0
  let n = 0
  for (const jet of wreck ? [wreck, ...jets] : jets) {
    if (jet.away) continue
    const type = jet.type ?? 'fighter'
    const plan = aircraftPlan(type)
    const sn = Math.sin(jet.yaw), cs = Math.cos(jet.yaw)
    const x = originX + (jet.x - frame.cam.x) + sunlight.sunX * jet.z
    const y = originY + (jet.y - frame.cam.y) + sunlight.sunY * jet.z
    const width = Math.max(0.3, Math.abs(axes(jet).cr)) * scale
    view.set([x, y, cs / width, sn / width, sn / scale, -cs / scale, plan.w, plan.h, plan.pivot, types.indexOf(type) * 128, 0, 0], 64 + n * 12)
    if (++n === 3) break
  }
  return n
}

export function createProjection() {
  const view = new Float32Array(200 + SHADOW_WORDS)
  const ground = view.subarray(200)
  const depths = new Float32Array(MAX_ROWS * 4)
  function prepare(frame, state) {
    const { world, time, sunlight: light, rolled, vRoll, turnY, air, clouds } = state
    const { frameW: w, frameH: h, W, vCx, vCy, vCos: c, vSin: s, vTan, vQ, vS, vYaw, cam,
      colLo, colHi, rowLo, rowHi } = frame
    const { sunX, sunY, tilt, night, warm, moon, visibility } = light
    const count = projectDepths(depths, frame, world.top)
    const focal = vS / Math.max(1e-7, vQ)
    const horizon = vCy - focal * vTan
    const hazeDepth = Math.min(h * 0.143, Math.max(0, focal * cam.alt / (1500 + 3 * cam.alt)))
    const span = Math.min(0.78 * h, Math.max(h * 0.37, 0.52 * focal))
    const length = Math.max(0.001, Math.hypot(sunX, sunY))
    const depth = (sunX * s + sunY * c) / length
    const side = (sunY * s - sunX * c) / length
    const sx = depth > 0.28 ? vCx + focal * side / depth : -1e6
    const sy = depth > 0.28 ? horizon - focal * tilt / depth : -1e6
    const radius = Math.min(w, h * 1.8) * (moon ? 0.029 : 0.024 + warm * 0.014)
    const mountain = world.skyline(cam.x, cam.y)
    view[158] = view[168] = view[174] = view[187] = 0
    if (frame.vK > 0.5) {
      const { x, y, yaw } = state.jets[0]
      view.set([x % N, y % N, yaw], 177)
    }
    view.set([world.offset.x, world.offset.y, N - 1, 0], 148)
    view.set([air.deck, air.ceiling, air.showers, visibility * air.direct], 152)
    const bx = wrap(cam.x), by = wrap(cam.y)
    const cast = shadows(view, bx, by, frame, state)
    groundShadows(ground, state.p.shadow && state.carrier, bx - cam.x, by - cam.y, light)
    view.set([w, h, colHi - colLo, rowHi - rowLo, colLo, rowLo, vCx, vCy, vS, vQ, vTan, vYaw, bx, by, cam.alt, time])
    view.set([c, s, Math.cos(vRoll), Math.sin(vRoll), rolled ? W >> 1 : 0, turnY, count, cast], 16)
    view.set([mountain, horizon + hazeDepth, 28 / span, focal, sx, sy, radius, visibility * sunlightAt(air, cam.alt)], 24)
    view.set([night, Number(moon), warm, Math.round(air.skyCover * (1 - overDeck(air, cam.alt))), sunX, sunY, depth, tilt], 32)
    view.set([air.x, air.y, depth > 0.1 ? vCx + focal * side / depth : -1e6, time * 36 % 256], 40)
    const motion = air.motion
    view.set([motion.x, motion.y, motion.phase, motion.weight], 60)
    view.set([air.mist, air.whiteout, air.threshold, air.convection], 100)
    view.set([air.shade, air.rain, air.wet, air.fog], 104)
    view.set([air.vx, air.vy, Number(clouds.disturbed), air.flash], 108)
    view.set([frame.vC, frame.vK, air.rainHere, air.gustHere], 112)
    view.set([air.bolt ? bx + air.bolt.x - cam.x : 0, air.bolt ? by + air.bolt.y - cam.y : 0, air.bolt?.z ?? 0, 0], 116)
    view.set([air.light.x, air.light.y, air.light.scale, air.light.intensity], 120)
    return count
  }
  return { prepare, view, depths }
}
