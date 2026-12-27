import { defaults, sections, tunable } from '../controls.js'
import { MAX_INITIAL_ENEMIES, byType, loadout } from './aircraft.js'
import { bosses, startFields } from './departure.js'

const settingsKey = 'sky-aces.settings.v1'
const recordKey = 'sky-aces.record.v1'

function read(key) {
  try {
    return JSON.parse(localStorage.getItem(key)) ?? {}
  } catch {
    return {}
  }
}

function write(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value))
    return true
  } catch {
    return false
  }
}

function valueOf(control, saved) {
  const { prop, default: initial, options, min, max, step } = control
  const value = saved[prop]
  if (typeof value !== typeof initial) return initial
  if (options) return options.includes(value) ? value : initial
  if (control.control === 'color') return /^#[0-9a-f]{6}$/i.test(value) ? value : initial
  if (typeof value === 'boolean') return value
  if (!Number.isFinite(value) || !Number.isSafeInteger(Math.trunc(value))) return initial
  if (min != null && value < min || max != null && value > max) return initial
  if (step && Math.abs((value - min) / step - Math.round((value - min) / step)) > 0.0001) return initial
  return step ? value : Math.round(value)
}

export function loadSettings() {
  const saved = read(settingsKey)
  if (!saved.repairVersion) delete saved.autoRepair
  const result = { ...defaults }
  if (Array.isArray(saved.randomStart)) result.randomStart = startFields.filter(k => saved.randomStart.includes(k))
  if (saved.practiceBoss === 'random' || bosses.includes(saved.practiceBoss)) result.practiceBoss = saved.practiceBoss
  let slots = MAX_INITIAL_ENEMIES
  for (const { controls } of sections) {
    for (const control of controls) {
      if (control.perAircraft) continue
      let value = valueOf(control, saved)
      if (control.control === 'aircraft') {
        value = Math.min(slots, Math.max(0, value))
        slots -= value
      }
      result[control.prop] = value
    }
  }
  const type = byType[result.playerType]?.type ?? 'fighter'
  if (saved.tuning?.type === type) {
    const model = loadout(type, defaults)
    result.tuning = { type }
    for (const control of tunable) {
      const { prop } = control
      if (prop in saved.tuning) result.tuning[prop] = valueOf({ ...control, default: model[prop] }, saved.tuning)
    }
  }
  return result
}

export const saveSettings = settings => write(settingsKey, { ...settings, repairVersion: 2 })

export function loadRecord() {
  const saved = read(recordKey)
  const stat = key => Number.isSafeInteger(saved[key]) && saved[key] > 0 ? saved[key] : 0
  return { kills: stat('kills'), chain: stat('chain'), lifetime: stat('lifetime') }
}

export const saveRecord = record => write(recordKey, record)
