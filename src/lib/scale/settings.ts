import {
  BAUD_RATES,
  DEFAULT_SCALE_SETTINGS,
  SCALE_PROFILES,
  type ScaleSettings,
  type SerialConfig,
} from './types'

const STORAGE_KEY = 'labelm.scale.settings.v1'
const MOCK_STORAGE_KEY = 'labelm.scale.mock'

function isParity(value: unknown): value is SerialConfig['parity'] {
  return value === 'none' || value === 'even' || value === 'odd'
}

function isProfile(value: unknown): value is ScaleSettings['profile'] {
  return typeof value === 'string' && SCALE_PROFILES.includes(value as ScaleSettings['profile'])
}

function isBaud(value: unknown): value is number {
  return typeof value === 'number' && (BAUD_RATES as readonly number[]).includes(value)
}

export function loadScaleSettings(): ScaleSettings {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return { ...DEFAULT_SCALE_SETTINGS }
    const parsed = JSON.parse(raw) as Partial<ScaleSettings>
    return {
      ...DEFAULT_SCALE_SETTINGS,
      ...(isBaud(parsed.baudRate) ? { baudRate: parsed.baudRate } : {}),
      ...(parsed.dataBits === 7 || parsed.dataBits === 8 ? { dataBits: parsed.dataBits } : {}),
      ...(isParity(parsed.parity) ? { parity: parsed.parity } : {}),
      ...(parsed.stopBits === 1 || parsed.stopBits === 2 ? { stopBits: parsed.stopBits } : {}),
      ...(isProfile(parsed.profile) ? { profile: parsed.profile } : {}),
      ...(typeof parsed.autoFill === 'boolean' ? { autoFill: parsed.autoFill } : {}),
      ...(typeof parsed.autoConnect === 'boolean' ? { autoConnect: parsed.autoConnect } : {}),
      ...(typeof parsed.settleMs === 'number' && parsed.settleMs >= 0
        ? { settleMs: parsed.settleMs }
        : {}),
      ...(typeof parsed.minDeltaG === 'number' && parsed.minDeltaG > 0
        ? { minDeltaG: parsed.minDeltaG }
        : {}),
    }
  } catch {
    return { ...DEFAULT_SCALE_SETTINGS }
  }
}

export function saveScaleSettings(settings: ScaleSettings): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(settings))
  } catch {
    // Storage can be unavailable (private mode); the session still works in memory.
  }
}

export function isDevBuild(): boolean {
  return import.meta.env.DEV
}

export function isMockRequested(): boolean {
  if (!isDevBuild()) return false
  try {
    if (new URLSearchParams(window.location.search).get('scale') === 'mock') return true
    return localStorage.getItem(MOCK_STORAGE_KEY) === '1'
  } catch {
    return false
  }
}

export function setMockRequested(enabled: boolean): void {
  if (!isDevBuild()) return
  try {
    if (enabled) localStorage.setItem(MOCK_STORAGE_KEY, '1')
    else localStorage.removeItem(MOCK_STORAGE_KEY)
  } catch {
    // ignore
  }
}
