import { detectBaud } from './baudDetect'
import { createCaptureGateState, evaluateCapture, type CaptureGateState } from './capture'
import { parseScaleFrame } from './parse'
import { isWebSerialSecure, isWebSerialSupported, serialTransport } from './serial'
import {
  isDevBuild,
  isMockRequested,
  loadScaleSettings,
  saveScaleSettings,
  setMockRequested,
} from './settings'
import type {
  ScaleReading,
  ScaleSettings,
  ScaleStatus,
  ScaleTransport,
  SerialConfig,
} from './types'

const MAX_LOG_LINES = 80

export interface BaudDetectionState {
  config: SerialConfig
  index: number
  total: number
}

export interface ScaleStoreState {
  status: ScaleStatus
  error: string | null
  reading: ScaleReading | null
  captured: ScaleReading | null
  captureSeq: number
  paused: boolean
  settings: ScaleSettings
  rawLog: string[]
  mockAvailable: boolean
  mockEnabled: boolean
  busy: boolean
  detecting: BaudDetectionState | null
  supported: boolean
  secure: boolean
}

function initialState(): ScaleStoreState {
  const mockAvailable = isDevBuild()
  const settings = loadScaleSettings()
  return {
    status: 'disconnected',
    error: null,
    reading: null,
    captured: null,
    captureSeq: 0,
    paused: false,
    settings,
    rawLog: [],
    mockAvailable,
    mockEnabled: mockAvailable && isMockRequested(),
    busy: false,
    detecting: null,
    supported: isWebSerialSupported(),
    secure: isWebSerialSecure(),
  }
}

let state: ScaleStoreState = initialState()
const listeners = new Set<() => void>()
let transport: ScaleTransport | null = null
let gate: CaptureGateState = createCaptureGateState()
let autoConnectAttempted = false
let silentConnect = false

function emit(): void {
  for (const listener of listeners) listener()
}

function patch(partial: Partial<ScaleStoreState>): void {
  state = { ...state, ...partial }
  emit()
}

export function getScaleState(): ScaleStoreState {
  return state
}

