import { useEffect, useState, type ReactNode } from 'react'
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { formatCurrency, todayInputValue } from '@/lib/format'
import {
  PAYMENT_MODE_OPTIONS,
  newPaymentRequestId,
  previewOldestAllocation,
} from '@/lib/payment'
import type {
  Invoice,
  InvoicePayment,
  InvoicePaymentInput,
  PaymentMode,
} from '@/lib/types'
import { cn } from '@/lib/utils'

interface PaymentFieldsProps {
  amount: string
  onAmountChange: (value: string) => void
  maxAmount: number
  fullAmount: boolean
  onFullAmountChange: (value: boolean) => void
  fullAmountLabel: string
  showFullAmount?: boolean
  date: string
  onDateChange: (value: string) => void
  mode: PaymentMode
  onModeChange: (value: PaymentMode) => void
  notes: string
  onNotesChange: (value: string) => void
  error: string
  disabled?: boolean
  extra?: ReactNode
}

function PaymentFields({
  amount,
  onAmountChange,
  maxAmount,
  fullAmount,
  onFullAmountChange,
  fullAmountLabel,
  showFullAmount = true,
  date,
  onDateChange,
  mode,
  onModeChange,
  notes,
  onNotesChange,
  error,
  disabled,
  extra,
}: PaymentFieldsProps) {
  return (
    <div className="grid gap-5 py-2">
      <div className="grid gap-2">
        <Label htmlFor="payment-amount">Amount (₹)</Label>
        <Input
          id="payment-amount"
          type="number"
          inputMode="decimal"
          min={0}
          max={maxAmount}
          step="0.01"
          value={amount}
          disabled={disabled || fullAmount}
          onChange={(e) => onAmountChange(e.target.value)}
          className="h-11 px-4 text-base"
          autoFocus
        />
        {showFullAmount ? (
          <label className="flex cursor-pointer items-center gap-2 font-body-md text-body-md text-on-surface-variant">
            <input
              type="checkbox"
              checked={fullAmount}
              onChange={(e) => onFullAmountChange(e.target.checked)}
              className="size-4 accent-primary"
            />
            <span>
              {fullAmountLabel} —{' '}
              <span className="font-semibold text-primary">{formatCurrency(maxAmount)}</span>
            </span>
          </label>
        ) : null}
        {error ? <p className="text-sm text-destructive">{error}</p> : null}
        {extra}
      </div>

      <div className="grid gap-2">
        <Label htmlFor="payment-date">Payment Date</Label>
        <Input
          id="payment-date"
          type="date"
          value={date}
          disabled={disabled}
          onChange={(e) => onDateChange(e.target.value)}
          className="h-11 px-4 text-base"
        />
      </div>

      <div className="grid gap-2">
        <Label>Payment Mode</Label>
        <div className="grid grid-cols-2 gap-2">
          {PAYMENT_MODE_OPTIONS.map((item) => (
            <button
              key={item.value}
              type="button"
              disabled={disabled}
              onClick={() => onModeChange(item.value)}
              className={cn(
                'h-10 rounded-lg border font-label-sm text-label-sm transition-colors disabled:opacity-60',
                mode === item.value
                  ? 'border-primary bg-primary-container text-on-primary-container'
                  : 'border-outline-variant hover:bg-surface-container-low'
              )}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      <div className="grid gap-2">
        <Label htmlFor="payment-notes">Notes (Optional)</Label>
        <textarea
          id="payment-notes"
          value={notes}
          disabled={disabled}
          onChange={(e) => onNotesChange(e.target.value)}
          placeholder="Add internal notes..."
          className="min-h-[90px] w-full resize-none rounded-lg border border-input bg-transparent px-3 py-2 text-base outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 md:text-sm"
        />
      </div>
    </div>
  )
}

function errorMessage(error: unknown): string {
  return error instanceof Error && error.message
    ? error.message
    : 'Failed to save payment. Please try again.'
}

interface PaymentDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  payment: InvoicePayment | null
  dueAmount: number
  onSave: (payment: InvoicePaymentInput) => void | Promise<void>
}

export function PaymentDialog({
  open,
  onOpenChange,
  payment,
  dueAmount,
  onSave,
}: PaymentDialogProps) {
  const isEditing = payment != null
  const maxAmount = dueAmount + (payment?.amount ?? 0)
  const [amount, setAmount] = useState('')
  const [date, setDate] = useState(todayInputValue())
  const [mode, setMode] = useState<PaymentMode>('cash')
  const [notes, setNotes] = useState('')
  const [error, setError] = useState('')
  const [fullAmount, setFullAmount] = useState(false)
  const [saving, setSaving] = useState(false)
  const [requestId, setRequestId] = useState(newPaymentRequestId)

  useEffect(() => {
    if (!open) return
    setAmount(payment ? String(payment.amount) : '')
    setDate(payment?.date ?? todayInputValue())
    setMode(payment?.mode ?? 'cash')
    setNotes(payment?.notes ?? '')
    setError('')
    setFullAmount(false)
    setSaving(false)
    setRequestId(newPaymentRequestId())
  }, [open, payment, dueAmount])

  const handleSave = async () => {
    const value = Number(amount)
    if (!amount || Number.isNaN(value) || value <= 0) {
      setError('Enter a valid amount greater than zero.')
      return
    }
    if (value > maxAmount) {
      setError(`Amount cannot exceed the due amount of ${formatCurrency(maxAmount)}.`)
      return
    }
    setSaving(true)
    setError('')
    try {
      await onSave({
        amount: value,
        date,
        mode,
        notes: notes.trim() || null,
        requestId: isEditing ? undefined : requestId,
      })
      onOpenChange(false)
      setNotes('')
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{isEditing ? 'Edit Payment' : 'Record Payment'}</DialogTitle>
        </DialogHeader>

        <PaymentFields
          amount={amount}
          onAmountChange={(value) => {
            setAmount(value)
            setFullAmount(false)
            setError('')
          }}
          maxAmount={maxAmount}
          fullAmount={fullAmount}
          onFullAmountChange={(checked) => {
            setFullAmount(checked)
            if (checked) {
              setAmount(String(maxAmount))
              setError('')
            }
          }}
          fullAmountLabel="Pay full remaining amount"
          showFullAmount={!isEditing}
          date={date}
          onDateChange={setDate}
          mode={mode}
          onModeChange={setMode}
          notes={notes}
          onNotesChange={setNotes}
          error={error}
          disabled={saving}
        />

        <DialogFooter className="gap-2 sm:gap-2">
          <DialogClose asChild>
            <Button type="button" variant="outline" disabled={saving}>
              Cancel
            </Button>
          </DialogClose>
          <Button type="button" onClick={handleSave} disabled={saving}>
            {saving ? 'Saving…' : isEditing ? 'Save Changes' : 'Save Payment'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

interface CustomerPaymentDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  customerName: string
  totalOutstanding: number
  openInvoices: Invoice[]
  onSave: (payment: InvoicePaymentInput) => void | Promise<void>
}

export function CustomerPaymentDialog({
  open,
  onOpenChange,
  customerName,
  totalOutstanding,
  openInvoices,
  onSave,
}: CustomerPaymentDialogProps) {
  const maxAmount = totalOutstanding
  const [amount, setAmount] = useState('')
  const [date, setDate] = useState(todayInputValue())
  const [mode, setMode] = useState<PaymentMode>('cash')
  const [notes, setNotes] = useState('')
  const [error, setError] = useState('')
  const [fullAmount, setFullAmount] = useState(false)
  const [saving, setSaving] = useState(false)
  const [requestId, setRequestId] = useState(newPaymentRequestId)

  useEffect(() => {
    if (!open) return
    setAmount('')
    setDate(todayInputValue())
    setMode('cash')
    setNotes('')
    setError('')
    setFullAmount(false)
    setSaving(false)
    setRequestId(newPaymentRequestId())
  }, [open])

  const numericAmount = Number(amount)
  const preview = previewOldestAllocation(openInvoices, numericAmount)
  const previewTotal = preview.reduce((sum, row) => sum + row.allocated, 0)
  const exceeds = numericAmount > maxAmount

  const handleSave = async () => {
    const value = Number(amount)
    if (!amount || Number.isNaN(value) || value <= 0) {
      setError('Enter a valid amount greater than zero.')
      return
    }
    if (value > maxAmount) {
      setError(`Amount cannot exceed the outstanding due of ${formatCurrency(maxAmount)}.`)
      return
    }
    setSaving(true)
    setError('')
    try {
      await onSave({
        amount: value,
        date,
        mode,
        notes: notes.trim() || null,
        requestId,
      })
      onOpenChange(false)
      setNotes('')
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Receive Payment — {customerName}</DialogTitle>
        </DialogHeader>

        <PaymentFields
          amount={amount}
          onAmountChange={(value) => {
            setAmount(value)
            setFullAmount(false)
            setError('')
          }}
          maxAmount={maxAmount}
          fullAmount={fullAmount}
          onFullAmountChange={(checked) => {
            setFullAmount(checked)
            if (checked) {
              setAmount(String(maxAmount))
              setError('')
            }
          }}
          fullAmountLabel="Pay full outstanding"
          date={date}
          onDateChange={setDate}
          mode={mode}
          onModeChange={setMode}
          notes={notes}
          onNotesChange={setNotes}
          error={error}
          disabled={saving}
          extra={
            numericAmount > 0 && Number.isFinite(numericAmount) ? (
              <div
                className="rounded-lg border border-outline-variant bg-surface-container-low p-3"
                data-testid="payment-allocation-preview"
              >
                <div className="mb-2 flex items-center justify-between text-xs font-semibold tracking-wide text-on-surface-variant uppercase">
                  <span>Oldest-first allocation preview</span>
                  <span>{formatCurrency(previewTotal)}</span>
                </div>
                {exceeds ? (
                  <p className="mb-2 text-xs text-destructive">
                    Amount is {formatCurrency(numericAmount - previewTotal)} above total outstanding.
                  </p>
                ) : null}
                <div className="space-y-1.5">
                  {preview.map((row) => (
                    <div
                      key={row.invoiceId}
                      className="flex items-center justify-between gap-2 text-xs text-on-surface"
                    >
                      <span className="truncate font-medium">{row.invoiceNumber}</span>
                      <span className="text-on-surface-variant">
                        Due {formatCurrency(row.due)}
                      </span>
                      <span className="font-semibold">{formatCurrency(row.allocated)}</span>
                    </div>
                  ))}
                </div>
                <p className="mt-2 text-[11px] text-on-surface-variant">
                  Allocation is confirmed atomically when you save.
                </p>
              </div>
            ) : null
          }
        />

        <DialogFooter className="gap-2 sm:gap-2">
          <DialogClose asChild>
            <Button type="button" variant="outline" disabled={saving}>
              Cancel
            </Button>
          </DialogClose>
          <Button type="button" onClick={handleSave} disabled={saving}>
            {saving ? 'Saving…' : 'Save Payment'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
