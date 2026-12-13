export type ScaleProfile = 'auto' | 'essae' | 'numeric' | 'aandd'
export type ScaleUnit = 'g' | 'kg' | 'ct'
export type ScaleStatus = 'disconnected' | 'connecting' | 'connected' | 'error'
export type ScaleMode = 'continuous' | 'on-stable' | 'print'

export interface SerialConfig {
  baudRate: number
  dataBits: 7 | 8
  parity: 'none' | 'even' | 'odd'
  stopBits: 1 | 2
}

export interface ScaleReading {
  weightGrams: number
  unit: ScaleUnit
  stable: boolean
  explicitStability: boolean
  gross: boolean | null
  raw: string
  at: number
  overload?: boolean
}

export interface ScaleSettings extends SerialConfig {
  profile: ScaleProfile
  autoFill: boolean
  autoConnect: boolean
  settleMs: number
  minDeltaG: number
}

export interface ScaleTransportCallbacks {
  onFrame: (line: string) => void
  onStatus: (status: ScaleStatus, detail?: string) => void
}

export interface ScaleTransport {
  readonly kind: 'serial' | 'mock'
  setCallbacks(callbacks: ScaleTransportCallbacks): void
  canAutoConnect?(): Promise<boolean>
  connect(config: SerialConfig): Promise<void>
  disconnect(): Promise<void>
  probe(config: SerialConfig, durationMs: number): Promise<string[]>
  pressPrint?(): void
}

export const DEFAULT_SERIAL_CONFIG: SerialConfig = {
  baudRate: 9600,
  dataBits: 8,
  parity: 'none',
  stopBits: 1,
}

export const DEFAULT_SCALE_SETTINGS: ScaleSettings = {
  ...DEFAULT_SERIAL_CONFIG,
  profile: 'auto',
  autoFill: true,
  autoConnect: true,
  settleMs: 300,
  minDeltaG: 0.01,
}

export const BAUD_RATES = [1200, 2400, 4800, 9600, 19200] as const

export const SCALE_PROFILES: ScaleProfile[] = ['auto', 'essae', 'numeric', 'aandd']
