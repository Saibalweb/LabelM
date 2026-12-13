import { describe, expect, it } from 'vitest'
import { createLineSplitter, isOverloadFrame, parseScaleFrame } from '../parse'

describe('parseScaleFrame', () => {
  it('parses Essae / GEC stable gross frames', () => {
    const reading = parseScaleFrame('ST,GS,+00018.10 g')
    expect(reading).toMatchObject({
      weightGrams: 18.1,
      unit: 'g',
      stable: true,
      explicitStability: true,
      gross: true,
    })
  })

  it('parses unstable net frames', () => {
    const reading = parseScaleFrame('US,NT,-00002.35 g')
    expect(reading).toMatchObject({
      weightGrams: -2.35,
      stable: false,
      gross: false,
    })
  })

  it('parses Contech numeric frames', () => {
    const reading = parseScaleFrame('+000085.12 g')
    expect(reading).toMatchObject({
      weightGrams: 85.12,
      stable: false,
      explicitStability: false,
    })
  })

  it('parses A&D frames with and without units', () => {
    expect(parseScaleFrame('ST,+00123.45 g')).toMatchObject({
      weightGrams: 123.45,
      stable: true,
      explicitStability: true,
    })
    expect(parseScaleFrame('US,-12.5')).toMatchObject({ weightGrams: -12.5, stable: false })
  })

  it('converts kg and carat to grams', () => {
    expect(parseScaleFrame('ST,GS,+001.234 kg')?.weightGrams).toBe(1234)
    expect(parseScaleFrame('ST,NT,+25.00 ct')?.weightGrams).toBe(5)
  })

  it('detects overload frames', () => {
    expect(isOverloadFrame('OL')).toBe(true)
    expect(parseScaleFrame('OL')?.overload).toBe(true)
    expect(parseScaleFrame('----')?.overload).toBe(true)
    expect(parseScaleFrame('18.10 g')?.overload).toBeUndefined()
  })

  it('rejects garbage and empty lines', () => {
    expect(parseScaleFrame('')).toBeNull()
    expect(parseScaleFrame('garbage')).toBeNull()
    expect(parseScaleFrame('CONNECT ERROR')).toBeNull()
  })

  it('respects an explicit profile', () => {
    expect(parseScaleFrame('ST,+12.5 g', 'numeric')).toBeNull()
    expect(parseScaleFrame('ST,+12.5 g', 'aandd')?.weightGrams).toBe(12.5)
  })

  it('auto profile picks the most specific parser', () => {
    const reading = parseScaleFrame('ST,GS,+00018.10 g', 'auto')
    expect(reading?.gross).toBe(true)
    expect(reading?.explicitStability).toBe(true)
  })
})

describe('createLineSplitter', () => {
  it('emits complete lines and keeps partial chunks buffered', () => {
    const lines: string[] = []
    const split = createLineSplitter((line) => lines.push(line))

    split('ST,GS,+18.1')
    expect(lines).toEqual([])

    split('0 g\r\nUS,NT,+0')
    expect(lines).toEqual(['ST,GS,+18.10 g'])

    split('0.00 g\n')
    expect(lines).toEqual(['ST,GS,+18.10 g', 'US,NT,+00.00 g'])
  })

  it('ignores empty lines', () => {
    const lines: string[] = []
    const split = createLineSplitter((line) => lines.push(line))
    split('\r\n\n\r')
    expect(lines).toEqual([])
  })
})
