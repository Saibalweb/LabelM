import { describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import { LabelPrintCard } from '@/components/labels/LabelPrintCard'
import { DEFAULT_LABEL_OPTIONS } from '@/lib/documentOptions'
import type { CompanyProfile, Label } from '@/lib/types'

const label: Label = {
  id: 1,
  slNo: 'LBL-0127',
  customerId: 7,
  customerName: 'Bapi Da Enterprise',
  date: '2026-09-25',
  weight: 5,
  rate: 100,
  amount: 12500,
  status: 'draft',
  invoiceId: null,
  createdAt: '2026-09-25T10:30:00Z',
}

const company: CompanyProfile = {
  companyName: 'Maira 3D Cam',
  tagline: 'Direct Castable',
  address: '136 Tarak Pramanick Road, Kolkata',
  contactPerson: 'Kadir Ali',
  phones: [
    { id: 'owner', label: 'Owner', value: '9543166067', showOnLabel: false, showOnInvoice: true },
    { id: 'office', label: 'Office', value: '9831410835', showOnLabel: true, showOnInvoice: true },
  ],
  email: 'maira3dcam78@gmail.com',
  website: null,
  gstNumber: '19ABCDE1234F1Z5',
  logoUrl: null,
}

describe('LabelPrintCard', () => {
  it('renders the default field set at 50x50mm', () => {
    render(<LabelPrintCard label={label} company={company} widthMm={50} heightMm={50} />)
    expect(screen.getByText(/Maira 3D Cam/i)).toBeVisible()
    expect(screen.getByText(/Bapi Da Enterprise/i)).toBeVisible()
    expect(screen.getByText('LBL-0127')).toBeVisible()
    expect(screen.getByRole('img', { name: 'Barcode LBL-0127' })).toBeVisible()
    expect(screen.getByText('₹12,500.00')).toBeVisible()
    // rate keeps its hidden slot; barcode mode drops empty phone/address slots
    expect(screen.getByText(/RATE:/i)).not.toBeVisible()
    expect(screen.queryByText('9543166067')).not.toBeInTheDocument()
    expect(screen.queryByText(/TEL: 9831410835/i)).not.toBeInTheDocument()
    expect(screen.queryByText(/Tarak Pramanick/i)).not.toBeInTheDocument()
  })

  it('hides fields disabled in label options', () => {
    render(
      <LabelPrintCard
        label={label}
        company={company}
        options={{
          ...DEFAULT_LABEL_OPTIONS,
          showCompanyName: false,
          showSlNo: false,
          showBarcode: false,
          showAmount: false,
        }}
        widthMm={50}
        heightMm={50}
      />
    )
    expect(screen.getByText(/Maira 3D Cam/i)).not.toBeVisible()
    expect(screen.getByText('LBL-0127')).not.toBeVisible()
    expect(screen.getByText('₹12,500.00')).not.toBeVisible()
    expect(screen.getByText(/Bapi Da Enterprise/i)).toBeVisible()
  })

  it('renders only the phone flagged for the label', () => {
    render(
      <LabelPrintCard
        label={label}
        company={company}
        options={{ ...DEFAULT_LABEL_OPTIONS, showPhone: true }}
        widthMm={50}
        heightMm={50}
      />
    )
    expect(screen.getByText(/TEL: 9831410835/i)).toBeVisible()
    expect(screen.queryByText('9543166067')).not.toBeInTheDocument()
  })

  it('renders the company address when enabled', () => {
    render(
      <LabelPrintCard
        label={label}
        company={company}
        options={{ ...DEFAULT_LABEL_OPTIONS, showAddress: true }}
        widthMm={50}
        heightMm={50}
      />
    )
    expect(screen.getByText(/Tarak Pramanick/i)).toBeVisible()
  })

  it('uses the drawn serial box when the barcode is disabled', () => {
    render(
      <LabelPrintCard
        label={label}
        company={company}
        options={{ ...DEFAULT_LABEL_OPTIONS, showBarcode: false }}
        widthMm={50}
        heightMm={50}
      />
    )
    expect(screen.queryByRole('img')).not.toBeInTheDocument()
    expect(screen.getByText('Serial No.')).toBeVisible()
    expect(screen.getByText('LBL-0127')).toBeVisible()
  })

  it('renders the barcode without any serial text when SL No is hidden', () => {
    render(
      <LabelPrintCard
        label={label}
        company={company}
        options={{ ...DEFAULT_LABEL_OPTIONS, showSlNo: false, showBarcode: true }}
        widthMm={50}
        heightMm={50}
      />
    )
    expect(screen.getByRole('img', { name: 'Barcode LBL-0127' })).toBeVisible()
    expect(screen.queryByText('Serial No.')).not.toBeInTheDocument()
    expect(screen.queryByText('LBL-0127')).not.toBeInTheDocument()
  })

  it('renders the serial box without a barcode when only SL No is on', () => {
    render(
      <LabelPrintCard
        label={label}
        company={company}
        options={{ ...DEFAULT_LABEL_OPTIONS, showSlNo: true, showBarcode: false }}
        widthMm={50}
        heightMm={50}
      />
    )
    expect(screen.queryByRole('img')).not.toBeInTheDocument()
    expect(screen.getByText('Serial No.')).toBeVisible()
    expect(screen.getByText('LBL-0127')).toBeVisible()
  })

  it('hides both the serial box and barcode when both options are off', () => {
    render(
      <LabelPrintCard
        label={label}
        company={company}
        options={{ ...DEFAULT_LABEL_OPTIONS, showSlNo: false, showBarcode: false }}
        widthMm={50}
        heightMm={50}
      />
    )
    expect(screen.queryByRole('img')).not.toBeInTheDocument()
    expect(screen.getByText('Serial No.')).not.toBeVisible()
    expect(screen.getByText('LBL-0127')).not.toBeVisible()
    expect(screen.getByText(/Bapi Da Enterprise/i)).toBeVisible()
  })

  it('falls back to the serial text when the value cannot be encoded', () => {
    const longSlNo = `LBL-${'9'.repeat(45)}`
    render(<LabelPrintCard label={{ ...label, slNo: longSlNo }} widthMm={50} heightMm={50} />)
    expect(screen.queryByRole('img')).not.toBeInTheDocument()
    expect(screen.getByText('Serial No.')).toBeVisible()
    expect(screen.getByText(longSlNo)).toBeVisible()
  })

  it('uses the two-column layout for landscape labels', () => {
    const { container } = render(
      <LabelPrintCard label={label} company={company} widthMm={100} heightMm={50} />
    )
    expect(container.querySelector('.divide-x-2')).not.toBeNull()
    expect(screen.getByRole('img', { name: 'Barcode LBL-0127' })).toBeVisible()
  })

  it('renders a landscape barcode-only label without serial text', () => {
    const { container } = render(
      <LabelPrintCard
        label={label}
        company={company}
        options={{ ...DEFAULT_LABEL_OPTIONS, showSlNo: false, showBarcode: true }}
        widthMm={100}
        heightMm={50}
      />
    )
    expect(container.querySelector('.divide-x-2')).not.toBeNull()
    expect(screen.getByRole('img', { name: 'Barcode LBL-0127' })).toBeVisible()
    expect(screen.queryByText('Serial No.')).not.toBeInTheDocument()
    expect(screen.queryByText('LBL-0127')).not.toBeInTheDocument()
  })

  it('falls back to a walk-in customer and default company name', () => {
    render(<LabelPrintCard label={{ ...label, customerName: null }} widthMm={50} heightMm={50} />)
    expect(screen.getByText(/Walk-in Customer/i)).toBeVisible()
    expect(screen.getByText(/My Company/i)).toBeVisible()
  })

  describe('compact 2x1 layout', () => {
    const compactLabel: Label = { ...label, slNo: '26000007' }

    it('fits mandatory fields, amount and barcode at 50.8x25.4mm', () => {
      const { container } = render(
        <LabelPrintCard label={compactLabel} company={company} widthMm={50.8} heightMm={25.4} />
      )
      expect(screen.getByText('Company')).toBeVisible()
      expect(screen.getByText('Customer')).toBeVisible()
      expect(screen.getByText(/Maira 3D Cam/i)).toBeVisible()
      expect(screen.getByText(/Bapi Da Enterprise/i)).toBeVisible()
      expect(screen.getByText(/2026/)).toBeVisible()
      expect(screen.getByText(/5\.00/)).toBeVisible()
      expect(screen.getByText('₹12,500.00')).toBeVisible()
      expect(screen.getByRole('img', { name: 'Barcode 26000007' })).toBeVisible()
      expect(screen.getByText('26000007')).toBeVisible()
      const root = container.querySelector('.label-print-root') as HTMLElement
      expect(root.style.padding).toBe('2mm')
    })

    it('omits rate, phone and address even when their toggles are on', () => {
      render(
        <LabelPrintCard
          label={compactLabel}
          company={company}
          options={{
            ...DEFAULT_LABEL_OPTIONS,
            showRate: true,
            showPhone: true,
            showAddress: true,
          }}
          widthMm={50.8}
          heightMm={25.4}
        />
      )
      expect(screen.queryByText(/RATE:/i)).not.toBeInTheDocument()
      expect(screen.queryByText(/TEL:/i)).not.toBeInTheDocument()
      expect(screen.queryByText(/Tarak Pramanick/i)).not.toBeInTheDocument()
      expect(screen.getByRole('img', { name: 'Barcode 26000007' })).toBeVisible()
    })

    it('shows the serial badge when the barcode is disabled', () => {
      render(
        <LabelPrintCard
          label={compactLabel}
          company={company}
          options={{ ...DEFAULT_LABEL_OPTIONS, showBarcode: false }}
          widthMm={50.8}
          heightMm={25.4}
        />
      )
      expect(screen.queryByRole('img')).not.toBeInTheDocument()
      expect(screen.getByText('26000007')).toBeVisible()
      expect(screen.getByText(/Bapi Da Enterprise/i)).toBeVisible()
    })
  })
})