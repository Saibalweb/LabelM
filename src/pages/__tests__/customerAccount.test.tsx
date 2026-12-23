import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import type { Customer, Invoice } from '@/lib/types'

const mocks = vi.hoisted(() => ({
  role: 'owner' as 'owner' | 'admin' | 'staff',
  customer: null as Customer | null,
  invoices: [] as Invoice[],
  recordCustomer: vi.fn(),
  recordInvoice: vi.fn(),
  deleteReceipt: vi.fn(),
}))

vi.mock('@/hooks/queries', () => ({
  useCustomerQuery: () => ({ data: mocks.customer, isPending: false }),
  useCustomerInvoicesQuery: () => ({ data: mocks.invoices, isPending: false }),
  useRecordCustomerPayment: () => ({ mutateAsync: mocks.recordCustomer }),
  useRecordPayment: () => ({ mutateAsync: mocks.recordInvoice }),
  useDeleteCustomerReceipt: () => ({ mutateAsync: mocks.deleteReceipt }),
}))

vi.mock('@/store/hooks', () => ({
  useAppSelector: (selector: (state: unknown) => unknown) =>
    selector({ auth: { user: { role: mocks.role } } }),
}))

vi.mock('@/components/layout/TopNav', () => ({
  TopNav: ({ title }: { title?: string }) => <div>{title}</div>,
}))

vi.mock('sonner', () => ({
  toast: {
    success: vi.fn(),
    error: vi.fn(),
    info: vi.fn(),
  },
}))

import { CustomerAccount } from '@/pages/customerAccount'

const customer: Customer = {
  id: 7,
  name: 'Acme Trading',
  address: '12 Market Road',
  phone: '9999999999',
  email: 'acme@example.com',
  gst_number: null,
  currentRate: 100,
  created_at: '2026-01-01T00:00:00Z',
  updated_at: '2026-01-01T00:00:00Z',
}

const oldPaid = {
  id: 11,
  invoiceNumber: 'INV-0010',
  customerId: 7,
  customerName: 'Acme Trading',
  customerAddress: customer.address,
  customerEmail: customer.email,
  customerPhone: customer.phone,
  periodStart: '2026-01-01',
  periodEnd: '2026-02-01',
  billingPeriod: 'Jan 2026',
  period: 'Jan 1, 2026 - Jan 31, 2026',
  totalAmount: 500,
  totalWeight: 10,
  status: 'Paid' as const,
  dueDate: '2026-02-15',
  createdAt: '2026-01-10T10:00:00Z',
  paid: 500,
  due: 0,
  companySnapshot: null,
  customerSnapshot: null,
  lineItems: [],
  payments: [
    {
      id: 101,
      receiptId: 20,
      receiptAmount: 500,
      amount: 500,
      date: '2026-01-20',
      mode: 'cash' as const,
      notes: 'settled January',
      receivedBy: 'Ada',
      createdAt: '2026-01-20T10:00:00Z',
    },
  ],
}

const partial = {
  id: 22,
  invoiceNumber: 'INV-0020',
  customerId: 7,
  customerName: 'Acme Trading',
  customerAddress: customer.address,
  customerEmail: customer.email,
  customerPhone: customer.phone,
  periodStart: '2026-02-01',
  periodEnd: '2026-03-01',
  billingPeriod: 'Feb 2026',
  period: 'Feb 1, 2026 - Feb 28, 2026',
  totalAmount: 1000,
  totalWeight: 20,
  status: 'Partial' as const,
  dueDate: '2026-03-15',
  createdAt: '2026-01-20T10:00:00Z',
  paid: 350,
  due: 700,
  companySnapshot: null,
  customerSnapshot: null,
  lineItems: [],
  payments: [
    {
      id: 102,
      receiptId: 31,
      receiptAmount: 500,
      amount: 300,
      date: '2026-02-01',
      mode: 'upi' as const,
      notes: 'combined payment',
      receivedBy: 'Grace',
      createdAt: '2026-02-01T10:00:00Z',
    },
    {
      id: 103,
      receiptId: 40,
      receiptAmount: 50,
      amount: 50,
      date: '2026-01-25',
      mode: 'cash' as const,
      notes: 'small top-up',
      receivedBy: 'Ada',
      createdAt: '2026-01-25T10:00:00Z',
    },
  ],
}

