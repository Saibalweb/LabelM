import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  barcodePngDataUrl,
  barcodeSvgMarkup,
  isValidBarcodeValue,
} from '@/lib/barcode'

afterEach(() => {
  vi.restoreAllMocks()
})

describe('isValidBarcodeValue', () => {
  it('accepts serials, future year formats and slash formats', () => {
    expect(isValidBarcodeValue('LBL-0127')).toBe(true)
    expect(isValidBarcodeValue('LBL-2026-0001')).toBe(true)
    expect(isValidBarcodeValue('INV/2627/0001')).toBe(true)
  })

  it('rejects empty, control characters and overlong values', () => {
    expect(isValidBarcodeValue('')).toBe(false)
    expect(isValidBarcodeValue('LBL\n0127')).toBe(false)
    expect(isValidBarcodeValue('L'.repeat(49))).toBe(false)
  })
})

describe('barcodeSvgMarkup', () => {
  it('renders a responsive Code 128 SVG', () => {
    const markup = barcodeSvgMarkup('LBL-2026-0001')

    expect(markup).not.toBeNull()
    expect(markup).toContain('<svg')
    expect(markup).toContain('viewBox=')
    expect(markup).toContain('<rect')
    expect(markup).toContain('preserveAspectRatio="xMidYMid meet"')
    expect(markup).not.toMatch(/<svg[^>]*\swidth="\d/)
    expect(markup).not.toMatch(/<svg[^>]*\sheight="\d/)
  })

  it('returns null for an invalid value', () => {
    expect(barcodeSvgMarkup('')).toBeNull()
    expect(barcodeSvgMarkup('LBL 0127\n')).toBeNull()
  })
})

describe('barcodePngDataUrl', () => {
  it('returns a PNG data URL with dimensions', () => {
    const context = {
      save: vi.fn(),
      restore: vi.fn(),
      translate: vi.fn(),
      clearRect: vi.fn(),
      fillRect: vi.fn(),
      fillText: vi.fn(),
      measureText: vi.fn(() => ({ width: 10 })),
    }
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(
      context as unknown as CanvasRenderingContext2D
    )
    vi.spyOn(HTMLCanvasElement.prototype, 'toDataURL').mockReturnValue(
      'data:image/png;base64,abc'
    )

    const result = barcodePngDataUrl('LBL-0127')

    expect(result).toEqual({
      dataUrl: 'data:image/png;base64,abc',
      widthPx: expect.any(Number),
      heightPx: expect.any(Number),
    })
    expect(result?.widthPx).toBeGreaterThan(0)
    expect(result?.heightPx).toBeGreaterThan(0)
  })

  it('returns null for an invalid value', () => {
    expect(barcodePngDataUrl('')).toBeNull()
  })
})
