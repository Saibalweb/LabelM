import { parseScaleFrame } from './parse'
import type { SerialConfig } from './types'

export const BAUD_CANDIDATES: SerialConfig[] = [
  { baudRate: 9600, dataBits: 8, parity: 'none', stopBits: 1 },
  { baudRate: 4800, dataBits: 8, parity: 'none', stopBits: 1 },
  { baudRate: 2400, dataBits: 8, parity: 'none', stopBits: 1 },
  { baudRate: 19200, dataBits: 8, parity: 'none', stopBits: 1 },
  { baudRate: 1200, dataBits: 8, parity: 'none', stopBits: 1 },
  { baudRate: 2400, dataBits: 7, parity: 'even', stopBits: 1 },
]

export const BAUD_PROBE_MS = 1200

export interface BaudScanResult {
  config: SerialConfig
  line: string
}

export function isValidScaleLine(line: string): boolean {
  return parseScaleFrame(line, 'auto') != null
}

/**
 * Tries the common serial configurations in order (9600 first) and returns the
 * first one that produced at least one valid weight frame.
 */
export async function detectBaud(
  probe: (config: SerialConfig, durationMs: number) => Promise<string[]>,
  onProgress?: (config: SerialConfig, index: number, total: number) => void
): Promise<BaudScanResult | null> {
  for (let index = 0; index < BAUD_CANDIDATES.length; index += 1) {
    const config = BAUD_CANDIDATES[index]
    onProgress?.(config, index, BAUD_CANDIDATES.length)
    try {
      const lines = await probe(config, BAUD_PROBE_MS)
      const hit = lines.find(isValidScaleLine)
      if (hit) return { config, line: hit }
    } catch {
      // Port busy or transient failure — move to the next candidate.
    }
  }
  return null
}