export function subscribeScale(listener: () => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

function errorText(err: unknown): string {
  return err instanceof Error ? err.message : 'Scale operation failed.'
}

function serialConfig(settings: ScaleSettings): SerialConfig {
  return {
    baudRate: settings.baudRate,
    dataBits: settings.dataBits,
    parity: settings.parity,
    stopBits: settings.stopBits,
  }
}

async function resolveTransport(): Promise<ScaleTransport> {
  if (state.mockEnabled) {
    if (import.meta.env.DEV) {
      const module = await import('./mockTransport')
      return module.mockTransport
    }
  }
  return serialTransport
}

function handleStatus(status: ScaleStatus, detail?: string): void {
  if (status === 'error') {
    if (silentConnect) {
      patch({ status: 'disconnected', error: null })
      return
    }
    patch({
      status,
      error: detail ?? 'Scale connection error.',
      reading: null,
    })
    return
  }
  patch({
    status,
    error: null,
    ...(status === 'disconnected' ? { reading: null } : {}),
  })
}

function handleLine(line: string): void {
  const log = [...state.rawLog, line]
  if (log.length > MAX_LOG_LINES) log.splice(0, log.length - MAX_LOG_LINES)

  const reading = parseScaleFrame(line, state.settings.profile)
  if (!reading) {
    patch({ rawLog: log })
    return
  }

  const decision = evaluateCapture(gate, reading, reading.at, {
    settleMs: state.settings.settleMs,
    minDeltaG: state.settings.minDeltaG,
  })
  gate = decision.state

  patch({
    rawLog: log,
    reading,
    ...(decision.capture
      ? { captured: reading, captureSeq: state.captureSeq + 1 }
      : {}),
  })
}

export async function connectScale(options?: { silent?: boolean }): Promise<void> {
  if (state.busy) return
  silentConnect = options?.silent === true
  patch({ busy: true, error: null })
  try {
    const nextTransport = await resolveTransport()
    transport = nextTransport
    nextTransport.setCallbacks({ onFrame: handleLine, onStatus: handleStatus })
    gate = createCaptureGateState()
    patch({ rawLog: [], reading: null, captured: null })
    await nextTransport.connect(serialConfig(state.settings))
  } catch (err) {
    if (silentConnect) {
      patch({ status: 'disconnected', error: null, reading: null })
    } else {
      patch({ status: 'error', error: errorText(err) })
    }
  } finally {
    silentConnect = false
    patch({ busy: false })
  }
}

export async function autoConnectScale(): Promise<void> {
  if (autoConnectAttempted) return
  if (!state.settings.autoConnect) return
  if (state.busy || state.detecting) return
  if (state.status !== 'disconnected') return
  if (!state.mockEnabled && (!state.supported || !state.secure)) return

  autoConnectAttempted = true
  try {
    const nextTransport = await resolveTransport()
    if (nextTransport.canAutoConnect && !(await nextTransport.canAutoConnect())) return
    await connectScale({ silent: true })
  } catch {
    // Auto-connect is best effort; the manual Connect button stays available.
  }
}

export async function disconnectScale(): Promise<void> {
  try {
    if (transport) await transport.disconnect()
  } catch {
    // Already closed or unplugged.
  }
  patch({ status: 'disconnected', reading: null })
}

export function setScaleSettings(partial: Partial<ScaleSettings>): void {
  const next = { ...state.settings, ...partial }
  const serialChanged =
    next.baudRate !== state.settings.baudRate ||
    next.dataBits !== state.settings.dataBits ||
    next.parity !== state.settings.parity ||
    next.stopBits !== state.settings.stopBits
  const wasActive = state.status === 'connected' || state.status === 'connecting'

  saveScaleSettings(next)
  patch({ settings: next })

  if (serialChanged && wasActive) {
    void disconnectScale()
  }
}

export function toggleScalePause(): void {
  patch({ paused: !state.paused })
}

export function setScalePaused(paused: boolean): void {
  if (paused === state.paused) return
  patch({ paused })
}

export function useCurrentScaleReading(): void {
  const reading = state.reading
  if (!reading || reading.overload || reading.weightGrams <= 0) return
  gate = { ...gate, lastApplied: reading.weightGrams }
  patch({ captured: reading, captureSeq: state.captureSeq + 1 })
}

export function pressScalePrint(): void {
  transport?.pressPrint?.()
}

export async function detectScaleBaud(): Promise<number | null> {
  if (state.busy || state.detecting) return null

  patch({ detecting: { config: serialConfig(state.settings), index: 0, total: 0 }, error: null })
  try {
    if (state.status === 'connected' || state.status === 'connecting') {
      await disconnectScale()
    }
    const nextTransport = await resolveTransport()
    transport = nextTransport
    nextTransport.setCallbacks({ onFrame: handleLine, onStatus: handleStatus })

    const result = await detectBaud(
      (config, durationMs) => nextTransport.probe(config, durationMs),
      (config, index, total) => patch({ detecting: { config, index, total } })
    )

    if (!result) {
      patch({
        detecting: null,
        error:
          'No weight data found at any common baud rate. Check that the scale is in PC/continuous mode and the cable is connected.',
      })
      return null
    }

    const nextSettings: ScaleSettings = {
      ...state.settings,
      baudRate: result.config.baudRate,
      dataBits: result.config.dataBits,
      parity: result.config.parity,
      stopBits: result.config.stopBits,
    }
    saveScaleSettings(nextSettings)
    patch({ settings: nextSettings, detecting: null, error: null })
    await connectScale()
    return result.config.baudRate
  } catch (err) {
    patch({ detecting: null, error: errorText(err) })
    return null
  }
}

export function setScaleMockEnabled(enabled: boolean): void {
  if (!isDevBuild()) return
  void disconnectScale()
  setMockRequested(enabled)
  patch({
    mockEnabled: enabled,
    reading: null,
    captured: null,
    rawLog: [],
    error: null,
  })
}

export function resetScaleStoreForTests(): void {
  transport = null
  gate = createCaptureGateState()
  autoConnectAttempted = false
  silentConnect = false
  state = initialState()
  emit()
}
