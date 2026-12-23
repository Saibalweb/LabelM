import { describe, expect, it } from 'vitest'
import {
  DEFAULT_INVOICE_OPTIONS,
  DEFAULT_LABEL_OPTIONS,
  resolveInvoiceOptions,
  resolveLabelOptions,
} from '@/lib/documentOptions'

describe('resolveLabelOptions', () => {
  it('returns defaults for null/undefined', () => {
    expect(resolveLabelOptions(null)).toEqual(DEFAULT_LABEL_OPTIONS)
    expect(resolveLabelOptions(undefined)).toEqual(DEFAULT_LABEL_OPTIONS)
  })

  it('applies stored booleans over the defaults', () => {
    const resolved = resolveLabelOptions({ showRate: true, showPhone: true })
    expect(resolved.showRate).toBe(true)
    expect(resolved.showPhone).toBe(true)
    // untouched keys keep defaults
    expect(resolved.showAmount).toBe(true)
  })

  it('forces mandatory fields on even when stored as false', () => {
    const resolved = resolveLabelOptions({
      showCompanyName: false,
      showCustomerName: false,
      showDate: false,
      showWeight: false,
    })
    expect(resolved.showCompanyName).toBe(true)
    expect(resolved.showCustomerName).toBe(true)
    expect(resolved.showDate).toBe(true)
    expect(resolved.showWeight).toBe(true)
    // optional fields are still respected
    expect(resolveLabelOptions({ showRate: false }).showRate).toBe(false)
  })

  it('enables the barcode by default and respects an explicit opt-out', () => {
    expect(resolveLabelOptions(null).showBarcode).toBe(true)
    expect(resolveLabelOptions({ showBarcode: false }).showBarcode).toBe(false)
  })

  it('keeps barcode visibility independent from the serial number', () => {
    const barcodeOnly = resolveLabelOptions({ showSlNo: false, showBarcode: true })
    expect(barcodeOnly.showSlNo).toBe(false)
    expect(barcodeOnly.showBarcode).toBe(true)

    const serialOnly = resolveLabelOptions({ showSlNo: true, showBarcode: false })
    expect(serialOnly.showSlNo).toBe(true)
    expect(serialOnly.showBarcode).toBe(false)

    const neither = resolveLabelOptions({ showSlNo: false, showBarcode: false })
    expect(neither.showSlNo).toBe(false)
    expect(neither.showBarcode).toBe(false)
  })

  it('ignores unknown keys and non-boolean values', () => {
    const resolved = resolveLabelOptions({ showAmount: 'yes', somethingElse: true })
    expect(resolved.showAmount).toBe(true)
    expect(resolved).not.toHaveProperty('somethingElse')
  })

  it('treats a non-object blob as empty', () => {
    expect(resolveLabelOptions('nope')).toEqual(DEFAULT_LABEL_OPTIONS)
  })
})

describe('resolveInvoiceOptions', () => {
  it('applies stored booleans and keeps defaults', () => {
    const resolved = resolveInvoiceOptions({ showDueDate: false })
    expect(resolved.showDueDate).toBe(false)
    expect(resolved.showGst).toBe(true)
  })

  it('returns defaults for null', () => {
    expect(resolveInvoiceOptions(null)).toEqual(DEFAULT_INVOICE_OPTIONS)
  })
})