const unpaid = {
  id: 33,
  invoiceNumber: 'INV-0030',
  customerId: 7,
  customerName: 'Acme Trading',
  customerAddress: customer.address,
  customerEmail: customer.email,
  customerPhone: customer.phone,
  periodStart: '2026-03-01',
  periodEnd: '2026-04-01',
  billingPeriod: 'Mar 2026',
  period: 'Mar 1, 2026 - Mar 31, 2026',
  totalAmount: 200,
  totalWeight: 30,
  status: 'Unpaid' as const,
  dueDate: '2026-04-15',
  createdAt: '2026-01-30T10:00:00Z',
  paid: 0,
  due: 200,
  companySnapshot: null,
  customerSnapshot: null,
  lineItems: [],
  payments: [
    {
      id: 104,
      receiptId: 31,
      receiptAmount: 500,
      amount: 200,
      date: '2026-02-01',
      mode: 'upi' as const,
      notes: 'combined payment',
      receivedBy: 'Grace',
      createdAt: '2026-02-01T10:00:00Z',
    },
  ],
}

const invoices = [partial, oldPaid, unpaid] satisfies Invoice[]

function renderAccount() {
  return render(
    <MemoryRouter initialEntries={['/dues/customer/7']}>
      <Routes>
        <Route path="/dues/customer/:customerId" element={<CustomerAccount />} />
        <Route path="/invoice/:id" element={<div>Invoice page</div>} />
      </Routes>
    </MemoryRouter>
  )
}

function invoiceRows(): HTMLElement[] {
  const table = screen.getByRole('table')
  return within(table).getAllByRole('row').slice(1)
}

beforeEach(() => {
  vi.clearAllMocks()
  mocks.role = 'owner'
  mocks.customer = customer
  mocks.invoices = invoices
  mocks.recordCustomer.mockResolvedValue({
    receiptId: 51,
    customerId: 7,
    amount: 900,
    date: '2026-02-10',
    mode: 'cash',
    notes: null,
    allocations: [
      {
        paymentId: 201,
        invoiceId: 22,
        invoiceNumber: 'INV-0020',
        amount: 700,
        invoiceDueAfter: 0,
        invoiceStatus: 'Paid',
      },
      {
        paymentId: 202,
        invoiceId: 33,
        invoiceNumber: 'INV-0030',
        amount: 200,
        invoiceDueAfter: 0,
        invoiceStatus: 'Paid',
      },
    ],
  })
  mocks.recordInvoice.mockResolvedValue({
    receiptId: 52,
    customerId: 7,
    amount: 200,
    date: '2026-02-10',
    mode: 'cash',
    notes: null,
    allocations: [
      {
        paymentId: 203,
        invoiceId: 22,
        invoiceNumber: 'INV-0020',
        amount: 200,
        invoiceDueAfter: 500,
        invoiceStatus: 'Partial',
      },
    ],
  })
  mocks.deleteReceipt.mockResolvedValue(2)
})

