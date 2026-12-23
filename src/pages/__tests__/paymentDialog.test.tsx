import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { PaymentDialog, CustomerPaymentDialog } from '@/components/invoices/PaymentDialog'
import { todayInputValue } from '@/lib/format'
import type { Invoice, InvoicePayment, InvoicePaymentInput } from '@/lib/types'

vi.mock('@/hooks/queries', () => ({
  useInvoiceQuery: vi.fn(() => ({ data: undefined, isPending: false })),
  useRecordPayment: vi.fn(() => ({ mutateAsync: vi.fn() })),
  useUpdatePayment: vi.fn(() => ({ mutateAsync: vi.fn() })),
  useDeletePayment: vi.fn(() => ({ mutateAsync: vi.fn() })),
}))

type SaveArgs = InvoicePaymentInput

function renderDialog(
  props: {
    open?: boolean
    payment?: InvoicePayment | null
    dueAmount?: number
    onSave?: (payment: SaveArgs) => void
  } = {}
) {
  const onSave = vi.fn((payment: InvoicePaymentInput) => {
    props.onSave?.(payment)
  })
  const utils = render(
    <PaymentDialog
      open={props.open ?? true}
      onOpenChange={vi.fn()}
      payment={props.payment ?? null}
      dueAmount={props.dueAmount ?? 500}
      onSave={onSave}
    />
  )
  return { onSave, ...utils }
}

describe('PaymentDialog validation', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('rejects an amount above the due amount', async () => {
    const user = userEvent.setup()
    const { onSave } = renderDialog({ dueAmount: 500 })

    const amount = screen.getByLabelText('Amount (₹)')
    await user.clear(amount)
    await user.type(amount, '501')

    await user.click(screen.getByRole('button', { name: 'Save Payment' }))
    expect(screen.getByText(/Amount cannot exceed the due amount/)).toBeInTheDocument()
    expect(onSave).not.toHaveBeenCalled()
  })

  it('rejects a negative amount', async () => {
    const user = userEvent.setup()
    const { onSave } = renderDialog({ dueAmount: 500 })

    const amount = screen.getByLabelText('Amount (₹)')
    await user.clear(amount)
    await user.type(amount, '-10')

    await user.click(screen.getByRole('button', { name: 'Save Payment' }))
    expect(screen.getByText('Enter a valid amount greater than zero.')).toBeInTheDocument()
    expect(onSave).not.toHaveBeenCalled()
  })

  it('rejects a zero amount', async () => {
    const user = userEvent.setup()
    const { onSave } = renderDialog({ dueAmount: 500 })

    const amount = screen.getByLabelText('Amount (₹)')
    await user.clear(amount)
    await user.type(amount, '0')

    await user.click(screen.getByRole('button', { name: 'Save Payment' }))
    expect(screen.getByText('Enter a valid amount greater than zero.')).toBeInTheDocument()
    expect(onSave).not.toHaveBeenCalled()
  })

  it('rejects an empty amount', async () => {
    const user = userEvent.setup()
    const { onSave } = renderDialog({ dueAmount: 500 })

    const amount = screen.getByLabelText('Amount (₹)')
    await user.clear(amount)

    await user.click(screen.getByRole('button', { name: 'Save Payment' }))
    expect(screen.getByText('Enter a valid amount greater than zero.')).toBeInTheDocument()
    expect(onSave).not.toHaveBeenCalled()
  })

  it('allows an amount exactly equal to the due amount', async () => {
    const user = userEvent.setup()
    const { onSave } = renderDialog({ dueAmount: 500 })

    const amount = screen.getByLabelText('Amount (₹)')
    await user.clear(amount)
    await user.type(amount, '500')

    await user.click(screen.getByRole('button', { name: 'Save Payment' }))
    await waitFor(() =>
      expect(onSave).toHaveBeenCalledWith(
        expect.objectContaining({ amount: 500, mode: 'cash' })
      )
    )
  })

  it('clamps the number input to the remaining due amount', () => {
    renderDialog({ dueAmount: 500 })
    expect(screen.getByLabelText('Amount (₹)')).toHaveAttribute('max', '500')
  })

  it('leaves the amount input empty by default', () => {
    renderDialog({ dueAmount: 500 })
    expect(screen.getByLabelText('Amount (₹)')).toHaveValue(null)
  })

  it('defaults to cash mode and today when saving', async () => {
    const user = userEvent.setup()
    const { onSave } = renderDialog({ dueAmount: 500 })

    await user.type(screen.getByLabelText('Amount (₹)'), '500')
    await user.click(screen.getByRole('button', { name: 'Save Payment' }))

    await waitFor(() =>
      expect(onSave).toHaveBeenCalledWith(
        expect.objectContaining({ amount: 500, mode: 'cash', date: todayInputValue() })
      )
    )
  })

  it('fills the full remaining amount when the checkbox is checked', async () => {
    const user = userEvent.setup()
    renderDialog({ dueAmount: 500 })

    const amount = screen.getByLabelText('Amount (₹)')
    expect(amount).toHaveValue(null)
    await user.click(screen.getByRole('checkbox', { name: /Pay full remaining/ }))

    expect(amount).toHaveValue(500)
    expect(amount).toBeDisabled()
  })

  it('unchecks the full-payment checkbox when the amount is edited manually', async () => {
    const user = userEvent.setup()
    renderDialog({ dueAmount: 500 })

    const checkbox = screen.getByRole('checkbox', { name: /Pay full remaining/ })
    await user.click(checkbox)
    expect(checkbox).toBeChecked()

    await user.click(checkbox)
    expect(checkbox).not.toBeChecked()
    expect(screen.getByLabelText('Amount (₹)')).toBeEnabled()
  })

  it('saves with the selected payment mode and notes', async () => {
    const user = userEvent.setup()
    const { onSave } = renderDialog({ dueAmount: 1000 })

    await user.click(screen.getByRole('button', { name: 'UPI' }))
    await user.type(screen.getByLabelText('Notes (Optional)'), 'paid via UPI ref 123')

    const amount = screen.getByLabelText('Amount (₹)')
    await user.clear(amount)
    await user.type(amount, '250')

    await user.click(screen.getByRole('button', { name: 'Save Payment' }))

    await waitFor(() =>
      expect(onSave).toHaveBeenCalledWith({
        amount: 250,
        date: expect.any(String),
        mode: 'upi',
        notes: 'paid via UPI ref 123',
        requestId: expect.any(String),
      })
    )
  })

  it('normalises blank notes to null', async () => {
    const user = userEvent.setup()
    const { onSave } = renderDialog({ dueAmount: 100 })

    await user.type(screen.getByLabelText('Amount (₹)'), '100')
    await user.click(screen.getByRole('button', { name: 'Save Payment' }))

    await waitFor(() => expect(onSave).toHaveBeenCalledWith(expect.objectContaining({ notes: null })))
  })
})

