import { useEffect, useMemo, useState } from 'react'
import MapWorker from '../lib/eject/world-worker.js?worker&inline'
import { generateMap, selectRegion } from '../lib/eject/world.js'
import { bandCount, bandSource, createGrid, stitch } from '../lib/eject/bands.js'

function prepareChart(settings, report, ready) {
  const workers = []
  let grid, field
  let finished = 0, next = 0, stopped = false
  const stop = () => {
    stopped = true
    for (const worker of workers) worker.terminate()
    workers.length = 0
    grid = field = null
  }
  const fallback = () => {
    if (stopped) return
    stop()
    ready(generateMap(settings))
  }
  const send = worker => {
    if (next === bandCount) return
    const index = next++
    const strip = bandSource(field, index)
    worker.postMessage({ task: 'band', field: strip, seed: settings.seed, index },
      Object.values(strip).map(a => a.buffer))
  }
  const receive = ({ target, data }) => {
    if (stopped) return
    if (data.task === 'geography') {
      field = data.plan
      grid = createGrid()
      report(1)
      workers.forEach(send)
    } else if (data.task === 'band') {
      stitch(grid, data.band)
      report(1 + ++finished)
      if (finished < bandCount) return send(target)
      const { anchors, starts, regions } = field
      target.postMessage({ task: 'assemble', settings, grid, field: { anchors, starts, regions } },
        [grid.matMap.buffer, grid.heightMap.buffer, regions.buffer])
    } else {
      stop()
      ready(data.chart)
    }
  }
  try {
    const count = Math.max(1, Math.min(bandCount, (navigator.hardwareConcurrency || 4) - 1))
    for (let i = 0; i < count; i++) {
      const worker = new MapWorker()
      workers.push(worker)
      worker.onmessage = receive
      worker.onerror = fallback
    }
    workers[0].postMessage({ task: 'geography', ...settings })
  } catch {
    fallback()
  }
  return stop
}

export function useTerrain({ terrain, seed, land }) {
  const [chart, setChart] = useState(null)
  const [progress, report] = useState(0)
  const map = useMemo(() => chart && selectRegion(chart, terrain), [chart, terrain])
  const loading = chart?.settings.land !== land || chart?.settings.seed !== seed
  useEffect(() => {
    if (!loading) return
    let cancel
    const timer = setTimeout(() => {
      report(0)
      cancel = prepareChart({ terrain: 'mixed', seed, land }, report, setChart)
    }, chart ? 160 : 0)
    return () => {
      clearTimeout(timer)
      cancel?.()
    }
  }, [seed, land, loading, chart])
  return { map, loading, progress: progress / (bandCount + 2) }
}
