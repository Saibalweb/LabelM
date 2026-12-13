import { createLineSplitter } from './parse'
import type {
  ScaleStatus,
  ScaleTransport,
  ScaleTransportCallbacks,
  SerialConfig,
} from './types'

function errorMessage(err: unknown): string {
  if (err instanceof DOMException) {
    if (err.name === 'InvalidStateError') {
      return 'The serial port is already open in another program or tab. Close it and try again.'
    }
    if (err.name === 'NotFoundError') return 'No serial port was selected.'
    if (err.name === 'NetworkError' || err.name === 'SecurityError') {
      return 'Could not open the serial port. Check the cable, the USB-serial adapter driver, and port permissions.'
    }
  }
  return err instanceof Error ? err.message : 'Serial connection failed.'
}

class SerialScaleTransport implements ScaleTransport {
  readonly kind = 'serial' as const

  private callbacks: ScaleTransportCallbacks = {
    onFrame: () => {},
    onStatus: () => {},
  }
  private port: SerialPort | null = null
  private reader: ReadableStreamDefaultReader<Uint8Array> | null = null
  private closing = false
  private connecting = false
  private unplugListenerAttached = false

  static isSupported(): boolean {
    return typeof navigator !== 'undefined' && !!navigator.serial
  }

  static isSecure(): boolean {
    return typeof window !== 'undefined' && window.isSecureContext
  }

  setCallbacks(callbacks: ScaleTransportCallbacks): void {
    this.callbacks = callbacks
  }

  async canAutoConnect(): Promise<boolean> {
    if (!navigator.serial || !window.isSecureContext) return false
    try {
      return (await navigator.serial.getPorts()).length > 0
    } catch {
      return false
    }
  }

  async connect(config: SerialConfig): Promise<void> {
    if (this.connecting) return
    if (this.port) await this.disconnect()

    this.connecting = true
    this.closing = false
    this.callbacks.onStatus('connecting')
    try {
      const port = await this.acquirePort()
      await port.open(config)
      this.port = port
      this.attachUnplugListener()
      this.callbacks.onStatus('connected')
      void this.readLoop(port)
    } catch (err) {
      this.port = null
      this.callbacks.onStatus('error', errorMessage(err))
      throw err
    } finally {
      this.connecting = false
    }
  }

  async disconnect(): Promise<void> {
    this.closing = true
    const reader = this.reader
    this.reader = null
    if (reader) {
      try {
        await reader.cancel()
      } catch {
        // Reader may already be closed by the device.
      }
      try {
        reader.releaseLock()
      } catch {
        // Lock may already be released by the read loop.
      }
    }
    const port = this.port
    this.port = null
    if (port) {
      try {
        await port.close()
      } catch {
        // Port may already be gone after an unplug.
      }
    }
    this.closing = false
    this.callbacks.onStatus('disconnected')
  }

  async probe(config: SerialConfig, durationMs: number): Promise<string[]> {
    const port = await this.acquirePort()
    const lines: string[] = []
    const splitter = createLineSplitter((line) => {
      if (lines.length < 200) lines.push(line)
    })
    await port.open(config)
    const reader = port.readable?.getReader() ?? null
    if (!reader) {
      await port.close()
      return lines
    }
    const decoder = new TextDecoder()
    const deadline = Date.now() + durationMs
    try {
      for (;;) {
        const remaining = deadline - Date.now()
        if (remaining <= 0) break
        let timer: ReturnType<typeof setTimeout> | null = null
        const timeout = new Promise<'timeout'>((resolve) => {
          timer = setTimeout(() => resolve('timeout'), remaining)
        })
        const result = await Promise.race([reader.read(), timeout])
        if (timer) clearTimeout(timer)
        if (result === 'timeout') break
        if (result.done) break
        if (result.value) splitter(decoder.decode(result.value, { stream: true }))
      }
    } finally {
      try {
        await reader.cancel()
      } catch {
        // ignore
      }
      try {
        reader.releaseLock()
      } catch {
        // ignore
      }
      try {
        await port.close()
      } catch {
        // ignore
      }
    }
    return lines
  }

  private async acquirePort(): Promise<SerialPort> {
    if (!navigator.serial) {
      throw new Error('Web Serial is not supported in this browser. Use Chrome or Edge on desktop.')
    }
    if (!window.isSecureContext) {
      throw new Error('Web Serial requires HTTPS (or localhost). Open the app over a secure connection.')
    }
    const granted = await navigator.serial.getPorts()
    if (granted.length > 0) return granted[0]
    return navigator.serial.requestPort()
  }

  private attachUnplugListener(): void {
    if (this.unplugListenerAttached || !navigator.serial) return
    navigator.serial.addEventListener('disconnect', this.handleUnplug as EventListener)
    this.unplugListenerAttached = true
  }

  private handleUnplug = (): void => {
    if (this.closing) return
    this.port = null
    const status: ScaleStatus = 'error'
    this.callbacks.onStatus(status, 'Scale unplugged. Reconnect when ready.')
  }

  private async readLoop(port: SerialPort): Promise<void> {
    if (!port.readable) {
      this.callbacks.onStatus('error', 'The serial port has no readable stream.')
      return
    }
    const reader = port.readable.getReader()
    this.reader = reader
    const splitter = createLineSplitter((line) => this.callbacks.onFrame(line))
    const decoder = new TextDecoder()
    try {
      for (;;) {
        const { value, done } = await reader.read()
        if (done) break
        if (value && value.length > 0) splitter(decoder.decode(value, { stream: true }))
      }
      if (!this.closing) {
        this.callbacks.onStatus('error', 'Scale disconnected. Check the cable and reconnect.')
      }
    } catch (err) {
      if (!this.closing) this.callbacks.onStatus('error', errorMessage(err))
    } finally {
      try {
        reader.releaseLock()
      } catch {
        // ignore
      }
      if (this.reader === reader) this.reader = null
      if (!this.closing) {
        if (this.port === port) this.port = null
        try {
          await port.close()
        } catch {
          // ignore
        }
      }
    }
  }
}

export const serialTransport = new SerialScaleTransport()
export const isWebSerialSupported = (): boolean => SerialScaleTransport.isSupported()
export const isWebSerialSecure = (): boolean => SerialScaleTransport.isSecure()
