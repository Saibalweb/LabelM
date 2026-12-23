import type { ScaleProfile, ScaleReading, ScaleUnit } from './types'

const UNIT_FACTOR: Record<ScaleUnit, number> = { g: 1, kg: 1000, ct: 0.2 }

const ESSAE_PATTERN =
  /^(ST|US)\s*,\s*(GS|NT)\s*,\s*([+-]?\s*\d+(?:[.,]\d+)?)\s*(kg|g|ct)?$/i
const AANDD_PATTERN = /^(ST|US)\s*,\s*([+-]?\s*\d+(?:[.,]\d+)?)\s*(kg|g|ct)?$/i
const NUMERIC_PATTERN = /^([+-]?\s*\d+(?:[.,]\d+)?)\s*(kg|g|ct)?$/i
const OVERLOAD_PATTERN = /^(OL|O-?L|OFL|U-?L|E|ERR|E-?R(?:ROR)?|-{3,}|\?{3,})$/i

function toGrams(rawValue: string, unit: ScaleUnit): number {
  const normalized = rawValue.replace(/\s+/g, '').replace(',', '.')
  const value = Number.parseFloat(normalized)
  if (!Number.isFinite(value)) return Number.NaN
  const grams = value * UNIT_FACTOR[unit]
  return Math.round(grams * 1000) / 1000
}

function makeReading(
  raw: string,
  weight: number,
  unit: ScaleUnit,
  stable: boolean,
  explicitStability: boolean,
  gross: boolean | null
): ScaleReading {
  return {
    weightGrams: weight,
    unit,
    stable,
    explicitStability,
    gross,
    raw,
    at: Date.now(),
  }
}

export function isOverloadFrame(line: string): boolean {
  return OVERLOAD_PATTERN.test(line.trim())
}

function parseEssae(line: string): ScaleReading | null {
  const match = ESSAE_PATTERN.exec(line)
  if (!match) return null
  const unit = (match[4]?.toLowerCase() ?? 'g') as ScaleUnit
  const weight = toGrams(match[3] ?? '', unit)
  if (!Number.isFinite(weight)) return null
  return makeReading(line, weight, unit, match[1]?.toUpperCase() === 'ST', true, match[2]?.toUpperCase() === 'GS')
}

function parseAandD(line: string): ScaleReading | null {
  const match = AANDD_PATTERN.exec(line)
  if (!match) return null
  const unit = (match[3]?.toLowerCase() ?? 'g') as ScaleUnit
  const weight = toGrams(match[2] ?? '', unit)
  if (!Number.isFinite(weight)) return null
  return makeReading(line, weight, unit, match[1]?.toUpperCase() === 'ST', true, null)
}

function parseNumeric(line: string): ScaleReading | null {
  const match = NUMERIC_PATTERN.exec(line)
  if (!match) return null
  const unit = (match[2]?.toLowerCase() ?? 'g') as ScaleUnit
  const weight = toGrams(match[1] ?? '', unit)
  if (!Number.isFinite(weight)) return null
  return makeReading(line, weight, unit, false, false, null)
}

const PROFILE_PARSERS: Record<Exclude<ScaleProfile, 'auto'>, (line: string) => ScaleReading | null> = {
  essae: parseEssae,
  aandd: parseAandD,
  numeric: parseNumeric,
}

const AUTO_ORDER: Exclude<ScaleProfile, 'auto'>[] = ['essae', 'aandd', 'numeric']

export function parseScaleFrame(line: string, profile: ScaleProfile = 'auto'): ScaleReading | null {
  const trimmed = line.trim()
  if (!trimmed) return null

  if (isOverloadFrame(trimmed)) {
    return {
      weightGrams: 0,
      unit: 'g',
      stable: false,
      explicitStability: true,
      gross: null,
      raw: trimmed,
      at: Date.now(),
      overload: true,
    }
  }

  if (profile !== 'auto') {
    return PROFILE_PARSERS[profile](trimmed)
  }

  for (const candidate of AUTO_ORDER) {
    const reading = PROFILE_PARSERS[candidate](trimmed)
    if (reading) return reading
  }
  return null
}

export function createLineSplitter(emit: (line: string) => void): (chunk: string) => void {
  let buffer = ''
  return (chunk: string) => {
    buffer += chunk
    const parts = buffer.split(/\r\n|\n|\r/)
    buffer = parts.pop() ?? ''
    for (const part of parts) {
      const line = part.trim()
      if (line) emit(line)
    }
  }
}
