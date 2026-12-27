import { useLayoutEffect, useRef } from 'react'
import { N, TAKEOFF_HEADING } from '../lib/eject/world-grid.js'
import { CHART_SIZE } from '../lib/eject/world-chart.js'
import { PixelIcon } from './pixel-icon.jsx'

export function MapChart({ map, location, loading, hiddenStart }) {
  const ref = useRef(null)
  const pixels = map?.overview
  useLayoutEffect(() => {
    if (pixels) ref.current.getContext('2d').putImageData(new ImageData(pixels, CHART_SIZE, CHART_SIZE), 0, 0)
  }, [pixels])
  const point = location ?? map?.spawn
  const position = point && {
    left: (point.x / N * 100) + '%', top: (point.y / N * 100) + '%', rotate: (point.yaw ?? TAKEOFF_HEADING) + 'rad',
  }
  return (
    <div className="world-chart">
      <canvas ref={ref} width={CHART_SIZE} height={CHART_SIZE} role="img" aria-label={location ? '地图和当前位置' : '地图和起飞位置'} />
      {position && !loading && !hiddenStart && <i style={position}><PixelIcon name="heading" scale={2} /></i>}
      {hiddenStart && !loading && <span>{hiddenStart}</span>}
      {loading && <span role="status">正在生成地形</span>}
    </div>
  )
}
