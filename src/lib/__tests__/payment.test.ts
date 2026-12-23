import { describe, expect, it } from 'vitest'
import { groupCustomerReceipts, previewOldestAllocation } from '@/lib/payment'
import type { Invoice, InvoicePayment } from '@/lib/types'

function invoice(overrides: Partial<Invoice>): Invoice {
  return {
    id: 1,
    invoiceNumber: 'INV-0001',
    customerId: 7,
    customerName: 'Acme Trading',
    customerAddress: null,
    customerEmail: null,
    customerPhone: null,
    periodStart: '2026-01-01',
    periodEnd: '2026-02-01',
    billingPeriod: 'Jan 2026',
    period: 'Jan 1, 2026 - Jan 31, 2026',
    totalAmount: 500,
    totalWeight: 10,
    status: 'Unpaid',
    dueDate: '2026-02-15',
    createdAt: '2026-01-15T10:00:00Z',
    paid: 0,
    due: 500,
    companySnapshot: null,
    customerSnapshot: null,
    lineItems: [],
    payments: [],
    ...overrides,
  }
}

function payment(overrides: Partial<InvoicePayment>): InvoicePayment {
  return {
    id: 1,
    receiptId: 11,
    receiptAmount: 650,
    amount: 500,
    date: '2026-02-01',
    mode: 'cash',
    notes: null,
    receivedBy: 'Ada',
    createdAt: '2026-02-01T10:00:00Z',
    ...overrides,
  }
}

describe('previewOldestAllocation', () => {
  it('allocates oldest generation first and uses invoice id as tie-breaker', () => {
    const invoices = [
      invoice({ id: 3, invoiceNumber: 'INV-0003', createdAt: '2026-01-15T10:00:00Z', due: 500 }),
      invoice({ id: 1, invoiceNumber: 'INV-0001', createdAt: '2026-01-10T10:00:00Z', due: 100 }),
      invoice({ id: 2, invoiceNumber: 'INV-0002', createdAt: '2026-01-12T10:00:00Z', due: 250 }),
      invoice({ id: 4, invoiceNumber: 'INV-0004', createdAt: '2026-01-05T10:00:00Z', due: 0 }),
    ]

    expect(previewOldestAllocation(invoices, 500)).toEqual([
      { invoiceId: 1, invoiceNumber: 'INV-0001', due: 100, allocated: 100 },
      { invoiceId: 2, invoiceNumber: 'INV-0002', due: 250, allocated: 250 },
      { invoiceId: 3, invoiceNumber: 'INV-0003', due: 500, allocated: 150 },
    ])
  })

  it('allocates the full customer outstanding balance', () => {
    const invoices = [
      invoice({ id: 1, due: 100 }),
      invoice({ id: 2, due: 250 }),
    ]
    expect(previewOldestAllocation(invoices, 350).map((row) => row.allocated)).toEqual([100, 250])
  })

  it('returns all available allocations when the amount exceeds total due', () => {
    const rows = previewOldestAllocation([invoice({ id: 1, due: 100 })], 500)
    expect(rows).toEqual([
      { invoiceId: 1, invoiceNumber: 'INV-0001', due: 100, allocated: 100 },
    ])
  })

  it('returns no preview for zero, negative, or invalid amounts', () => {
    const invoices = [invoice({ id: 1 })]
    expect(previewOldestAllocation(invoices, 0)).toEqual([])
    expect(previewOldestAllocation(invoices, -10)).toEqual([])
    expect(previewOldestAllocation(invoices, Number.NaN)).toEqual([])
  })
})

describe('groupCustomerReceipts', () => {
  it('groups allocations from one receipt across multiple invoices', () => {
    const receipts = groupCustomerReceipts([
      invoice({
        id: 2,
        invoiceNumber: 'INV-0002',
        payments: [
          payment({ id: 20, receiptId: 21, receiptAmount: 650, amount: 150 }),
        ],
      }),
      invoice({
        id: 1,
        invoiceNumber: 'INV-0001',
        payments: [
          payment({ id: 19, receiptId: 21, receiptAmount: 650, amount: 500 }),
          payment({
            id: 10,
            receiptId: 12,
            receiptAmount: 200,
            amount: 200,
            date: '2026-01-20',
            mode: 'upi',
            createdAt: '2026-01-20T09:00:00Z',
          }),
        ],
      }),
    ])

    expect(receipts).toHaveLength(2)
    expect(receipts[0].id).toBe(21)
    expect(receipts[0].amount).toBe(650)
    expect(receipts[0].allocations).toEqual([
      { paymentId: 19, invoiceId: 1, invoiceNumber: 'INV-0001', amount: 500 },
      { paymentId: 20, invoiceId: 2, invoiceNumber: 'INV-0002', amount: 150 },
    ])
    expect(receipts[1].id).toBe(12)
    expect(receipts[1].amount).toBe(200)
  })

  it('sorts receipts newest payment date first then creation time', () => {
    const receipts = groupCustomerReceipts([
      invoice({
        id: 1,
        payments: [
          payment({ id: 1, receiptId: 1, receiptAmount: 10, amount: 10, date: '2026-02-01', createdAt: '2026-02-01T10:00:00Z' }),
          payment({ id: 2, receiptId: 2, receiptAmount: 20, amount: 20, date: '2026-02-01', createdAt: '2026-02-01T12:00:00Z' }),
          payment({ id: 3, receiptId: 3, receiptAmount: 30, amount: 30, date: '2026-02-02', createdAt: '2026-02-02T08:00:00Z' }),
        ],
      }),
    ])
    expect(receipts.map((receipt) => receipt.id)).toEqual([3, 2, 1])
  })
})
