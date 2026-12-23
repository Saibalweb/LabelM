import { formatCurrency, formatDate, formatWeight } from '@/lib/format'
import type { InvoiceAccountSummary } from '@/lib/types'

function SummaryRow({
  label,
  value,
  emphasized = false,
}: {
  label: string
  value: string
  emphasized?: boolean
}) {
  return (
    <div
      className={
        emphasized
          ? 'flex items-center justify-between gap-4 border-t-2 border-primary/30 pt-3'
          : 'flex items-center justify-between gap-4 border-b border-surface-variant py-1.5 last:border-b-0'
      }
    >
      <span
        className={
          emphasized
            ? 'font-label-md text-label-md font-bold text-on-surface'
            : 'font-label-md text-label-md text-on-surface-variant'
        }
      >
        {label}
      </span>
      <span
        className={
          emphasized
            ? 'text-lg font-bold text-primary'
            : 'font-label-md text-label-md font-bold text-on-surface'
        }
      >
        {value}
      </span>
    </div>
  )
}

export function InvoiceAccountSummarySection({
  summary,
  asOf = new Date().toISOString(),
}: {
  summary: InvoiceAccountSummary
  asOf?: string
}) {
  return (
    <section
      className="mt-8 border-t-2 border-outline-variant pt-5"
      data-testid="invoice-account-summary"
      aria-label="Account summary"
    >
      <div className="mb-4 flex flex-wrap items-end justify-between gap-2">
        <div>
          <h3 className="font-label-md text-label-md font-bold tracking-wide text-on-surface uppercase">
            Account Summary
          </h3>
          <p className="mt-0.5 font-label-sm text-label-sm text-on-surface-variant">
            Previous invoices plus this invoice, updated with the latest payments.
          </p>
        </div>
        <p className="font-label-sm text-label-sm text-on-surface-variant">
          Account summary as of {formatDate(asOf)}
        </p>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <div className="rounded-lg border border-outline-variant bg-surface-container-low/40 p-4">
          <h4 className="mb-2 font-label-sm text-label-sm font-semibold tracking-wide text-on-surface-variant uppercase">
            Previous Invoices
          </h4>
          <SummaryRow
            label="Previous Total Weight"
            value={`${formatWeight(summary.previousTotalWeight)} g`}
          />
          <SummaryRow
            label="Previous Total Billed"
            value={formatCurrency(summary.previousTotalAmount)}
          />
          <SummaryRow
            label="Previous Payments Received"
            value={formatCurrency(summary.previousTotalPaid)}
          />
          <SummaryRow
            label="Previous Remaining Due"
            value={formatCurrency(summary.previousTotalDue)}
          />
        </div>

        <div className="rounded-lg border border-outline-variant bg-surface-container-low/40 p-4">
          <h4 className="mb-2 font-label-sm text-label-sm font-semibold tracking-wide text-on-surface-variant uppercase">
            Current Invoice
          </h4>
          <SummaryRow
            label="Current Invoice Weight"
            value={`${formatWeight(summary.currentTotalWeight)} g`}
          />
          <SummaryRow
            label="Current Invoice Total"
            value={formatCurrency(summary.currentTotalAmount)}
          />
          <SummaryRow
            label="Current Invoice Paid"
            value={formatCurrency(summary.currentPaid)}
          />
          <SummaryRow
            label="Current Invoice Remaining"
            value={formatCurrency(summary.currentDue)}
          />
        </div>
      </div>

      <div className="mt-4 rounded-lg border border-primary/30 bg-primary/5 p-4">
        <SummaryRow
          label="Total Remaining Payment"
          value={formatCurrency(summary.totalRemaining)}
          emphasized
        />
      </div>
    </section>
  )
}
