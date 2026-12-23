import { describe, expect, it, vi } from 'vitest'
import { detectBaud } from '../baudDetect'

describe('detectBaud', () => {
  it('returns the first baud rate that produces a valid frame', async () => {
    const seen: number[] = []
    const result = await detectBaud(async (config) => {
      seen.push(config.baudRate)
      return config.baudRate === 2400 ? ['ST,GS,+00018.10 g'] : []
    })

    expect(seen).toEqual([9600, 4800, 2400])
    expect(result?.config.baudRate).toBe(2400)
    expect(result?.line).toBe('ST,GS,+00018.10 g')
  })

  it('ignores garbage lines and keeps scanning', async () => {
    const result = await detectBaud(async (config) => {
      if (config.baudRate === 9600) return ['\u0000\u0001garbage']
      if (config.baudRate === 4800) return ['+000085.12 g']
      return []
    })

    expect(result?.config.baudRate).toBe(4800)
  })

  it('returns null when no baud rate yields valid frames', async () => {
    const result = await detectBaud(async () => [])
    expect(result).toBeNull()
  })

  it('keeps scanning when a probe throws', async () => {
    const probe = vi.fn(async (config: { baudRate: number }) => {
      if (config.baudRate === 9600) throw new Error('port busy')
      return ['ST,+00018.10 g']
    })
    const result = await detectBaud(probe)
    expect(result?.config.baudRate).toBe(4800)
  })

  it('reports progress for every attempt', async () => {
    const progress: number[] = []
    await detectBaud(
      async () => [],
      (config) => progress.push(config.baudRate)
    )
    expect(progress[0]).toBe(9600)
    expect(progress.length).toBeGreaterThan(1)
  })
})
