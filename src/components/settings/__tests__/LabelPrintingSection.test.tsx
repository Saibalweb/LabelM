import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { LabelPrintingSection } from '@/components/settings/LabelPrintingSection'
import { DEFAULT_INVOICE_OPTIONS, DEFAULT_LABEL_OPTIONS } from '@/lib/documentOptions'
import type { AppSettings } from '@/lib/types'

const hooks = vi.hoisted(() => ({
  useAppSettingsQuery: vi.fn(),
  useCompanyProfileQuery: vi.fn(),
  useUpdateAppSettings: vi.fn(),
}))

vi.mock('@/hooks/queries', () => ({
  useAppSettingsQuery: hooks.useAppSettingsQuery,
  useCompanyProfileQuery: hooks.useCompanyProfileQuery,
  useUpdateAppSettings: hooks.useUpdateAppSettings,
}))

vi.mock('@/components/labels/LabelPaperFrame', () => ({
  ScaledLabelPreview: () => <div data-testid="label-preview" />,
}))

const mutateAsync = vi.fn()

function settings(labelOptions: Partial<AppSettings['labelOptions']>): AppSettings {
  return {
    labelPreset: '50x50',
    labelWidthMm: 50,
    labelHeightMm: 50,
    invoicePrefix: 'INV',
    autoMarkPrinted: false,
    labelOptions: { ...DEFAULT_LABEL_OPTIONS, ...labelOptions },
    invoiceOptions: DEFAULT_INVOICE_OPTIONS,
  }
}

function switchFor(dialog: HTMLElement, label: string) {
  const row = within(dialog).getByText(label).closest('div')
  if (!row) throw new Error(`No toggle row for ${label}`)
  return within(row).getByRole('switch')
}

async function openEditor() {
  const user = userEvent.setup()
  render(<LabelPrintingSection canEdit />)
  await user.click(screen.getByRole('button', { name: 'Edit' }))
  const dialog = await screen.findByRole('dialog')
  return { user, dialog }
}

beforeEach(() => {
  vi.clearAllMocks()
  mutateAsync.mockResolvedValue(settings({}))
  hooks.useCompanyProfileQuery.mockReturnValue({ data: null })
  hooks.useUpdateAppSettings.mockReturnValue({ mutateAsync, isPending: false })
})

describe('LabelPrintingSection', () => {
  it('keeps the barcode on when SL No is turned off', async () => {
    hooks.useAppSettingsQuery.mockReturnValue({
      data: settings({ showSlNo: true, showBarcode: true }),
    })
    const { user, dialog } = await openEditor()
    const slSwitch = switchFor(dialog, 'SL No')
    const barcodeSwitch = switchFor(dialog, 'Barcode')

    await user.click(slSwitch)

    expect(slSwitch).not.toBeChecked()
    expect(barcodeSwitch).toBeChecked()

    await user.click(screen.getByRole('button', { name: /Save settings/i }))

    expect(mutateAsync).toHaveBeenCalledWith(
      expect.objectContaining({
        labelOptions: expect.objectContaining({ showSlNo: false, showBarcode: true }),
      })
    )
  })

  it('turns the barcode on without forcing SL No on', async () => {
    hooks.useAppSettingsQuery.mockReturnValue({
      data: settings({ showSlNo: false, showBarcode: false }),
    })
    const { user, dialog } = await openEditor()
    const slSwitch = switchFor(dialog, 'SL No')
    const barcodeSwitch = switchFor(dialog, 'Barcode')

    await user.click(barcodeSwitch)

    expect(barcodeSwitch).toBeChecked()
    expect(slSwitch).not.toBeChecked()

    await user.click(screen.getByRole('button', { name: /Save settings/i }))

    expect(mutateAsync).toHaveBeenCalledWith(
      expect.objectContaining({
        labelOptions: expect.objectContaining({ showSlNo: false, showBarcode: true }),
      })
    )
  })

  it('saves the 2x1 preset and shows the compact layout note', async () => {
    hooks.useAppSettingsQuery.mockReturnValue({ data: settings({}) })
    const { user, dialog } = await openEditor()

    await user.selectOptions(within(dialog).getByRole('combobox'), '50.8x25.4')

    expect(within(dialog).getByLabelText(/Width \(mm\)/i)).toHaveValue(50.8)
    expect(within(dialog).getByLabelText(/Height \(mm\)/i)).toHaveValue(25.4)
    expect(within(dialog).getByText(/Compact 2 × 1 layout/i)).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /Save settings/i }))

    expect(mutateAsync).toHaveBeenCalledWith(
      expect.objectContaining({
        labelPreset: '50.8x25.4',
        labelWidthMm: 50.8,
        labelHeightMm: 25.4,
      })
    )
  })
})