describe('CustomerAccount page', () => {
  it('shows account totals, every invoice, and switches invoice order', async () => {
    const user = userEvent.setup()
    renderAccount()

    expect(screen.getByTestId('customer-total-billed')).toHaveTextContent('₹1,700')
    expect(screen.getByTestId('customer-total-paid')).toHaveTextContent('₹850')
    expect(screen.getByTestId('customer-total-outstanding')).toHaveTextContent('₹900')
    expect(screen.getAllByText('Acme Trading').length).toBeGreaterThan(0)

    expect(invoiceRows().map((row) => row.textContent)).toEqual([
      expect.stringContaining('INV-0030'),
      expect.stringContaining('INV-0020'),
      expect.stringContaining('INV-0010'),
    ])
    expect(screen.getByRole('button', { name: 'Pay INV-0020' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Pay INV-0030' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Pay INV-0010' })).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Oldest first' }))
    expect(invoiceRows().map((row) => row.textContent)).toEqual([
      expect.stringContaining('INV-0010'),
      expect.stringContaining('INV-0020'),
      expect.stringContaining('INV-0030'),
    ])
  })

  it('shows grouped customer receipts with expandable allocations', async () => {
    const user = userEvent.setup()
    renderAccount()

    expect(screen.getByText('Receipt #31')).toBeInTheDocument()
    expect(screen.getAllByText('₹500.00').length).toBeGreaterThanOrEqual(2)
    expect(screen.getByText('2 invoices')).toBeInTheDocument()
    expect(screen.getByText('Recorded by: Grace')).toBeInTheDocument()
    expect(screen.getAllByText(/Recorded on:/).length).toBeGreaterThanOrEqual(3)
    expect(screen.getByText('Notes: combined payment')).toBeInTheDocument()

    await user.click(
      screen.getByRole('button', { name: 'Show allocations for receipt 31' })
    )
    expect(
      screen.getByRole('button', { name: 'Hide allocations for receipt 31' })
    ).toBeInTheDocument()
    expect(screen.getAllByRole('button', { name: 'INV-0020' }).length).toBeGreaterThanOrEqual(2)
    expect(screen.getAllByRole('button', { name: 'INV-0030' }).length).toBeGreaterThanOrEqual(1)
  })

  it('records an automatic oldest-first customer payment with a preview', async () => {
    const user = userEvent.setup()
    renderAccount()

    await user.click(screen.getByRole('button', { name: 'Receive Payment' }))
    await user.type(screen.getByLabelText('Amount (₹)'), '900')

    const preview = screen.getByTestId('payment-allocation-preview')
    expect(preview).toHaveTextContent('INV-0020')
    expect(preview).toHaveTextContent('INV-0030')
    expect(preview).toHaveTextContent('₹700.00')
    expect(preview).toHaveTextContent('₹200.00')

    await user.click(screen.getByRole('button', { name: 'Save Payment' }))

    await waitFor(() => expect(mocks.recordCustomer).toHaveBeenCalledTimes(1))
    expect(mocks.recordCustomer.mock.calls[0][0]).toEqual({
      customerId: 7,
      payment: {
        amount: 900,
        date: expect.any(String),
        mode: 'cash',
        notes: null,
        requestId: expect.any(String),
      },
    })
    expect(await screen.findByText(/Payment receipt #51 saved/)).toBeInTheDocument()
    expect(screen.getAllByText('Due ₹0.00 · Paid')).toHaveLength(2)
  })

  it('records a payment against one selected invoice', async () => {
    const user = userEvent.setup()
    renderAccount()

    await user.click(screen.getByRole('button', { name: 'Pay INV-0020' }))
    expect(screen.getByText('Record Payment')).toBeInTheDocument()
    await user.type(screen.getByLabelText('Amount (₹)'), '200')
    await user.click(screen.getByRole('button', { name: 'Save Payment' }))

    await waitFor(() => expect(mocks.recordInvoice).toHaveBeenCalledTimes(1))
    expect(mocks.recordInvoice.mock.calls[0][0]).toEqual({
      invoiceId: 22,
      payment: {
        amount: 200,
        date: expect.any(String),
        mode: 'cash',
        notes: null,
        requestId: expect.any(String),
      },
    })
  })

  it('deletes a whole grouped receipt as owner', async () => {
    const user = userEvent.setup()
    renderAccount()

    await user.click(screen.getByRole('button', { name: 'Delete receipt 31' }))
    expect(screen.getByText('Delete complete receipt?')).toBeInTheDocument()
    expect(screen.getByText(/all 2 invoice allocations/)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Delete Receipt' }))

    await waitFor(() => expect(mocks.deleteReceipt).toHaveBeenCalledWith(31))
  })

  it('hides whole-receipt deletion controls from staff', () => {
    mocks.role = 'staff'
    renderAccount()
    expect(screen.queryByRole('button', { name: /Delete receipt/ })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Receive Payment' })).toBeInTheDocument()
  })

  it('shows an empty state when the customer has no invoices', () => {
    mocks.invoices = []
    renderAccount()
    expect(screen.getByText('No invoices for this customer.')).toBeInTheDocument()
    expect(screen.getByText('No payments recorded for this customer yet.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Receive Payment' })).toBeDisabled()
  })
})
