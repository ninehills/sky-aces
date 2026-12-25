import { useState } from 'react'

export function NumberEntry({ id, label, min, max, step, value, change }) {
  const [draft, setDraft] = useState(null)
  const commit = (input) => {
    let next = input.valueAsNumber
    if (Number.isFinite(next)) {
      const start = min ?? 0
      next = start + Math.round((next - start) / step) * step
      next = Math.min(max ?? Number.MAX_SAFE_INTEGER, Math.max(min ?? Number.MIN_SAFE_INTEGER, next))
      change(Number(next.toFixed(5)))
    }
    setDraft(null)
  }
  return (
    <input
      type="number"
      id={id}
      aria-label={label}
      inputMode={step === 1 && min >= 0 ? 'numeric' : 'decimal'}
      min={min}
      max={max}
      step={step}
      value={draft ?? value}
      onFocus={(e) => e.target.select()}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={(e) => commit(e.currentTarget)}
      onKeyDown={(e) => {
        const input = e.currentTarget
        if (e.key === 'Enter') input.blur()
        if (e.key === 'Escape') {
          input.value = value
          input.blur()
        }
        if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
          e.preventDefault()
          if (e.key === 'ArrowUp') input.stepUp()
          else input.stepDown()
          commit(input)
        }
      }}
    />
  )
}
