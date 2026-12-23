import { useEffect, useRef } from 'react'

export interface UseBarcodeScannerOptions {
  /** Shortest value treated as a scan. */
  minLength?: number
  /** Maximum gap between two scanned characters. */
  interKeyMs?: number
  /** Maximum total time from first character to Enter. */
  maxDurationMs?: number
  /** Ignore an identical scan repeated within this window. */
  duplicateWindowMs?: number
}

function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false
  const tag = target.tagName
  return (
    tag === 'INPUT' ||
    tag === 'TEXTAREA' ||
    tag === 'SELECT' ||
    target.isContentEditable
  )
}

/**
 * Listens for keyboard-wedge barcode scanners (which type the code and send
 * Enter). Text inputs are ignored so normal typing keeps working; scanning into
 * the dashboard search field is handled by that page itself.
 */
export function useBarcodeScanner(
  onScan: (value: string) => void,
  {
    minLength = 4,
    interKeyMs = 100,
    maxDurationMs = 1_000,
    duplicateWindowMs = 1_500,
  }: UseBarcodeScannerOptions = {}
) {
  const onScanRef = useRef(onScan)

  useEffect(() => {
    onScanRef.current = onScan
  }, [onScan])

  useEffect(() => {
    let buffer = ''
    let firstKeyAt = 0
    let lastKeyAt = 0
    let lastValue = ''
    let lastValueAt = 0

    const reset = () => {
      buffer = ''
      firstKeyAt = 0
      lastKeyAt = 0
    }

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.metaKey || event.altKey || event.isComposing) return
      if (isEditableTarget(event.target)) {
        reset()
        return
      }

      const key = event.key

      if (key === 'Enter') {
        const now = Date.now()
        const scanned = buffer
        const fresh =
          firstKeyAt > 0 &&
          lastKeyAt > 0 &&
          now - lastKeyAt <= interKeyMs &&
          now - firstKeyAt <= maxDurationMs
        reset()

        if (!fresh || scanned.length < minLength) return
        if (scanned === lastValue && now - lastValueAt < duplicateWindowMs) return

        lastValue = scanned
        lastValueAt = now
        event.preventDefault()
        onScanRef.current(scanned)
        return
      }

      if (key === 'Escape' || key === 'Backspace') {
        reset()
        return
      }

      // Ignore modifiers and navigation keys without breaking an in-progress
      // scan (Shift is sent before uppercase letters by many scanners).
      if (key.length !== 1 || event.repeat) return

      const now = Date.now()
      if (
        firstKeyAt === 0 ||
        now - lastKeyAt > interKeyMs ||
        now - firstKeyAt > maxDurationMs
      ) {
        buffer = ''
        firstKeyAt = now
      }

      buffer += key
      lastKeyAt = now
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [minLength, interKeyMs, maxDurationMs, duplicateWindowMs])
}
