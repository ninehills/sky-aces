import { useEffect, useState } from 'react'
import MapWorker from '../lib/eject/world-worker.js?worker&inline'
import { generateMap } from '../lib/eject/world.js'

export function useTerrain({ terrain, seed, land }) {
  const [map, setMap] = useState(null)
  const settings = map?.settings
  const loading = settings?.terrain !== terrain || settings?.land !== land || settings?.seed !== seed
  useEffect(() => {
    if (!loading) return
    const request = { terrain, seed, land }
    let worker
    let canceled = false
    const finish = result => {
      if (!canceled) setMap(result)
      worker?.terminate()
    }
    const fallback = () => {
      if (!canceled) finish(generateMap(request))
    }
    const build = () => {
      try {
        worker = new MapWorker()
        worker.onmessage = event => finish(event.data)
        worker.onerror = fallback
        worker.postMessage(request)
      } catch {
        fallback()
      }
    }
    const timer = setTimeout(build, !map || settings.terrain !== terrain ? 0 : 160)
    return () => {
      canceled = true
      clearTimeout(timer)
      worker?.terminate()
    }
  }, [terrain, seed, land, loading, map, settings])
  return { map, loading }
}