describe('PaymentDialog editing mode', () => {
  it('shows edit title and pre-fills the payment', () => {
    renderDialog({
      payment: {
        id: 3,
        receiptId: 8,
        receiptAmount: 120,
        amount: 120,
        date: '2026-09-10',
        mode: 'cheque',
        notes: 'cheque 42',
        receivedBy: null,
        createdAt: '2026-09-10T10:00:00Z',
      },
      dueAmount: 500,
    })
    expect(screen.getByText('Edit Payment')).toBeInTheDocument()
    expect(screen.getByLabelText('Amount (₹)')).toHaveValue(120)
    expect(screen.queryByRole('checkbox', { name: /Pay full remaining/ })).not.toBeInTheDocument()
  })

  it('raises the allowed maximum for the payment being edited', async () => {
    const user = userEvent.setup()
    const { onSave } = renderDialog({
      payment: {
        id: 3,
        receiptId: 8,
        receiptAmount: 120,
        amount: 120,
        date: '2026-09-10',
        mode: 'cheque',
        notes: null,
        receivedBy: null,
        createdAt: '2026-09-10T10:00:00Z',
      },
      dueAmount: 500,
    })

    // 120 already paid + 500 due = 620 is now acceptable
    const amount = screen.getByLabelText('Amount (₹)')
    await user.clear(amount)
    await user.type(amount, '620')

    await user.click(screen.getByRole('button', { name: 'Save Changes' }))
    await waitFor(() => expect(onSave).toHaveBeenCalledWith(expect.objectContaining({ amount: 620 })))
  })

  it('rejects an amount above the combined limit while editing', async () => {
    const user = userEvent.setup()
    const { onSave } = renderDialog({
      payment: {
        id: 3,
        receiptId: 8,
        receiptAmount: 120,
        amount: 120,
        date: '2026-09-10',
        mode: 'cheque',
        notes: null,
        receivedBy: null,
        createdAt: '2026-09-10T10:00:00Z',
      },
      dueAmount: 500,
    })

    const amount = screen.getByLabelText('Amount (₹)')
    await user.clear(amount)
    await user.type(amount, '621')

    await user.click(screen.getByRole('button', { name: 'Save Changes' }))
    expect(screen.getByText(/Amount cannot exceed the due amount/)).toBeInTheDocument()
    expect(onSave).not.toHaveBeenCalled()
  })
})

