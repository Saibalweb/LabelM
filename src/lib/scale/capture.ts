import type { ScaleReading } from './types'

export interface CaptureGateOptions {
  settleMs: number
  minDeltaG: number
}

export interface CaptureGateState {
  lastValue: number | null
  lastAt: number | null
  stableSince: number | null
  lastApplied: number | null
}

export interface CaptureDecision {
  capture: boolean
  state: CaptureGateState
}

export function createCaptureGateState(): CaptureGateState {
  return { lastValue: null, lastAt: null, stableSince: null, lastApplied: null }
}

/**
 * Decides when a live scale reading may be written into the weight field.
 *
 * Rules (confirmed in the plan):
 * - stable reading: explicit ST flag is trusted; for continuous bursts the
 *   stability must be sustained for settleMs (300 ms default)
 * - single/sparse frames (send-on-stable, PRINT modes) capture immediately
 * - value must have changed by at least minDeltaG since the last capture
 * - weight greater than zero (return-to-zero resets the gate)
 * - overload frames never capture
 * - frames without an ST/US flag (numeric-only profiles) need either the same
 *   value repeated for settleMs or an idle gap (print-style single frame)
 */
export function evaluateCapture(
  state: CaptureGateState,
  reading: ScaleReading,
  now: number,
  options: CaptureGateOptions
): CaptureDecision {
  if (reading.overload) {
    return {
      capture: false,
      state: { ...state, lastAt: now, stableSince: null },
    }
  }

  if (reading.weightGrams <= 0) {
    return {
      capture: false,
      state: {
        lastValue: reading.weightGrams,
        lastAt: now,
        stableSince: null,
        lastApplied: null,
      },
    }
  }

  const tolerance = Math.max(options.minDeltaG / 2, 0.0005)
  const changed =
    state.lastValue == null || Math.abs(reading.weightGrams - state.lastValue) >= tolerance

  const hasPrevious = state.lastAt != null
  const gap = hasPrevious ? now - (state.lastAt as number) : Number.POSITIVE_INFINITY
  const explicitIdleThreshold = options.settleMs
  const inferredIdleThreshold = Math.max(options.settleMs * 5, 1500)
  const immediate = reading.explicitStability
    ? !hasPrevious || gap >= explicitIdleThreshold
    : hasPrevious && gap >= inferredIdleThreshold

  let stableSince = state.stableSince
  if (reading.explicitStability) {
    if (!reading.stable) {
      stableSince = null
    } else if (immediate) {
      stableSince = now - options.settleMs
    } else {
      stableSince = changed ? now : (stableSince ?? now)
    }
  } else {
    stableSince = immediate ? now - options.settleMs : changed ? now : (stableSince ?? now)
  }

  const stableFor = stableSince == null ? 0 : now - stableSince
  const stable = stableSince != null && stableFor >= options.settleMs
  const changedSinceApplied =
    state.lastApplied == null ||
    Math.abs(reading.weightGrams - state.lastApplied) >= options.minDeltaG

  const capture = stable && changedSinceApplied

  return {
    capture,
    state: {
      lastValue: reading.weightGrams,
      lastAt: now,
      stableSince,
      lastApplied: capture ? reading.weightGrams : state.lastApplied,
    },
  }
}
