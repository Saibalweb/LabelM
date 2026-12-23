import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { scaleSimulator } from '../mockTransport'
import {
  autoConnectScale,
  connectScale,
  detectScaleBaud,
  disconnectScale,
  getScaleState,
  resetScaleStoreForTests,
  setScaleMockEnabled,
  setScaleSettings,
} from '../store'

beforeEach(() => {
  vi.useFakeTimers()
  window.localStorage.clear()
  resetScaleStoreForTests()
  setScaleMockEnabled(true)
  scaleSimulator.setMode('continuous')
  scaleSimulator.setBaudRate(9600)
  scaleSimulator.setProfile('essae')
})

afterEach(async () => {
  scaleSimulator.detach()
  await disconnectScale()
  vi.useRealTimers()
  window.localStorage.clear()
})

describe('scale store with the simulator', () => {
  it('auto-captures a stable simulated reading', async () => {
    await connectScale()
    expect(getScaleState().status).toBe('connected')

    scaleSimulator.place(18.1)
    await vi.advanceTimersByTimeAsync(2000)

    expect(getScaleState().captured?.weightGrams).toBe(18.1)
  })

  it('captures the same weight again after returning to zero', async () => {
    await connectScale()

    scaleSimulator.place(18.1)
    await vi.advanceTimersByTimeAsync(2000)
    const firstSeq = getScaleState().captureSeq
    expect(firstSeq).toBeGreaterThan(0)

    scaleSimulator.remove()
    await vi.advanceTimersByTimeAsync(2000)

    scaleSimulator.place(18.1)
    await vi.advanceTimersByTimeAsync(2000)

    expect(getScaleState().captureSeq).toBeGreaterThan(firstSeq)
    expect(getScaleState().captured?.weightGrams).toBe(18.1)
  })

  it('captures a single on-stable frame', async () => {
    scaleSimulator.setMode('on-stable')
    await connectScale()

    scaleSimulator.place(7.5)
    await vi.advanceTimersByTimeAsync(1200)

    expect(getScaleState().captured?.weightGrams).toBe(7.5)
  })

  it('captures a PRINT-mode frame immediately', async () => {
    scaleSimulator.setMode('print')
    await connectScale()
    scaleSimulator.place(10)
    await vi.advanceTimersByTimeAsync(1200)

    expect(getScaleState().captured).toBeNull()

    scaleSimulator.pressPrint()
    expect(getScaleState().captured?.weightGrams).toBe(10)
  })

  it('detects the simulated baud and connects at that rate', async () => {
    scaleSimulator.setBaudRate(4800)

    const baud = await detectScaleBaud()

    expect(baud).toBe(4800)
    expect(getScaleState().settings.baudRate).toBe(4800)
    expect(getScaleState().status).toBe('connected')

    await vi.advanceTimersByTimeAsync(500)
    expect(getScaleState().reading).not.toBeNull()
  })
})

describe('scale auto-connect', () => {
  it('connects automatically when enabled and a mock scale is available', async () => {
    await autoConnectScale()

    expect(getScaleState().status).toBe('connected')
  })

  it('does not auto-connect when disabled in settings', async () => {
    setScaleSettings({ autoConnect: false })

    await autoConnectScale()

    expect(getScaleState().status).toBe('disconnected')
  })

  it('attempts auto-connect only once per session', async () => {
    await autoConnectScale()
    expect(getScaleState().status).toBe('connected')

    await disconnectScale()
    await autoConnectScale()

    expect(getScaleState().status).toBe('disconnected')
  })
})
