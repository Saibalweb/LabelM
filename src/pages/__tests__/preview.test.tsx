import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { Preview } from '@/pages/preview'
import { DEFAULT_INVOICE_OPTIONS, DEFAULT_LABEL_OPTIONS } from '@/lib/documentOptions'
import type { AppSettings, Label } from '@/lib/types'

const hooks = vi.hoisted(() => ({
  useLabelQuery: vi.fn(),
  useCompanyProfileQuery: vi.fn(),
  useAppSettingsQuery: vi.fn(),
  useUpdateLabel: vi.fn(),
}))

vi.mock('@/hooks/queries', () => ({
  useLabelQuery: hooks.useLabelQuery,
  useCompanyProfileQuery: hooks.useCompanyProfileQuery,
  useAppSettingsQuery: hooks.useAppSettingsQuery,
  useUpdateLabel: hooks.useUpdateLabel,
}))

vi.mock('@/components/layout/TopNav', () => ({
  TopNav: ({ title }: { title?: string }) => <div>{title}</div>,
}))

vi.mock('@/components/labels/LabelEditDialog', () => ({
  LabelEditDialog: () => null,
}))

const printMock = vi.hoisted(() => ({ runLabelPrint: vi.fn() }))
vi.mock('@/lib/printDocument', () => ({
  runLabelPrint: printMock.runLabelPrint,
}))

const pdfMock = vi.hoisted(() => ({ exportLabelPdf: vi.fn() }))
vi.mock('@/lib/documentPdf', () => ({
  exportLabelPdf: pdfMock.exportLabelPdf,
}))

const settings: AppSettings = {
  labelPreset: '50.8x25.4',
  labelWidthMm: 50.8,
  labelHeightMm: 25.4,
  invoicePrefix: 'INV',
  autoMarkPrinted: false,
  labelOptions: DEFAULT_LABEL_OPTIONS,
  invoiceOptions: DEFAULT_INVOICE_OPTIONS,
}

const label: Label = {
  id: 1,
  slNo: '26000127',
  customerId: 7,
  customerName: 'Acme Trading',
  date: '2026-09-25',
  weight: 5,
  rate: 100,
  amount: 500,
  status: 'draft',
  invoiceId: null,
  createdAt: '2026-09-25T10:30:00Z',
}

const updateMutate = vi.fn()

function renderPreview() {
  return render(
    <MemoryRouter initialEntries={['/preview/1']}>
      <Routes>
        <Route path="/preview/:id" element={<Preview />} />
        <Route path="/invoice/:id" element={<div>Invoice page</div>} />
      </Routes>
    </MemoryRouter>
  )
}

beforeEach(() => {
  vi.clearAllMocks()
  hooks.useLabelQuery.mockReturnValue({ data: label, isPending: false })
  hooks.useCompanyProfileQuery.mockReturnValue({ data: null })
  hooks.useAppSettingsQuery.mockReturnValue({ data: settings })
  hooks.useUpdateLabel.mockReturnValue({ mutate: updateMutate })
  pdfMock.exportLabelPdf.mockResolvedValue(undefined)
})

describe('Label Preview page', () => {
  it('shows label details first and the scaled preview after it', () => {
    const { container } = renderPreview()
    const details = screen.getByRole('region', { name: 'Label details' })
    const preview = screen.getByRole('region', { name: 'Label preview' })

    expect(
      details.compareDocumentPosition(preview) & Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy()
    expect(container.querySelector('.grid')).toHaveClass('lg:grid-cols-12')

    expect(within(details).getByText('26000127')).toBeInTheDocument()
    expect(within(details).getByText('Acme Trading')).toBeInTheDocument()
    expect(within(details).getByText('#7')).toBeInTheDocument()
    expect(within(details).getByText('In Queue')).toBeInTheDocument()
    expect(within(details).getByText('5.00 g')).toBeInTheDocument()
    expect(within(details).getByText('₹100.00/g')).toBeInTheDocument()
    expect(within(details).getByText('₹500.00')).toBeInTheDocument()

    expect(within(preview).getByText(/50\.8 × 25\.4 mm/)).toBeInTheDocument()
    expect(within(preview).getByText('Acme Trading')).toBeInTheDocument()
    expect(within(preview).getByRole('img', { name: 'Barcode 26000127' })).toBeInTheDocument()
  })

  it('keeps a hidden true-size print target for printing', () => {
    renderPreview()
    const printArea = document.getElementById('printLabel')
    expect(printArea).toHaveClass('hidden')
    expect(printArea).toHaveAttribute('aria-hidden', 'true')

    const card = printArea?.querySelector('.label-sheet .label-print-root') as HTMLElement
    expect(card).toBeTruthy()
    expect(card.style.width).toBe('50.8mm')
    expect(card.style.height).toBe('25.4mm')
    expect(card.parentElement?.style.transform).toBe('')
  })

  it('prints and marks a draft label as printed', async () => {
    const user = userEvent.setup()
    renderPreview()

    await user.click(screen.getByRole('button', { name: 'Print Label' }))

    expect(updateMutate).toHaveBeenCalledWith({ id: 1, patch: { status: 'printed' } })
    expect(printMock.runLabelPrint).toHaveBeenCalledWith('printLabel', {
      widthMm: 50.8,
      heightMm: 25.4,
    })
  })

  it('exports the label PDF at the configured size', async () => {
    const user = userEvent.setup()
    renderPreview()

    await user.click(screen.getByRole('button', { name: 'Download PDF' }))

    expect(pdfMock.exportLabelPdf).toHaveBeenCalledWith(
      label,
      expect.objectContaining({ widthMm: 50.8, heightMm: 25.4 })
    )
  })

  it('locks billed labels and links to the invoice', () => {
    hooks.useLabelQuery.mockReturnValue({
      data: { ...label, status: 'printed', invoiceId: 42 },
      isPending: false,
    })
    renderPreview()
    const details = screen.getByRole('region', { name: 'Label details' })

    expect(within(details).getByText('Invoiced')).toBeInTheDocument()
    expect(within(details).queryByRole('button', { name: 'Edit Label' })).not.toBeInTheDocument()
    expect(within(details).getByRole('button', { name: 'Invoiced — Locked' })).toBeDisabled()
    expect(within(details).getByRole('link', { name: /View Invoice/i })).toHaveAttribute(
      'href',
      '/invoice/42'
    )
  })
})
