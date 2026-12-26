import { useLayoutEffect, useRef } from 'react'

const tau = 2 * Math.PI
const clamp = n => Math.max(0, Math.min(1, n))
const random = i => {
  const n = Math.sin(i * 7.179 + 1.7) * 21917.42
  return n - Math.floor(n)
}

function sky(canvas, crest, rank, intensity) {
  const ctx = canvas.getContext('2d', { alpha: true })
  const gold = rank >= 8
  const deep = gold ? '#ff9458' : '#4592ef'
  const bright = gold ? '#ffdb76' : '#74faf1'
  const sparks = ['#fffbd4', '#ffbc4c', bright, '#fff5ab']
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
  const start = performance.now()
  let raf = 0, last = -100, x, y, radius
  const rect = (u, v, w, h, color, alpha) => {
    ctx.globalAlpha = clamp(alpha)
    ctx.fillStyle = color
    ctx.fillRect(Math.round(u), Math.round(v), w, h)
  }
  function gleam(u, v, size, color, alpha) {
    const r = Math.round(size)
    if (r > 0) {
      rect(u - r, v, 2 * r + 1, 1, color, alpha * 0.93)
      rect(u, v - r, 1, 2 * r + 1, color, alpha * 0.93)
    }
    if (r > 2) rect(u - 1, v - 1, 3, 3, color, alpha * 0.7)
    rect(u, v, 1, 1, '#fffff0', alpha)
  }
  function paint(t) {
    const w = canvas.width, h = canvas.height
    const impact = Math.max(0, t - 0.24)
    const burst = 1 - Math.pow(1 - clamp(impact / 1.18), 4)
    const shock = (1 - clamp(impact / 0.89)) * intensity
    ctx.clearRect(0, 0, w, h)
    ctx.globalCompositeOperation = 'lighter'
    for (let i = 0; i < 34; i++) {
      const a = i * tau / 34 + t * 0.038 + random(i) * 0.1
      const end = radius * (1.8 + random(i + 36) * 2.7)
      const size = 0.021 + 0.045 * random(i + 79)
      const dx = Math.cos(a), dy = Math.sin(a)
      for (let r = 0; r < end; r += 1.25) {
        const b = 0.7 + r * size
        rect(x + dx * r - b / 2, y + dy * r - b / 2, Math.ceil(b), Math.ceil(b), i % 3 ? deep : bright,
          (0.015 + 0.023 * shock) * (1 - r / end) * (1.15 - clamp(r / end)))
      }
    }
    for (let i = 0; i < 9; i++) {
      const reach = Math.round(radius * (0.8 + 0.3 * i + burst))
      rect(x - reach, y - 1, reach * 2, 2, bright, 0.043 + shock * 0.16)
      rect(x - reach + 8, y - 3, reach * 2 - 16, 6, deep, 0.016 + shock * 0.04)
    }
    for (let i = 0; i < 54; i++) {
      const sign = i % 2 ? 1 : -1
      const phase = (random(i + 73) + t * 0.13) % 1
      const v = y + (random(i + 83) - 0.5) * radius * 0.66
      const u = x + radius * sign * (0.97 + 1.8 * phase)
      rect(u, v, sign * Math.ceil(1 + random(i) * 13), 1, i % 3 ? bright : '#fff6a3', Math.sin(phase * Math.PI) * 0.48)
    }
    if (shock > 0 && impact > 0) {
      for (let i = 0; i < 108 + 6 * rank; i++) {
        const a = i * 2.39996
        const dx = Math.cos(a), dy = Math.sin(a)
        const reach = radius * (0.32 + random(i + 11) * 3.8)
        const r = reach * burst
        const length = Math.ceil(reach * 0.18 * shock)
        for (let k = length; k >= 0; k--) {
          const u = x + dx * (r - k), v = y + dy * (r - k) + impact * impact * 26
          rect(u, v, 1, 1, sparks[i % 4], shock * (1 - k / (length + 1)))
        }
      }
      for (let i = 0; i < 432; i++) {
        const a = i * tau / 432
        const r = radius * (0.28 + burst * 2.75)
        rect(x + Math.cos(a) * r, y + Math.sin(a) * r, 1, 1, bright, 0.7 * shock)
      }
    }
    for (let i = 0; i < 112; i++) {
      const phase = (random(113 + i) + t * (0.05 + random(199 + i) * 0.09)) % 1
      const u = random(i + 221) * w + Math.sin(t + i * 56.5) * 3
      const v = (1 - phase) * h
      const twinkle = clamp(Math.cos(i + t * 1.8)) ** 4
      gleam(u, v, i % 5 ? 0 : 2.5 * twinkle, sparks[i % 4], (0.22 + twinkle * 0.76) * Math.sin(phase * Math.PI))
    }
    for (let i = 0; i < 14; i++) {
      const u = x + (i % 2 ? 1 : -1) * radius * (0.44 + random(i + 25) * 0.82)
      const v = y + radius * (random(i + 9) - 0.5) * 0.6
      const glint = Math.max(0, Math.cos(t * 2.6 + i * 1.34)) ** 6
      gleam(u, v, 4 * glint, sparks[i % 4], glint)
    }
  }

  function fit() {
    const frame = canvas.getBoundingClientRect()
    const badge = crest.getBoundingClientRect()
    if (!frame.width || !frame.height) return
    const scale = Math.max(2, frame.height / 254, frame.width / 580)
    canvas.width = Math.ceil(frame.width / scale)
    canvas.height = Math.ceil(frame.height / scale)
    x = (badge.left + badge.width * 0.5 - frame.left) / scale
    y = (badge.top + badge.height * 0.43 - frame.top) / scale
    radius = badge.width / (2 * scale)
    paint(reduced ? 2 : (performance.now() - start) / 1000)
  }
  function frame(now) {
    raf = requestAnimationFrame(frame)
    if (now - last < 1000 / 30 - 1 || !radius) return
    last = now
    paint((now - start) / 1000)
  }
  fit()
  const observer = new ResizeObserver(fit)
  observer.observe(canvas)
  observer.observe(crest)
  if (!reduced) raf = requestAnimationFrame(frame)
  return () => {
    observer.disconnect()
    cancelAnimationFrame(raf)
  }
}

export function PromotionSky({ rank, intensity }) {
  const ref = useRef(null)
  useLayoutEffect(() => {
    const canvas = ref.current
    return sky(canvas, canvas.parentElement.querySelector('.medal-art'), rank, clamp(intensity))
  }, [rank, intensity])
  return <canvas ref={ref} className="promotion-sky" aria-hidden="true" />
}