describe('PaymentDialog modes', () => {
  it('offers every payment mode', () => {
    renderDialog()
    for (const label of ['Cash', 'UPI', 'Bank Transfer', 'Cheque']) {
      expect(screen.getByRole('button', { name: label })).toBeInTheDocument()
    }
  })
})

function accountInvoice(overrides: Partial<Invoice>): Invoice {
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

describe('CustomerPaymentDialog automatic allocation', () => {
  const invoices = [
    accountInvoice({ id: 20, invoiceNumber: 'INV-0020', due: 500, createdAt: '2026-01-15T10:00:00Z' }),
    accountInvoice({ id: 10, invoiceNumber: 'INV-0010', due: 200, createdAt: '2026-01-10T10:00:00Z' }),
  ]

  it('previews oldest-first allocation while entering an amount', async () => {
    const user = userEvent.setup()
    render(
      <CustomerPaymentDialog
        open
        onOpenChange={vi.fn()}
        customerName="Acme Trading"
        totalOutstanding={700}
        openInvoices={invoices}
        onSave={vi.fn()}
      />
    )

    expect(screen.queryByTestId('payment-allocation-preview')).not.toBeInTheDocument()
    await user.type(screen.getByLabelText('Amount (₹)'), '500')

    const preview = screen.getByTestId('payment-allocation-preview')
    expect(preview).toHaveTextContent('INV-0010')
    expect(preview).toHaveTextContent('INV-0020')
    expect(preview).toHaveTextContent('₹200.00')
    expect(preview).toHaveTextContent('₹300.00')
  })

  it('fills the full outstanding amount and saves', async () => {
    const user = userEvent.setup()
    const onSave = vi.fn((_payment: InvoicePaymentInput) => undefined)
    render(
      <CustomerPaymentDialog
        open
        onOpenChange={vi.fn()}
        customerName="Acme Trading"
        totalOutstanding={700}
        openInvoices={invoices}
        onSave={onSave}
      />
    )

    await user.click(screen.getByRole('checkbox', { name: /Pay full outstanding/ }))
    expect(screen.getByLabelText('Amount (₹)')).toHaveValue(700)
    await user.click(screen.getByRole('button', { name: 'Save Payment' }))

    await waitFor(() =>
      expect(onSave).toHaveBeenCalledWith({
        amount: 700,
        date: expect.any(String),
        mode: 'cash',
        notes: null,
        requestId: expect.any(String),
      })
    )
  })

  it('rejects an amount above total outstanding and keeps the dialog open', async () => {
    const user = userEvent.setup()
    const onSave = vi.fn()
    const onOpenChange = vi.fn()
    render(
      <CustomerPaymentDialog
        open
        onOpenChange={onOpenChange}
        customerName="Acme Trading"
        totalOutstanding={700}
        openInvoices={invoices}
        onSave={onSave}
      />
    )

    await user.type(screen.getByLabelText('Amount (₹)'), '701')
    expect(screen.getByTestId('payment-allocation-preview')).toHaveTextContent(
      /above total outstanding/
    )
    await user.click(screen.getByRole('button', { name: 'Save Payment' }))

    expect(screen.getByText(/Amount cannot exceed the outstanding due/)).toBeInTheDocument()
    expect(onSave).not.toHaveBeenCalled()
    expect(onOpenChange).not.toHaveBeenCalled()
  })

  it('shows an error and stays open when saving fails', async () => {
    const user = userEvent.setup()
    const onOpenChange = vi.fn()
    render(
      <CustomerPaymentDialog
        open
        onOpenChange={onOpenChange}
        customerName="Acme Trading"
        totalOutstanding={700}
        openInvoices={invoices}
        onSave={vi.fn().mockRejectedValue(new Error('payment exceeds total outstanding due'))}
      />
    )

    await user.type(screen.getByLabelText('Amount (₹)'), '700')
    await user.click(screen.getByRole('button', { name: 'Save Payment' }))

    expect(await screen.findByText('payment exceeds total outstanding due')).toBeInTheDocument()
    expect(onOpenChange).not.toHaveBeenCalled()
  })
})