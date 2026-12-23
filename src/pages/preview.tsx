import { useState, type ReactNode } from 'react'
import { Link, useParams } from 'react-router-dom'
import { toast } from 'sonner'
import { Clock, Download, ExternalLink, Lock, Pencil, Printer, Tag } from 'lucide-react'
import { TopNav } from '@/components/layout/TopNav'
import { Button } from '@/components/ui/button'
import { LabelEditDialog } from '@/components/labels/LabelEditDialog'
import { LabelPrintCard } from '@/components/labels/LabelPrintCard'
import { ScaledLabelPreview } from '@/components/labels/LabelPaperFrame'
import {
  useAppSettingsQuery,
  useCompanyProfileQuery,
  useLabelQuery,
  useUpdateLabel,
} from '@/hooks/queries'
import { formatCurrency, formatDate, formatDateTime, formatWeight } from '@/lib/format'
import { exportLabelPdf } from '@/lib/documentPdf'
import {
  DEFAULT_LABEL_HEIGHT_MM,
  DEFAULT_LABEL_WIDTH_MM,
  resolveLabelDimensions,
} from '@/lib/labelPresets'
import { runLabelPrint } from '@/lib/printDocument'
import type { Label } from '@/lib/types'

function StatusBadge({ label }: { label: Label }) {
  if (label.invoiceId != null) {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-secondary/10 px-2.5 py-1 font-label-sm text-label-sm font-semibold tracking-wide text-secondary uppercase">
        <Lock className="size-3" />
        Invoiced
      </span>
    )
  }
  if (label.status === 'printed') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-secondary/10 px-2.5 py-1 font-label-sm text-label-sm font-semibold tracking-wide text-secondary uppercase">
        <Printer className="size-3" />
        Printed
      </span>
    )
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-tertiary/10 px-2.5 py-1 font-label-sm text-label-sm font-semibold tracking-wide text-tertiary uppercase">
      <Clock className="size-3" />
      In Queue
    </span>
  )
}

function DetailRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-4 py-3.5">
      <dt className="shrink-0 font-body-md text-body-md text-on-surface-variant">{label}</dt>
      <dd className="min-w-0 text-right font-label-md text-label-md font-semibold text-on-surface">
        {children}
      </dd>
    </div>
  )
}

