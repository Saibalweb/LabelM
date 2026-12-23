import { describe, expect, it } from 'vitest'
import {
  createCaptureGateState,
  evaluateCapture,
  type CaptureGateState,
  type CaptureGateOptions,
} from '../capture'
import type { ScaleReading } from '../types'

const OPTIONS: CaptureGateOptions = { settleMs: 300, minDeltaG: 0.01 }

function reading(
  weightGrams: number,
  stable = true,
  explicitStability = true,
  overload = false
): ScaleReading {
  return {
    weightGrams,
    unit: 'g',
    stable,
    explicitStability,
    gross: null,
    raw: `${weightGrams}`,
    at: 0,
    overload,
  }
}

function feed(
  state: CaptureGateState,
  readingAt: ScaleReading,
  now: number
): { state: CaptureGateState; capture: boolean } {
  const decision = evaluateCapture(state, readingAt, now, OPTIONS)
  return { state: decision.state, capture: decision.capture }
}

describe('evaluateCapture', () => {
  it('captures the first stable frame after an idle period (print / send-on-stable)', () => {
    const result = feed(createCaptureGateState(), reading(18.1), 1000)
    expect(result.capture).toBe(true)
  })

  it('debounces stable frames inside a continuous stream', () => {
    let state = createCaptureGateState()
    let result = feed(state, reading(18.1, false), 900)
    state = result.state
    expect(result.capture).toBe(false)

    result = feed(state, reading(18.1), 1000)
    state = result.state
    expect(result.capture).toBe(false)

    result = feed(state, reading(18.1), 1299)
    state = result.state
    expect(result.capture).toBe(false)

    result = feed(state, reading(18.1), 1300)
    expect(result.capture).toBe(true)
  })

  it('captures a stable frame immediately when it arrives after a gap', () => {
    let state = feed(createCaptureGateState(), reading(18.1, false), 0).state
    const result = feed(state, reading(18.1), 500)
    expect(result.capture).toBe(true)
  })

  it('never captures when the scale reports unstable', () => {
    let state = createCaptureGateState()
    let captured = false
    for (const now of [0, 250, 500, 2000, 5000]) {
      const result = feed(state, reading(18.1, false), now)
      state = result.state
      captured = captured || result.capture
    }
    expect(captured).toBe(false)
  })

  it('suppresses the same stable value after capture', () => {
    let state = createCaptureGateState()
    state = feed(state, reading(18.1), 0).state
    state = feed(state, reading(18.1), 300).state
    state = feed(state, reading(18.1), 1000).state
    state = feed(state, reading(18.1), 5000).state

    const result = feed(state, reading(18.1), 5300)
    expect(result.capture).toBe(false)
  })

  it('captures a new weight after the value settles again', () => {
    let state = createCaptureGateState()
    state = feed(state, reading(18.1), 0).state
    state = feed(state, reading(18.1), 300).state

    let result = feed(state, reading(22.35), 400)
    state = result.state
    expect(result.capture).toBe(false)

    result = feed(state, reading(22.35), 700)
    expect(result.capture).toBe(true)
  })

  it('resets after the scale returns to zero so the same weight can be captured again', () => {
    let state = createCaptureGateState()
    state = feed(state, reading(18.1), 0).state
    state = feed(state, reading(18.1), 300).state

    state = feed(state, reading(0), 400).state
    state = feed(state, reading(18.1), 500).state
    const result = feed(state, reading(18.1), 800)
    expect(result.capture).toBe(true)
  })

  it('infers stability for continuous frames without an ST/US flag', () => {
    let state = createCaptureGateState()
    let result = feed(state, reading(85.12, false, false), 0)
    state = result.state
    expect(result.capture).toBe(false)

    result = feed(state, reading(85.12, false, false), 200)
    state = result.state
    expect(result.capture).toBe(false)

    result = feed(state, reading(85.12, false, false), 300)
    expect(result.capture).toBe(true)
  })

  it('re-arms the inferred stability timer when the value changes', () => {
    let state = createCaptureGateState()
    state = feed(state, reading(85.12, false, false), 0).state
    state = feed(state, reading(85.13, false, false), 200).state

    let result = feed(state, reading(85.13, false, false), 400)
    state = result.state
    expect(result.capture).toBe(false)

    result = feed(state, reading(85.13, false, false), 500)
    expect(result.capture).toBe(true)
  })

  it('captures a single numeric frame after an idle gap (print-style)', () => {
    let state = feed(createCaptureGateState(), reading(85.12, false, false), 0).state
    const result = feed(state, reading(85.12, false, false), 2000)
    expect(result.capture).toBe(true)
  })

  it('never captures overload frames', () => {
    const result = feed(createCaptureGateState(), reading(0, false, true, true), 10_000)
    expect(result.capture).toBe(false)
  })
})
