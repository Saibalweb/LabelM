import { useMemo, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { toast } from 'sonner'
import {
  ArrowLeft,
  ChevronDown,
  CreditCard,
  Eye,
  Landmark,
  Plus,
  Scale,
  Trash2,
  Wallet,
  X,
} from 'lucide-react'
import { TopNav } from '@/components/layout/TopNav'
import { Avatar } from '@/components/ui/avatar'
import { StatusPill } from '@/components/ui/status-pill'
import { Button } from '@/components/ui/button'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import {
  CustomerPaymentDialog,
  PaymentDialog,
} from '@/components/invoices/PaymentDialog'
import { useAppSelector } from '@/store/hooks'
import {
  useCustomerInvoicesQuery,
  useCustomerQuery,
  useDeleteCustomerReceipt,
  useRecordCustomerPayment,
  useRecordPayment,
} from '@/hooks/queries'
import {
  formatCurrency,
  formatCurrencyWhole,
  formatDate,
  formatDateTime,
  formatWeight,
  todayISO,
} from '@/lib/format'
import {
  groupCustomerReceipts,
  paymentModeLabel,
} from '@/lib/payment'
import type {
  CustomerPaymentResult,
  Invoice,
  InvoicePaymentInput,
} from '@/lib/types'
import { cn } from '@/lib/utils'

type InvoiceOrder = 'newest' | 'oldest'

function SummaryCard({
  label,
  value,
  icon,
  footnote,
  testId,
}: {
  label: string
  value: string
  icon: React.ReactNode
  footnote: string
  testId: string
}) {
  return (
    <div className="rounded-xl border border-outline-variant bg-surface-container-lowest p-5 shadow-sm">
      <div className="mb-3 flex items-center justify-between gap-2">
        <span className="font-label-sm text-label-sm tracking-wider text-on-surface-variant uppercase">
          {label}
        </span>
        <span className="text-primary">{icon}</span>
      </div>
      <div
        className="font-headline-md text-headline-md font-bold text-on-background"
        data-testid={testId}
      >
        {value}
      </div>
      <p className="mt-1 font-label-sm text-label-sm text-on-surface-variant">{footnote}</p>
    </div>
  )
}

export function CustomerAccount() {
  const navigate = useNavigate()
  const { customerId: rawCustomerId } = useParams<{ customerId: string }>()
  const customerId = Number(rawCustomerId)
  const validId = Number.isFinite(customerId)
  const { data: customer, isPending: customerLoading } = useCustomerQuery(
    validId ? customerId : undefined
  )
  const { data: invoices = [], isPending: invoicesLoading } = useCustomerInvoicesQuery(
    validId ? customerId : undefined
  )
  const role = useAppSelector((state) => state.auth.user?.role)
  const canManageReceipts = role === 'owner' || role === 'admin'

  const recordCustomerPayment = useRecordCustomerPayment()
  const recordInvoicePayment = useRecordPayment()
  const deleteCustomerReceipt = useDeleteCustomerReceipt()

  const [order, setOrder] = useState<InvoiceOrder>('newest')
  const [receiveOpen, setReceiveOpen] = useState(false)
  const [payingInvoice, setPayingInvoice] = useState<Invoice | null>(null)
  const [lastResult, setLastResult] = useState<CustomerPaymentResult | null>(null)
  const [expandedReceipts, setExpandedReceipts] = useState<Set<number>>(new Set())
  const [deleteReceiptId, setDeleteReceiptId] = useState<number | null>(null)

  const sortedInvoices = useMemo(() => {
    return [...invoices].sort((a, b) => {
      const createdOrder = a.createdAt.localeCompare(b.createdAt)
      if (createdOrder !== 0) {
        return order === 'oldest' ? createdOrder : -createdOrder
      }
      return order === 'oldest' ? a.id - b.id : b.id - a.id
    })
  }, [invoices, order])

  const openInvoices = useMemo(
    () =>
      invoices
        .filter((invoice) => invoice.due > 0)
        .sort((a, b) => {
          const createdOrder = a.createdAt.localeCompare(b.createdAt)
          return createdOrder !== 0 ? createdOrder : a.id - b.id
        }),
    [invoices]
  )

  const receipts = useMemo(() => groupCustomerReceipts(invoices), [invoices])

  const totals = useMemo(() => {
    const totalBilled = invoices.reduce((sum, invoice) => sum + invoice.totalAmount, 0)
    const totalPaid = invoices.reduce((sum, invoice) => sum + invoice.paid, 0)
    const totalOutstanding = invoices.reduce((sum, invoice) => sum + invoice.due, 0)
    const totalWeight = invoices.reduce((sum, invoice) => sum + invoice.totalWeight, 0)
    const today = todayISO()
    const overdueInvoices = invoices.filter(
      (invoice) => invoice.due > 0 && invoice.dueDate != null && invoice.dueDate < today
    )
    const overdueAmount = overdueInvoices.reduce((sum, invoice) => sum + invoice.due, 0)
    return {
      totalBilled,
      totalPaid,
      totalOutstanding,
      totalWeight,
      overdueInvoices: overdueInvoices.length,
      overdueAmount,
    }
  }, [invoices])

  const customerName =
    customer?.name ?? invoices[0]?.customerName ?? 'Customer account'
  const loading = customerLoading || invoicesLoading
  const notFound = validId && !loading && !customer

  const handleReceivePayment = async (payment: InvoicePaymentInput) => {
    try {
      const result = await recordCustomerPayment.mutateAsync({
        customerId,
        payment,
      })
      setLastResult(result)
      setExpandedReceipts((prev) => new Set(prev).add(result.receiptId))
      toast.success(`Payment recorded across ${result.allocations.length} invoice${result.allocations.length === 1 ? '' : 's'}`)
    } catch (error) {
      toast.error('Failed to record payment.')
      throw error
    }
  }

  const handleInvoicePayment = async (payment: InvoicePaymentInput) => {
    if (!payingInvoice) return
    try {
      const result = await recordInvoicePayment.mutateAsync({
        invoiceId: payingInvoice.id,
        payment,
      })
      setLastResult(result)
      toast.success(`Payment recorded for ${payingInvoice.invoiceNumber}`)
    } catch (error) {
      toast.error('Failed to record payment.')
      throw error
    }
  }

  const handleConfirmDeleteReceipt = async () => {
    if (deleteReceiptId == null) return
    try {
      const count = await deleteCustomerReceipt.mutateAsync(deleteReceiptId)
      toast.success(`Receipt deleted (${count} allocation${count === 1 ? '' : 's'} removed)`)
      if (lastResult?.receiptId === deleteReceiptId) setLastResult(null)
      setDeleteReceiptId(null)
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : 'Failed to delete receipt.'
      )
    }
  }

  const deleteReceipt = receipts.find((receipt) => receipt.id === deleteReceiptId) ?? null

  const toggleReceipt = (receiptId: number) => {
    setExpandedReceipts((prev) => {
      const next = new Set(prev)
      if (next.has(receiptId)) next.delete(receiptId)
      else next.add(receiptId)
      return next
    })
  }

  if (!validId || notFound) {
    return (
      <div className="flex h-full flex-col">
        <TopNav title="Customer Account" backTo="/dues" />
        <main className="flex flex-1 items-center justify-center bg-surface-bright p-8">
          <p className="font-body-md text-body-md text-on-surface-variant">
            {loading ? 'Loading customer...' : 'Customer not found.'}
          </p>
        </main>
      </div>
    )
  }

  return (
    <div className="flex h-full flex-col">
      <TopNav title={customerName} backTo="/dues" />

      <main className="no-scrollbar flex-1 overflow-y-auto bg-surface-bright p-4 lg:p-8">
        <div className="mx-auto max-w-6xl">
          <div className="mb-6 flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
            <div className="flex items-start gap-3">
              <Button
                type="button"
                variant="ghost"
                size="icon-lg"
                onClick={() => navigate('/dues')}
                className="hidden size-10 rounded-full text-on-surface-variant hover:bg-surface-container-high lg:inline-flex"
                aria-label="Back to dues"
              >
                <ArrowLeft className="size-5" />
              </Button>
              <div>
                <h2 className="font-headline-lg text-headline-lg text-on-surface">
                  {customerName}
                </h2>
                <p className="mt-1 font-body-md text-body-md text-on-surface-variant">
                  Invoice account, payment history, and manual receipts
                </p>
                {customer ? (
                  <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 font-label-sm text-label-sm text-on-surface-variant">
                    <span>Customer #{customer.id}</span>
                    {customer.phone ? <span>{customer.phone}</span> : null}
                    {customer.email ? <span>{customer.email}</span> : null}
                    {customer.address ? <span>{customer.address}</span> : null}
                  </div>
                ) : null}
              </div>
            </div>

            <Button
              type="button"
              onClick={() => setReceiveOpen(true)}
              disabled={totals.totalOutstanding <= 0}
              className="h-[52px] min-h-[52px] gap-2 rounded-lg px-6 font-label-md text-label-md"
            >
              <Plus className="size-5" />
              Receive Payment
            </Button>
          </div>

          <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <SummaryCard
              label="Total Billed"
              value={formatCurrencyWhole(totals.totalBilled)}
              icon={<Landmark className="size-5" />}
              footnote={`${invoices.length} invoice${invoices.length === 1 ? '' : 's'}`}
              testId="customer-total-billed"
            />
            <SummaryCard
              label="Payments Received"
              value={formatCurrencyWhole(totals.totalPaid)}
              icon={<Wallet className="size-5" />}
              footnote={`${receipts.length} receipt${receipts.length === 1 ? '' : 's'}`}
              testId="customer-total-paid"
            />
            <SummaryCard
              label="Total Outstanding"
              value={formatCurrencyWhole(totals.totalOutstanding)}
              icon={<CreditCard className="size-5" />}
              footnote={`${openInvoices.length} open invoice${openInvoices.length === 1 ? '' : 's'}`}
              testId="customer-total-outstanding"
            />
            <SummaryCard
              label="Overdue / Weight"
              value={formatCurrencyWhole(totals.overdueAmount)}
              icon={<Scale className="size-5" />}
              footnote={`${totals.overdueInvoices} overdue · ${formatWeight(totals.totalWeight)} g billed`}
              testId="customer-overdue-amount"
            />
          </div>

          {lastResult ? (
            <div className="mb-6 rounded-xl border border-secondary/40 bg-secondary-container/20 p-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="font-label-md text-label-md font-semibold text-on-surface">
                    Payment receipt #{lastResult.receiptId} saved — {formatCurrency(lastResult.amount)}
                  </p>
                  <p className="mt-1 font-label-sm text-label-sm text-on-surface-variant">
                    {formatDate(lastResult.date)} · {paymentModeLabel(lastResult.mode)} ·{' '}
                    {lastResult.allocations.length} allocation
                    {lastResult.allocations.length === 1 ? '' : 's'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setLastResult(null)}
                  className="rounded p-1 text-on-surface-variant hover:bg-surface-container"
                  aria-label="Dismiss payment result"
                >
                  <X className="size-4" />
                </button>
              </div>
              <div className="mt-3 grid gap-2 sm:grid-cols-2">
                {lastResult.allocations.map((allocation) => (
                  <div
                    key={allocation.paymentId}
                    className="flex items-center justify-between gap-2 rounded-lg bg-surface-container-lowest px-3 py-2 text-sm"
                  >
                    <button
                      type="button"
                      onClick={() => navigate(`/invoice/${allocation.invoiceId}`)}
                      className="font-semibold text-primary hover:underline"
                    >
                      {allocation.invoiceNumber}
                    </button>
                    <span>{formatCurrency(allocation.amount)}</span>
                    <span className="text-xs text-on-surface-variant">
                      Due {formatCurrency(allocation.invoiceDueAfter)} · {allocation.invoiceStatus}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          ) : null}

          <section className="mb-8 overflow-hidden rounded-xl border border-outline-variant bg-surface-container-lowest shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-outline-variant bg-surface-container-low px-5 py-4">
              <div>
                <h3 className="font-headline-md text-headline-md text-on-surface">Invoices</h3>
                <p className="mt-1 font-label-sm text-label-sm text-on-surface-variant">
                  Automatic payments always allocate from oldest generated invoice first.
                </p>
              </div>
              <div className="flex items-center gap-2 rounded-lg bg-surface-container-high p-1">
                <button
                  type="button"
                  onClick={() => setOrder('newest')}
                  className={cn(
                    'rounded-md px-3 py-1.5 font-label-sm text-label-sm transition-colors',
                    order === 'newest'
                      ? 'bg-surface-container-lowest font-semibold text-primary shadow-sm'
                      : 'text-on-surface-variant hover:text-on-surface'
                  )}
                >
                  Newest first
                </button>
                <button
                  type="button"
                  onClick={() => setOrder('oldest')}
                  className={cn(
                    'rounded-md px-3 py-1.5 font-label-sm text-label-sm transition-colors',
                    order === 'oldest'
                      ? 'bg-surface-container-lowest font-semibold text-primary shadow-sm'
                      : 'text-on-surface-variant hover:text-on-surface'
                  )}
                >
                  Oldest first
                </button>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full min-w-[1000px] border-collapse text-left">
                <thead>
                  <tr className="border-b border-outline-variant bg-surface-container-lowest font-label-sm text-label-sm tracking-wider text-on-surface-variant uppercase">
                    <th className="px-5 py-3.5 font-semibold">Invoice</th>
                    <th className="px-5 py-3.5 font-semibold">Billing Period</th>
                    <th className="px-5 py-3.5 font-semibold">Generated</th>
                    <th className="px-5 py-3.5 font-semibold">Due Date</th>
                    <th className="px-5 py-3.5 text-right font-semibold">Weight (g)</th>
                    <th className="px-5 py-3.5 text-right font-semibold">Total</th>
                    <th className="px-5 py-3.5 text-right font-semibold">Paid</th>
                    <th className="px-5 py-3.5 text-right font-semibold">Due</th>
                    <th className="px-5 py-3.5 text-center font-semibold">Status</th>
                    <th className="px-5 py-3.5 text-right font-semibold">Actions</th>
                  </tr>
                </thead>
                <tbody className="font-body-md text-body-md text-on-surface">
                  {loading ? (
                    <tr>
                      <td colSpan={10} className="px-5 py-10 text-center text-on-surface-variant">
                        Loading invoices...
                      </td>
                    </tr>
                  ) : sortedInvoices.length === 0 ? (
                    <tr>
                      <td colSpan={10} className="px-5 py-10 text-center text-on-surface-variant">
                        No invoices for this customer.
                      </td>
                    </tr>
                  ) : (
                    sortedInvoices.map((invoice) => (
                      <tr
                        key={invoice.id}
                        className="border-b border-outline-variant last:border-b-0 hover:bg-surface-container-low/60"
                      >
                        <td className="px-5 py-4">
                          <div className="flex items-center gap-3">
                            <Avatar variant="invoice" status={invoice.status}>
                              #{invoice.id}
                            </Avatar>
                            <span className="font-label-md text-label-md font-semibold">
                              {invoice.invoiceNumber}
                            </span>
                          </div>
                        </td>
                        <td className="px-5 py-4 text-on-surface-variant">{invoice.period}</td>
                        <td className="px-5 py-4 text-on-surface-variant">
                          {formatDate(invoice.createdAt)}
                        </td>
                        <td className="px-5 py-4 text-on-surface-variant">
                          {invoice.dueDate ? formatDate(invoice.dueDate) : '—'}
                        </td>
                        <td className="px-5 py-4 text-right">
                          {formatWeight(invoice.totalWeight)}
                        </td>
                        <td className="px-5 py-4 text-right font-medium">
                          {formatCurrency(invoice.totalAmount)}
                        </td>
                        <td className="px-5 py-4 text-right text-on-surface-variant">
                          {formatCurrency(invoice.paid)}
                        </td>
                        <td
                          className={cn(
                            'px-5 py-4 text-right font-semibold',
                            invoice.due > 0 ? 'text-destructive' : 'text-on-surface-variant'
                          )}
                        >
                          {formatCurrency(invoice.due)}
                        </td>
                        <td className="px-5 py-4 text-center">
                          <StatusPill status={invoice.status}>{invoice.status}</StatusPill>
                        </td>
                        <td className="px-5 py-4">
                          <div className="flex items-center justify-end gap-2">
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              onClick={() => navigate(`/invoice/${invoice.id}`)}
                              className="gap-1.5 rounded-lg"
                              aria-label={`View ${invoice.invoiceNumber}`}
                            >
                              <Eye className="size-4" />
                              View
                            </Button>
                            {invoice.due > 0 ? (
                              <Button
                                type="button"
                                size="sm"
                                onClick={() => setPayingInvoice(invoice)}
                                className="gap-1.5 rounded-lg"
                                aria-label={`Pay ${invoice.invoiceNumber}`}
                              >
                                <Wallet className="size-4" />
                                Pay
                              </Button>
                            ) : null}
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </section>

          <section className="rounded-xl border border-outline-variant bg-surface-container-lowest shadow-sm">
            <div className="border-b border-outline-variant bg-surface-container-low px-5 py-4">
              <h3 className="font-headline-md text-headline-md text-on-surface">
                Customer Payment History
              </h3>
              <p className="mt-1 font-label-sm text-label-sm text-on-surface-variant">
                Each receipt shows the amount received and the invoices it settled.
              </p>
            </div>

            {receipts.length === 0 ? (
              <div className="px-5 py-10 text-center font-body-md text-body-md text-on-surface-variant">
                No payments recorded for this customer yet.
              </div>
            ) : (
              <div className="divide-y divide-outline-variant">
                {receipts.map((receipt) => {
                  const isExpanded = expandedReceipts.has(receipt.id)
                  const isGrouped = receipt.allocations.length > 1
                  const soleInvoice = receipt.allocations[0]
                  return (
                    <div key={receipt.id} className="px-5 py-4">
                      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-label-md text-label-md font-bold text-on-surface">
                              {formatCurrency(receipt.amount)}
                            </span>
                            <span className="rounded-full bg-surface-container px-2 py-0.5 font-label-sm text-label-sm text-on-surface-variant">
                              Receipt #{receipt.id}
                            </span>
                            {isGrouped ? (
                              <span className="rounded-full bg-primary/10 px-2 py-0.5 font-label-sm text-label-sm font-semibold text-primary">
                                {receipt.allocations.length} invoices
                              </span>
                            ) : soleInvoice ? (
                              <button
                                type="button"
                                onClick={() => navigate(`/invoice/${soleInvoice.invoiceId}`)}
                                className="font-label-sm text-label-sm font-semibold text-primary hover:underline"
                              >
                                {soleInvoice.invoiceNumber}
                              </button>
                            ) : null}
                          </div>
                          <div className="mt-1.5 flex flex-wrap gap-x-3 gap-y-1 font-label-sm text-label-sm text-on-surface-variant">
                            <span>Payment date: {formatDate(receipt.date)}</span>
                            <span>Mode: {paymentModeLabel(receipt.mode)}</span>
                            {receipt.receivedBy ? <span>Recorded by: {receipt.receivedBy}</span> : null}
                            <span>Recorded on: {formatDateTime(receipt.createdAt)}</span>
                          </div>
                          {receipt.notes ? (
                            <p className="mt-1.5 text-sm text-on-surface-variant">
                              Notes: {receipt.notes}
                            </p>
                          ) : null}
                        </div>

                        <div className="flex items-center gap-2 self-end sm:self-start">
                          {isGrouped ? (
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              onClick={() => toggleReceipt(receipt.id)}
                              className="gap-1.5 rounded-lg"
                              aria-label={`${isExpanded ? 'Hide' : 'Show'} allocations for receipt ${receipt.id}`}
                            >
                              <ChevronDown
                                className={cn(
                                  'size-4 transition-transform',
                                  isExpanded && 'rotate-180'
                                )}
                              />
                              Allocations
                            </Button>
                          ) : null}
                          {canManageReceipts ? (
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              onClick={() => setDeleteReceiptId(receipt.id)}
                              className="rounded-lg text-destructive hover:bg-destructive/10 hover:text-destructive"
                              aria-label={`Delete receipt ${receipt.id}`}
                            >
                              <Trash2 className="size-4" />
                            </Button>
                          ) : null}
                        </div>
                      </div>

                      {(isGrouped && isExpanded) || !isGrouped ? (
                        <div className="mt-3 overflow-hidden rounded-lg border border-outline-variant">
                          {receipt.allocations.map((allocation) => (
                            <div
                              key={allocation.paymentId}
                              className="flex flex-wrap items-center justify-between gap-2 border-b border-outline-variant bg-surface-container-lowest px-3 py-2 text-sm last:border-b-0"
                            >
                              <button
                                type="button"
                                onClick={() => navigate(`/invoice/${allocation.invoiceId}`)}
                                className="font-semibold text-primary hover:underline"
                              >
                                {allocation.invoiceNumber}
                              </button>
                              <span className="font-medium">
                                {formatCurrency(allocation.amount)}
                              </span>
                            </div>
                          ))}
                        </div>
                      ) : null}
                    </div>
                  )
                })}
              </div>
            )}
          </section>

          <div className="h-24 md:h-8" />
        </div>
      </main>

      <CustomerPaymentDialog
        open={receiveOpen}
        onOpenChange={setReceiveOpen}
        customerName={customerName}
        totalOutstanding={totals.totalOutstanding}
        openInvoices={openInvoices}
        onSave={handleReceivePayment}
      />

      <PaymentDialog
        open={payingInvoice != null}
        onOpenChange={(open) => {
          if (!open) setPayingInvoice(null)
        }}
        payment={null}
        dueAmount={payingInvoice?.due ?? 0}
        onSave={handleInvoicePayment}
      />

      <AlertDialog
        open={deleteReceiptId != null}
        onOpenChange={(open) => {
          if (!open) setDeleteReceiptId(null)
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete complete receipt?</AlertDialogTitle>
            <AlertDialogDescription>
              {deleteReceipt
                ? `This will delete receipt #${deleteReceipt.id} for ${formatCurrency(deleteReceipt.amount)} and all ${deleteReceipt.allocations.length} invoice allocation${deleteReceipt.allocations.length === 1 ? '' : 's'}. Every affected invoice balance and status will be recalculated. This action cannot be undone.`
                : ''}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={handleConfirmDeleteReceipt}>
              Delete Receipt
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