export function Preview() {
  const { id } = useParams<{ id: string }>()
  const { data: label, isPending: loading } = useLabelQuery(Number(id))
  const { data: company } = useCompanyProfileQuery()
  const { data: settings } = useAppSettingsQuery()
  const updateLabel = useUpdateLabel()
  const [editOpen, setEditOpen] = useState(false)

  const billed = label?.invoiceId != null
  const dims = settings
    ? resolveLabelDimensions(settings.labelPreset, settings.labelWidthMm, settings.labelHeightMm)
    : { widthMm: DEFAULT_LABEL_WIDTH_MM, heightMm: DEFAULT_LABEL_HEIGHT_MM }

  const handlePrint = () => {
    if (!label) return
    if (label.status === 'draft') {
      updateLabel.mutate({ id: label.id, patch: { status: 'printed' } })
    }
    runLabelPrint('printLabel', dims)
  }

  const handlePdf = async () => {
    if (!label) return
    try {
      await exportLabelPdf(label, {
        ...dims,
        company,
        options: settings?.labelOptions,
      })
      toast.success('PDF downloaded')
    } catch {
      toast.error('Failed to generate PDF.')
    }
  }

  if (!label) {
    return (
      <div className="flex h-full flex-col">
        <TopNav title="Label Preview" backTo="/" />
        <main className="flex flex-1 items-center justify-center bg-surface-bright p-8">
          <p className="font-body-md text-body-md text-on-surface-variant">
            {loading ? 'Loading label...' : 'Label not found.'}
          </p>
        </main>
      </div>
    )
  }

  return (
    <div className="flex h-full flex-col">
      <TopNav title="Label Preview" backTo="/" />

      <main className="flex-1 overflow-y-auto bg-surface-bright p-4 md:p-8">
        <div className="mx-auto grid w-full max-w-[1400px] grid-cols-1 items-start gap-6 lg:grid-cols-12">
          <section aria-label="Label details" className="lg:col-span-5">
            <div className="rounded-xl border border-outline-variant bg-surface-container-lowest">
              <div className="border-b border-outline-variant p-5 md:p-6">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="font-headline-md text-headline-md text-on-surface">
                    Label Details
                  </h2>
                  <StatusBadge label={label} />
                </div>
                <div className="mt-5 flex items-center gap-3">
                  <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-primary-container text-on-primary-container">
                    <Tag className="size-5" />
                  </span>
                  <div className="min-w-0">
                    <p className="font-label-sm text-label-sm tracking-wider text-on-surface-variant uppercase">
                      SL No
                    </p>
                    <p className="truncate font-headline-md text-headline-md font-bold text-on-surface">
                      {label.slNo}
                    </p>
                  </div>
                </div>
              </div>

              <dl className="divide-y divide-outline-variant px-5 md:px-6">
                <DetailRow label="Customer">
                  {label.customerName || 'Walk-in Customer'}
                  <span className="ml-1.5 font-normal text-on-surface-variant">
                    #{label.customerId}
                  </span>
                </DetailRow>
                <DetailRow label="Date">{formatDate(label.date)}</DetailRow>
                <DetailRow label="Weight">{formatWeight(label.weight)} g</DetailRow>
                <DetailRow label="Rate">{formatCurrency(label.rate)}/g</DetailRow>
                <DetailRow label="Generated">{formatDateTime(label.createdAt)}</DetailRow>
              </dl>

              <div className="px-5 pt-4 md:px-6">
                <div className="flex items-center justify-between gap-4 rounded-lg border-2 border-outline-variant bg-surface-container-low px-4 py-3.5">
                  <span className="font-label-md text-label-md font-bold tracking-wider text-on-surface uppercase">
                    Grand Total
                  </span>
                  <span className="font-headline-md text-headline-md font-black tracking-tight text-primary">
                    {formatCurrency(label.amount)}
                  </span>
                </div>
              </div>

              {label.invoiceId != null ? (
                <div className="px-5 pt-3 md:px-6">
                  <Link
                    to={`/invoice/${label.invoiceId}`}
                    className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-lg border border-outline-variant bg-surface-container-lowest px-4 font-label-md text-label-md font-semibold text-primary transition-colors hover:bg-surface-container-low"
                  >
                    <ExternalLink className="size-4" />
                    View Invoice
                  </Link>
                </div>
              ) : null}

              <div className="mt-5 flex flex-col gap-3 border-t border-outline-variant p-5 md:p-6">
                <Button
                  type="button"
                  variant="secondary"
                  onClick={handlePrint}
                  className="min-h-[52px] w-full gap-3 rounded-xl font-label-md text-label-md font-bold shadow-sm"
                >
                  <Printer className="size-5" />
                  Print Label
                </Button>
                {billed ? (
                  <Button
                    type="button"
                    variant="outline"
                    disabled
                    className="min-h-[52px] w-full gap-3 rounded-xl border-outline-variant font-label-md text-label-md text-on-surface-variant"
                  >
                    <Lock className="size-5" />
                    Invoiced — Locked
                  </Button>
                ) : (
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setEditOpen(true)}
                    className="min-h-[52px] w-full gap-3 rounded-xl border-outline-variant bg-surface-container-lowest font-label-md text-label-md text-primary hover:bg-surface-container-low hover:text-primary"
                  >
                    <Pencil className="size-5" />
                    Edit Label
                  </Button>
                )}
                <Button
                  type="button"
                  variant="outline"
                  onClick={handlePdf}
                  className="min-h-[52px] w-full gap-3 rounded-xl border-outline-variant bg-surface-container-lowest font-label-md text-label-md text-primary hover:bg-surface-container-low hover:text-primary"
                >
                  <Download className="size-5" />
                  Download PDF
                </Button>
              </div>
            </div>
          </section>

          <section aria-label="Label preview" className="lg:col-span-7">
            <div className="lg:sticky lg:top-6">
              <div className="rounded-xl border border-outline-variant bg-surface-container-lowest p-4 md:p-6">
                <div className="mb-4">
                  <h2 className="font-headline-md text-headline-md text-on-surface">
                    Label Preview
                  </h2>
                  <p className="mt-1 font-body-sm text-body-sm text-on-surface-variant">
                    Scaled to fit for readability. Print and PDF keep the actual label size.
                  </p>
                </div>
                <ScaledLabelPreview
                  label={label}
                  widthMm={dims.widthMm}
                  heightMm={dims.heightMm}
                  options={settings?.labelOptions}
                  company={company}
                  maxHeightPx={460}
                  maxUpscale={3.2}
                  caption="scale"
                />
              </div>
            </div>
          </section>
        </div>
      </main>

      <div id="printLabel" className="hidden" aria-hidden="true">
        <div className="label-sheet">
          <LabelPrintCard
            label={label}
            company={company}
            options={settings?.labelOptions}
            widthMm={dims.widthMm}
            heightMm={dims.heightMm}
          />
        </div>
      </div>

      <LabelEditDialog
        open={editOpen}
        onOpenChange={setEditOpen}
        label={label}
      />
    </div>
  )
}
