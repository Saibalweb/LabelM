import { useMemo, type CSSProperties } from 'react'
import { barcodeSvgMarkup } from '@/lib/barcode'
import { cn } from '@/lib/utils'

export function LabelBarcode({
  value,
  className,
  style,
}: {
  value: string
  className?: string
  style?: CSSProperties
}) {
  const markup = useMemo(() => barcodeSvgMarkup(value), [value])

  if (!markup) return null

  return (
    <div
      role="img"
      aria-label={`Barcode ${value}`}
      className={cn('flex items-center justify-center', className)}
      style={style}
      dangerouslySetInnerHTML={{ __html: markup }}
    />
  )
}
