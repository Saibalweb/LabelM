import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  formatSimulatedFrame,
  MockScaleTransport,
  ScaleSimulator,
} from '../mockTransport'
import { parseScaleFrame } from '../parse'
import type { ScaleTransportCallbacks } from '../types'

afterEach(() => {
  vi.useRealTimers()
})

function callbacks(): {
  callbacks: ScaleTransportCallbacks
  frames: string[]
  statuses: string[]
} {
  const frames: string[] = []
  const statuses: string[] = []
  return {
    frames,
    statuses,
    callbacks: {
      onFrame: (line) => frames.push(line),
      onStatus: (status) => statuses.push(status),
    },
  }
}

describe('formatSimulatedFrame', () => {
  it.each(['essae', 'aandd', 'numeric'] as const)(
    'produces %s frames that the parser accepts',
    (profile) => {
      const frame = formatSimulatedFrame(profile, 18.1, true)
      const parsed = parseScaleFrame(frame, profile)
      expect(parsed?.weightGrams).toBe(18.1)
      if (profile === 'numeric') {
        expect(parsed?.explicitStability).toBe(false)
      } else {
        expect(parsed?.stable).toBe(true)
      }
    }
  )

  it('marks unstable frames with US when the profile supports it', () => {
    expect(formatSimulatedFrame('essae', 18.1, false)).toMatch(/^US/)
    expect(formatSimulatedFrame('numeric', 18.1, false)).not.toMatch(/^US/)
  })

  it('emits OL for overload', () => {
    expect(formatSimulatedFrame('essae', 0, false, true)).toBe('OL')
  })
})

describe('ScaleSimulator modes', () => {
  it('continuous mode streams frames at the display rate', () => {
    vi.useFakeTimers()
    const simulator = new ScaleSimulator()
    const frames: string[] = []
    simulator.attach((line) => frames.push(line))

    expect(frames).toHaveLength(1)
    vi.advanceTimersByTime(350)
    expect(frames).toHaveLength(4)

    simulator.detach()
  })

  it('on-stable mode emits only after the weight settles', () => {
    vi.useFakeTimers()
    const simulator = new ScaleSimulator()
    simulator.setMode('on-stable')
    const frames: string[] = []
    simulator.attach((line) => frames.push(line))

    expect(frames).toHaveLength(0)
    simulator.place(5)
    vi.advanceTimersByTime(1000)

    expect(frames).toHaveLength(1)
    expect(parseScaleFrame(frames[0])?.weightGrams).toBe(5)
  })

  it('print mode emits only when PRINT is pressed', () => {
    vi.useFakeTimers()
    const simulator = new ScaleSimulator()
    simulator.setMode('print')
    const frames: string[] = []
    simulator.attach((line) => frames.push(line))

    simulator.place(10)
    vi.advanceTimersByTime(1000)
    expect(frames).toHaveLength(0)

    simulator.pressPrint()
    expect(frames).toHaveLength(1)
    expect(parseScaleFrame(frames[0])?.weightGrams).toBe(10)
  })

  it('emits OL when overloaded', () => {
    vi.useFakeTimers()
    const simulator = new ScaleSimulator()
    const frames: string[] = []
    simulator.attach((line) => frames.push(line))

    simulator.setOverload(true)
    expect(frames).toContain('OL')

    simulator.detach()
  })
})

describe('MockScaleTransport', () => {
  it('emits frames when the configured baud matches the simulated device', async () => {
    vi.useFakeTimers()
    const simulator = new ScaleSimulator()
    simulator.setBaudRate(9600)
    const transport = new MockScaleTransport(simulator)
    const { callbacks: handlers, frames, statuses } = callbacks()
    transport.setCallbacks(handlers)

    await transport.connect({ baudRate: 9600, dataBits: 8, parity: 'none', stopBits: 1 })
    expect(statuses).toEqual(['connecting', 'connected'])
    expect(frames.length).toBeGreaterThan(0)

    await transport.disconnect()
    expect(statuses.at(-1)).toBe('disconnected')
  })

  it('stays silent when the configured baud does not match', async () => {
    vi.useFakeTimers()
    const simulator = new ScaleSimulator()
    simulator.setBaudRate(4800)
    const transport = new MockScaleTransport(simulator)
    const { callbacks: handlers, frames } = callbacks()
    transport.setCallbacks(handlers)

    await transport.connect({ baudRate: 9600, dataBits: 8, parity: 'none', stopBits: 1 })
    vi.advanceTimersByTime(500)
    expect(frames).toHaveLength(0)

    await transport.disconnect()
  })

  it('probe returns frames only for the simulated baud', async () => {
    const simulator = new ScaleSimulator()
    simulator.setBaudRate(4800)
    const transport = new MockScaleTransport(simulator)

    await expect(
      transport.probe({ baudRate: 9600, dataBits: 8, parity: 'none', stopBits: 1 }, 1200)
    ).resolves.toEqual([])
    await expect(
      transport.probe({ baudRate: 4800, dataBits: 8, parity: 'none', stopBits: 1 }, 1200)
    ).resolves.toHaveLength(3)
  })
})
