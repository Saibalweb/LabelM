import { afterEach, describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import { ScaledLabelPreview } from '@/components/labels/LabelPaperFrame'
import type { Label } from '@/lib/types'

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

afterEach(() => {
  vi.restoreAllMocks()
})

describe('ScaledLabelPreview', () => {
  it('enlarges a small label on screen and shows the scale caption', () => {
    vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(400)
    const { container } = render(
      <ScaledLabelPreview
        label={label}
        widthMm={50.8}
        heightMm={25.4}
        maxHeightPx={460}
        maxUpscale={3.2}
        caption="scale"
      />
    )

    expect(screen.getByText('50.8 × 25.4 mm · shown at 1.9×')).toBeInTheDocument()

    const card = container.querySelector('.label-print-root') as HTMLElement
    expect(card.style.width).toBe('50.8mm')
    expect(card.style.height).toBe('25.4mm')
    expect(card.parentElement?.style.transform).toMatch(/^scale\(1\.91666/)

    expect(screen.getByText('Acme Trading')).toBeInTheDocument()
  })

  it('caps upscaling so tiny labels stay within the configured limit', () => {
    vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(1200)
    render(
      <ScaledLabelPreview
        label={label}
        widthMm={50.8}
        heightMm={25.4}
        maxHeightPx={460}
        maxUpscale={3.2}
        caption="scale"
      />
    )

    expect(screen.getByText('50.8 × 25.4 mm · shown at 3.2×')).toBeInTheDocument()
  })

  it('keeps the dummy label and paper-backing legend by default for settings', () => {
    vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(400)
    render(<ScaledLabelPreview widthMm={50.8} heightMm={25.4} />)

    expect(screen.getByText('UMA ENTERPRISE')).toBeInTheDocument()
    expect(
      screen.getByText(/gray area is the paper backing \(not printed\)/)
    ).toBeInTheDocument()
  })
})
