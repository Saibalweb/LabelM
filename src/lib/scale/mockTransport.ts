import type {
  ScaleMode,
  ScaleProfile,
  ScaleTransport,
  ScaleTransportCallbacks,
  SerialConfig,
} from './types'

const SETTLE_STEP_MS = 80
const DEFAULT_SETTLE_MS = 800
const STREAM_INTERVAL_MS = 100

export interface SimulatorState {
  mode: ScaleMode
  profile: Exclude<ScaleProfile, 'auto'>
  baudRate: number
  target: number
  live: number
  stable: boolean
  overload: boolean
  settling: boolean
}

export function formatSimulatedFrame(
  profile: Exclude<ScaleProfile, 'auto'>,
  grams: number,
  stable: boolean,
  overload = false
): string {
  if (overload) return 'OL'
  const sign = grams < 0 ? '-' : '+'
  const magnitude = Math.abs(grams).toFixed(2).padStart(8, '0')
  const value = `${sign}${magnitude} g`
  switch (profile) {
    case 'essae':
      return `${stable ? 'ST' : 'US'},GS,${value}`
    case 'aandd':
      return `${stable ? 'ST' : 'US'},${value}`
    case 'numeric':
      return value
  }
}

function round2(value: number): number {
  return Math.round(value * 100) / 100
}

export class ScaleSimulator {
  private state: SimulatorState = {
    mode: 'continuous',
    profile: 'essae',
    baudRate: 9600,
    target: 0,
    live: 0,
    stable: true,
    overload: false,
    settling: false,
  }
  private listeners = new Set<() => void>()
  private sink: ((line: string) => void) | null = null
  private rampTimer: ReturnType<typeof setInterval> | null = null
  private streamTimer: ReturnType<typeof setInterval> | null = null

  getState = (): SimulatorState => this.state

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener)
    return () => {
      this.listeners.delete(listener)
    }
  }

  attach(sink: (line: string) => void): void {
    this.sink = sink
    this.stopStream()
    if (this.state.mode === 'continuous') {
      this.streamTimer = setInterval(() => this.emitFrame(), STREAM_INTERVAL_MS)
      this.emitFrame()
    }
  }

  detach(): void {
    this.sink = null
    this.stopStream()
  }

  setMode(mode: ScaleMode): void {
    if (mode === this.state.mode) return
    this.update({ mode })
    this.stopStream()
    if (this.sink && mode === 'continuous') {
      this.streamTimer = setInterval(() => this.emitFrame(), STREAM_INTERVAL_MS)
      this.emitFrame()
    }
  }

  setProfile(profile: Exclude<ScaleProfile, 'auto'>): void {
    this.update({ profile })
  }

  setBaudRate(baudRate: number): void {
    this.update({ baudRate })
  }

  place(weight: number): void {
    this.stopRamp()
    const target = Math.max(0, round2(weight))
    const start = this.state.live
    const delta = target - start
    this.update({
      target,
      overload: false,
      stable: false,
      settling: Math.abs(delta) >= 0.005,
    })
    if (Math.abs(delta) < 0.005) {
      this.finishSettle(target)
      return
    }
    const steps = Math.max(1, Math.round(DEFAULT_SETTLE_MS / SETTLE_STEP_MS))
    let step = 0
    this.rampTimer = setInterval(() => {
      step += 1
      const progress = Math.min(1, step / steps)
      const live = round2(start + delta * progress)
      const stable = progress >= 1
      this.update({ live, stable, settling: !stable })
      if (stable) {
        this.stopRamp()
        this.finishSettle(target)
      }
    }, SETTLE_STEP_MS)
  }

  remove(): void {
    this.place(0)
  }

  pressPrint(): void {
    this.emitFrame()
  }

  setOverload(on: boolean): void {
    if (on) {
      this.stopRamp()
      this.update({ overload: true, stable: false, settling: false })
      if (this.state.mode !== 'print') this.emitFrame()
    } else {
      this.update({ overload: false })
      this.place(this.state.target)
    }
  }

  sampleFrame(): string {
    return formatSimulatedFrame(
      this.state.profile,
      this.state.live,
      this.state.stable,
      this.state.overload
    )
  }

  private finishSettle(target: number): void {
    this.update({ live: target, stable: true, settling: false })
    if (this.state.mode === 'on-stable') this.emitFrame()
  }

  private emitFrame(): void {
    if (!this.sink) return
    this.sink(this.sampleFrame())
  }

  private stopRamp(): void {
    if (this.rampTimer) {
      clearInterval(this.rampTimer)
      this.rampTimer = null
    }
  }

  private stopStream(): void {
    if (this.streamTimer) {
      clearInterval(this.streamTimer)
      this.streamTimer = null
    }
  }

  private update(patch: Partial<SimulatorState>): void {
    this.state = { ...this.state, ...patch }
    for (const listener of this.listeners) listener()
  }
}

export class MockScaleTransport implements ScaleTransport {
  readonly kind = 'mock' as const

  private callbacks: ScaleTransportCallbacks = {
    onFrame: () => {},
    onStatus: () => {},
  }
  private connected = false
  private readonly simulator: ScaleSimulator

  constructor(simulator: ScaleSimulator) {
    this.simulator = simulator
  }

  setCallbacks(callbacks: ScaleTransportCallbacks): void {
    this.callbacks = callbacks
  }

  async canAutoConnect(): Promise<boolean> {
    return true
  }

  async connect(config: SerialConfig): Promise<void> {
    if (this.connected) await this.disconnect()
    this.callbacks.onStatus('connecting')
    this.connected = true
    const device = this.simulator.getState()
    const matches =
      config.baudRate === device.baudRate &&
      config.dataBits === 8 &&
      config.parity === 'none' &&
      config.stopBits === 1
    if (matches) {
      this.simulator.attach((line) => this.callbacks.onFrame(line))
    }
    this.callbacks.onStatus('connected')
  }

  async disconnect(): Promise<void> {
    this.simulator.detach()
    this.connected = false
    this.callbacks.onStatus('disconnected')
  }

  async probe(config: SerialConfig, _durationMs?: number): Promise<string[]> {
    const device = this.simulator.getState()
    const matches =
      config.baudRate === device.baudRate &&
      config.dataBits === 8 &&
      config.parity === 'none' &&
      config.stopBits === 1
    if (!matches) return []
    return [this.simulator.sampleFrame(), this.simulator.sampleFrame(), this.simulator.sampleFrame()]
  }

  pressPrint(): void {
    this.simulator.pressPrint()
  }
}

export const scaleSimulator = new ScaleSimulator()
export const mockTransport = new MockScaleTransport(scaleSimulator)
