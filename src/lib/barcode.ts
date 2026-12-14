import JsBarcode from 'jsbarcode'

export const BARCODE_FORMAT = 'CODE128'
export const BARCODE_MAX_LENGTH = 48

/** Code 128 supports printable ASCII; keep the check strict enough to reject
 * empty/control-character values while still allowing future formats such as
 * `LBL-2026-27-0001` or slash-based invoice numbers. */
const BARCODE_VALUE_PATTERN = new RegExp(`^[ -~]{1,${BARCODE_MAX_LENGTH}}$`)

const SVG_NS = 'http://www.w3.org/2000/svg'

export interface BarcodeRenderOptions {
  /** Width of one Code 128 module in pixels. */
  moduleWidth?: number
  /** Bar height in pixels (human-readable text is rendered separately). */
  barHeight?: number
  /** Quiet zone on each side, measured in modules. */
  marginModules?: number
}

export interface BarcodePng {
  dataUrl: string
  widthPx: number
  heightPx: number
}

const DEFAULTS: Required<BarcodeRenderOptions> = {
  moduleWidth: 3,
  barHeight: 50,
  marginModules: 10,
}

export function isValidBarcodeValue(value: string): boolean {
  return BARCODE_VALUE_PATTERN.test(value)
}

function encodeOptions(opts: BarcodeRenderOptions = {}) {
  const { moduleWidth, barHeight, marginModules } = { ...DEFAULTS, ...opts }
  return {
    format: BARCODE_FORMAT,
    displayValue: false,
    width: moduleWidth,
    height: barHeight,
    margin: 0,
    marginTop: 0,
    marginBottom: 0,
    marginLeft: moduleWidth * marginModules,
    marginRight: moduleWidth * marginModules,
    background: '#ffffff',
    lineColor: '#000000',
  }
}

/**
 * Renders a Code 128 barcode into an SVG string synchronously. The fixed
 * width/height are removed so the caller can size the barcode with CSS while
 * keeping the encoded bar ratios intact.
 */
export function barcodeSvgMarkup(
  value: string,
  opts: BarcodeRenderOptions = {}
): string | null {
  if (typeof document === 'undefined' || !isValidBarcodeValue(value)) return null

  const svg = document.createElementNS(SVG_NS, 'svg')

  try {
    JsBarcode(svg, value, encodeOptions(opts))
  } catch {
    return null
  }

  svg.removeAttribute('width')
  svg.removeAttribute('height')
  svg.setAttribute('preserveAspectRatio', 'xMidYMid meet')
  svg.setAttribute('shape-rendering', 'crispEdges')
  svg.setAttribute('focusable', 'false')
  svg.setAttribute('style', 'display:block;width:100%;height:100%')
  return svg.outerHTML
}

/**
 * Renders a Code 128 barcode to a PNG data URL. Used by the PDF exporter where
 * jsPDF cannot embed SVG markup directly. Returns null when the value is
 * invalid or canvas rendering is unavailable (e.g. jsdom).
 */
export function barcodePngDataUrl(
  value: string,
  opts: BarcodeRenderOptions = {}
): BarcodePng | null {
  if (typeof document === 'undefined' || !isValidBarcodeValue(value)) return null

  const canvas = document.createElement('canvas')

  try {
    JsBarcode(canvas, value, encodeOptions(opts))
    if (!canvas.width || !canvas.height) return null
    return {
      dataUrl: canvas.toDataURL('image/png'),
      widthPx: canvas.width,
      heightPx: canvas.height,
    }
  } catch {
    return null
  }
}
