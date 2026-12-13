import { beforeEach, describe, expect, it } from 'vitest'
import { loadScaleSettings, saveScaleSettings } from '../settings'
import { DEFAULT_SCALE_SETTINGS } from '../types'

describe('scale settings', () => {
  beforeEach(() => {
    window.localStorage.clear()
  })

  it('defaults auto-connect to on', () => {
    expect(loadScaleSettings().autoConnect).toBe(true)
  })

  it('persists auto-connect being turned off', () => {
    saveScaleSettings({ ...DEFAULT_SCALE_SETTINGS, autoConnect: false })

    expect(loadScaleSettings().autoConnect).toBe(false)
  })
})
