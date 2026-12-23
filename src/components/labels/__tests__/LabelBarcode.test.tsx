import { describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import { LabelBarcode } from '@/components/labels/LabelBarcode'

describe('LabelBarcode', () => {
  it('renders an accessible SVG barcode', () => {
    const { container } = render(<LabelBarcode value="LBL-0127" />)

    expect(screen.getByRole('img', { name: 'Barcode LBL-0127' })).toBeInTheDocument()
    expect(container.querySelector('svg')).not.toBeNull()
  })

  it('renders nothing for an invalid value', () => {
    const { container } = render(<LabelBarcode value={'L'.repeat(49)} />)

    expect(screen.queryByRole('img')).not.toBeInTheDocument()
    expect(container).toBeEmptyDOMElement()
  })
})
