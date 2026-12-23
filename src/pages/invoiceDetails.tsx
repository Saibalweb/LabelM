import { useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { toast } from 'sonner'
import {
  ArrowLeft,
  Download,
  MoreVertical,
  Pencil,
  Printer,
  Trash2,
  Wallet,
} from 'lucide-react'
import { TopNav } from '@/components/layout/TopNav'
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
import { StatusPill } from '@/components/ui/status-pill'
import { InvoicePrintCard } from '@/components/invoices/InvoicePrintCard'
import { PaymentDialog } from '@/components/invoices/PaymentDialog'
import { useAppSelector } from '@/store/hooks'
import {
  useAppSettingsQuery,
  useCompanyProfileQuery,
  useDeletePayment,
  useInvoiceQuery,
  useRecordPayment,
  useUpdatePayment,
} from '@/hooks/queries'
import { resolveInvoiceOptions } from '@/lib/documentOptions'
import { resolveCompanyHeader } from '@/lib/invoiceDocument'
import { exportInvoicePdf } from '@/lib/documentPdf'
import { paymentModeLabel } from '@/lib/payment'
import { runInvoicePrint } from '@/lib/printDocument'
import type { InvoicePayment, InvoicePaymentInput } from '@/lib/types'
import { formatCurrency, formatDate } from '@/lib/format'

export { PaymentDialog }

function isSingleAllocationPayment(payment: InvoicePayment): boolean {
  return Math.abs(payment.receiptAmount - payment.amount) < 0.005
}

export function InvoiceDetails() {
  const navigate = useNavigate()
  const { id } = useParams<{ id: string }>()
  const invoiceId = Number(id)
  const { data: invoice, isPending: loading } = useInvoiceQuery(
    Number.isFinite(invoiceId) ? invoiceId : undefined
  )
  const recordPayment = useRecordPayment()
  const updatePayment = useUpdatePayment()
  const deletePayment = useDeletePayment()
  const role = useAppSelector((state) => state.auth.user?.role)
  const canManagePayments = role === 'owner' || role === 'admin'

  const { data: companyProfile } = useCompanyProfileQuery()
  const { data: appSettings } = useAppSettingsQuery()
  const invoiceOptions = resolveInvoiceOptions(appSettings?.invoiceOptions)
  const company = resolveCompanyHeader(invoice?.companySnapshot ?? null, companyProfile ?? null)

  const [paymentOpen, setPaymentOpen] = useState(false)
  const [editingPayment, setEditingPayment] = useState<InvoicePayment | null>(null)
  const [menuFor, setMenuFor] = useState<InvoicePayment | null>(null)
  const [deleteFor, setDeleteFor] = useState<InvoicePayment | null>(null)

  const handleRecordPayment = async (payment: InvoicePaymentInput) => {
    if (!invoice) return
    try {
      await recordPayment.mutateAsync({
        invoiceId: invoice.id,
        payment,
      })
      toast.success('Payment recorded')
    } catch (error) {
      toast.error('Failed to record payment.')
      throw error
    }
  }

  const handleEditPayment = async (payment: InvoicePaymentInput) => {
    if (!invoice || !editingPayment) return
    try {
      await updatePayment.mutateAsync({
        invoiceId: invoice.id,
        paymentId: editingPayment.id,
        payment,
      })
      toast.success('Payment updated')
    } catch (error) {
      toast.error('Failed to update payment.')
      throw error
    }
  }

  const handleConfirmDelete = async () => {
    if (!invoice || !deleteFor) return
    try {
      await deletePayment.mutateAsync({
        invoiceId: invoice.id,
        paymentId: deleteFor.id,
      })
      toast.success('Payment deleted')
      setDeleteFor(null)
    } catch {
      toast.error('Failed to delete payment.')
    }
  }

  const handleDownloadPdf = async () => {
    if (!invoice) return
    try {
      await exportInvoicePdf(invoice, { company, options: invoiceOptions })
      toast.success('PDF downloaded')
    } catch {
      toast.error('Failed to generate PDF.')
    }
  }

  const handlePrint = () => {
    if (!invoice) return
    runInvoicePrint('invoicePrintArea')
  }

  if (!invoice) {
    return (
      <div className="flex h-full flex-col">
        <TopNav title="Invoice Details" backTo="/invoice" />
        <main className="flex flex-1 items-center justify-center bg-surface-bright p-8">
          <p className="font-body-md text-body-md text-on-surface-variant">
            {loading ? 'Loading invoice...' : 'Invoice not found.'}
          </p>
        </main>
      </div>
    )
  }

  return (
    <div className="flex h-full flex-col">
      <TopNav title={invoice.invoiceNumber} backTo="/invoice" />

      <main className="flex-1 overflow-y-auto bg-surface-bright">
        <div className="mx-auto w-full max-w-[1600px] p-4 lg:p-8">
          {/* Header */}
          <header className="mb-6 flex flex-col justify-between gap-4 border-b border-outline-variant bg-surface pb-6 sm:flex-row sm:items-center">
            <div className="flex items-center gap-3">
              <Button
                type="button"
                variant="ghost"
                size="icon-lg"
                onClick={() => navigate('/invoice')}
                className="hidden size-10 rounded-full text-on-surface-variant hover:bg-surface-container-high lg:inline-flex"
                aria-label="Go back"
              >
                <ArrowLeft className="size-5" />
              </Button>
              <h1 className="font-headline-lg text-headline-lg text-on-surface">
                {invoice.invoiceNumber}
              </h1>
            </div>
            <div className="flex flex-wrap items-center gap-3 print:hidden">
              <Button
                type="button"
                variant="outline"
                onClick={handleDownloadPdf}
                className="h-11 gap-2 rounded-lg border-outline-variant bg-surface-container-lowest font-label-md text-label-md text-primary hover:bg-surface-container-low hover:text-primary"
              >
                <Download className="size-5" />
                Download PDF
              </Button>
              <Button
                type="button"
                onClick={handlePrint}
                className="h-11 gap-2 rounded-lg font-label-md text-label-md"
              >
                <Printer className="size-5" />
                Print
              </Button>
            </div>
          </header>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            {/* Left / Main: Invoice Card */}
            <div className="flex flex-col gap-6 lg:col-span-8">
              <div id="invoicePrintArea">
                <div className="invoice-sheet">
                  <InvoicePrintCard
                    invoice={invoice}
                    company={company}
                    options={invoiceOptions}
                  />
                </div>
              </div>
            </div>

            {/* Right: Payment Summary */}
            <div className="lg:col-span-4">
              <div className="sticky top-24 rounded-xl border border-outline-variant bg-surface-container-low p-6 print:hidden">
                <div className="mb-6 flex items-center justify-between">
                  <h3 className="font-headline-md text-headline-md text-on-surface">
                    Payment Status
                  </h3>
                  <StatusPill
                    status={invoice.status}
                    className="px-3 py-1 font-bold tracking-wide uppercase"
                  >
                    {invoice.status}
                  </StatusPill>
                </div>

                <div className="mb-6 rounded border border-outline-variant bg-surface-container-lowest p-5">
                  <div className="mb-4 flex items-end justify-between border-b border-surface-variant pb-4">
                    <span className="font-label-md text-label-md text-on-surface-variant">
                      Due Date
                    </span>
                    <span className="font-label-md text-label-md font-bold text-on-surface">
                      {invoice.dueDate ? formatDate(invoice.dueDate) : '—'}
                    </span>
                  </div>
                  <div className="mb-4 flex items-end justify-between border-b border-surface-variant pb-4">
                    <span className="font-label-md text-label-md text-on-surface-variant">
                      Paid Amount
                    </span>
                    <span className="text-[20px] font-bold text-secondary">
                      {formatCurrency(invoice.paid)}
                    </span>
                  </div>
                  <div className="flex items-end justify-between">
                    <span className="font-label-md text-label-md text-on-surface-variant">
                      Due Amount
                    </span>
                    <span className="text-[24px] font-bold text-destructive">
                      {formatCurrency(invoice.due)}
                    </span>
                  </div>
                </div>

                {invoice.due > 0 ? (
                  <Button
                    type="button"
                    onClick={() => setPaymentOpen(true)}
                    className="mb-8 flex h-[52px] w-full items-center justify-center gap-2 rounded font-label-md text-label-md shadow-sm"
                  >
                    <Wallet className="size-5" />
                    Record Payment
                  </Button>
                ) : (
                  <div className="mb-8 flex h-[52px] items-center justify-center rounded font-label-md text-label-md text-secondary">
                    Fully paid
                  </div>
                )}

                <div>
                  <h4 className="mb-4 border-b border-surface-variant pb-2 font-label-sm text-label-sm tracking-wider text-on-surface-variant uppercase">
                    Payment History
                  </h4>
                  {invoice.payments.length === 0 ? (
                    <p className="font-body-md text-body-md text-on-surface-variant">
                      No payments recorded yet.
                    </p>
                  ) : (
                    <ul className="space-y-4">
                      {invoice.payments.map((payment) => (
                        <li
                          key={payment.id}
                          className="rounded border border-outline-variant bg-surface-container-lowest p-4 text-sm"
                        >
                          <div className="mb-1 flex items-start justify-between gap-2">
                            <span className="font-label-md text-label-md font-bold text-on-surface">
                              {formatCurrency(payment.amount)}
                            </span>
                            <span className="flex items-center gap-1">
                              <span className="font-label-sm text-label-sm text-on-surface-variant">
                                {formatDate(payment.date)}
                              </span>
                              {canManagePayments && isSingleAllocationPayment(payment) ? (
                                <button
                                  type="button"
                                  onClick={() => setMenuFor(payment)}
                                  className="grid size-7 place-items-center rounded-full text-on-surface-variant transition-colors hover:bg-surface-container hover:text-on-surface"
                                  aria-label={`Actions for payment of ${formatCurrency(payment.amount)}`}
                                >
                                  <MoreVertical className="size-4" />
                                </button>
                              ) : null}
                            </span>
                          </div>
                          <div className="flex justify-between gap-2 text-xs text-on-surface-variant">
                            <span className="min-w-0 truncate">
                              {paymentModeLabel(payment.mode)}
                              {payment.receivedBy ? ` · by ${payment.receivedBy}` : ''}
                              {!isSingleAllocationPayment(payment) ? ' · grouped receipt' : ''}
                            </span>
                            {payment.notes ? (
                              <span className="shrink-0 text-right">{payment.notes}</span>
                            ) : null}
                          </div>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      </main>

      <PaymentDialog
        open={paymentOpen}
        onOpenChange={setPaymentOpen}
        payment={null}
        dueAmount={invoice.due}
        onSave={handleRecordPayment}
      />

      <PaymentDialog
        open={editingPayment != null}
        onOpenChange={(open) => {
          if (!open) setEditingPayment(null)
        }}
        payment={editingPayment}
        dueAmount={invoice.due}
        onSave={handleEditPayment}
      />

      <AlertDialog
        open={menuFor != null}
        onOpenChange={(open) => {
          if (!open) setMenuFor(null)
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {menuFor ? formatCurrency(menuFor.amount) : 'Payment'}
            </AlertDialogTitle>
            <AlertDialogDescription>
              Choose an action for this payment.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <div className="grid gap-2">
            <Button
              type="button"
              variant="outline"
              className="w-full"
              onClick={() => {
                const payment = menuFor
                setMenuFor(null)
                if (payment) setEditingPayment(payment)
              }}
            >
              <Pencil className="size-4" />
              Edit payment
            </Button>
            <Button
              type="button"
              variant="destructive"
              className="w-full"
              onClick={() => {
                setDeleteFor(menuFor)
                setMenuFor(null)
              }}
            >
              <Trash2 className="size-4" />
              Delete payment
            </Button>
          </div>
          <AlertDialogFooter>
            <AlertDialogCancel>Close</AlertDialogCancel>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog
        open={deleteFor != null}
        onOpenChange={(open) => {
          if (!open) setDeleteFor(null)
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete payment?</AlertDialogTitle>
            <AlertDialogDescription>
              {deleteFor
                ? `This will remove the ${formatCurrency(deleteFor.amount)} payment recorded on ${formatDate(deleteFor.date)} and update the invoice balance. This action cannot be undone.`
                : ''}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={handleConfirmDelete}>
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}