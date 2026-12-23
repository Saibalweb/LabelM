import type { CustomerReceipt, Invoice, PaymentMode } from '@/lib/types'

export const PAYMENT_MODE_OPTIONS: { label: string; value: PaymentMode }[] = [
  { label: 'Cash', value: 'cash' },
  { label: 'UPI', value: 'upi' },
  { label: 'Bank Transfer', value: 'bank_transfer' },
  { label: 'Cheque', value: 'cheque' },
]

export function paymentModeLabel(mode: PaymentMode): string {
  return PAYMENT_MODE_OPTIONS.find((item) => item.value === mode)?.label ?? mode
}

export function newPaymentRequestId(): string {
  const cryptoApi = globalThis.crypto
  if (cryptoApi && typeof cryptoApi.randomUUID === 'function') {
    return cryptoApi.randomUUID()
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (char) => {
    const value = Math.floor(Math.random() * 16)
    const digit = char === 'x' ? value : (value & 0x3) | 0x8
    return digit.toString(16)
  })
}

export interface PaymentPreviewRow {
  invoiceId: number
  invoiceNumber: string
  due: number
  allocated: number
}

export function previewOldestAllocation(
  invoices: Invoice[],
  amount: number
): PaymentPreviewRow[] {
  if (!Number.isFinite(amount) || amount <= 0) return []
  let remaining = Math.round(amount * 100) / 100
  const rows: PaymentPreviewRow[] = []
  const sorted = invoices
    .filter((invoice) => invoice.due > 0)
    .sort((a, b) => {
      const createdOrder = a.createdAt.localeCompare(b.createdAt)
      return createdOrder !== 0 ? createdOrder : a.id - b.id
    })

  for (const invoice of sorted) {
    if (remaining <= 0) break
    const due = Math.round(invoice.due * 100) / 100
    const allocated = Math.min(remaining, due)
    rows.push({
      invoiceId: invoice.id,
      invoiceNumber: invoice.invoiceNumber,
      due,
      allocated: Math.round(allocated * 100) / 100,
    })
    remaining = Math.round((remaining - allocated) * 100) / 100
  }
  return rows
}

export function groupCustomerReceipts(invoices: Invoice[]): CustomerReceipt[] {
  const receipts = new Map<number, CustomerReceipt>()

  for (const invoice of invoices) {
    for (const payment of invoice.payments) {
      let receipt = receipts.get(payment.receiptId)
      if (!receipt) {
        receipt = {
          id: payment.receiptId,
          customerId: invoice.customerId,
          amount: payment.receiptAmount,
          date: payment.date,
          mode: payment.mode,
          notes: payment.notes,
          receivedBy: payment.receivedBy,
          createdAt: payment.createdAt,
          allocations: [],
        }
        receipts.set(payment.receiptId, receipt)
      }
      receipt.allocations.push({
        paymentId: payment.id,
        invoiceId: invoice.id,
        invoiceNumber: invoice.invoiceNumber,
        amount: payment.amount,
      })
    }
  }

  return [...receipts.values()]
    .map((receipt) => ({
      ...receipt,
      allocations: [...receipt.allocations].sort(
        (a, b) => a.invoiceId - b.invoiceId || a.paymentId - b.paymentId
      ),
    }))
    .sort((a, b) => {
      const dateOrder = b.date.localeCompare(a.date)
      if (dateOrder !== 0) return dateOrder
      const createdOrder = b.createdAt.localeCompare(a.createdAt)
      if (createdOrder !== 0) return createdOrder
      return b.id - a.id
    })
}
