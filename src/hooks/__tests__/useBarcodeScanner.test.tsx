import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, renderHook } from '@testing-library/react'
import { useBarcodeScanner } from '@/hooks/useBarcodeScanner'

function press(key: string, target: Element | Node | Window | Document = window) {
  fireEvent.keyDown(target, { key })
}

function scan(value: string, gapMs = 5) {
  for (const char of value) {
    press(char)
    vi.advanceTimersByTime(gapMs)
  }
  press('Enter')
}

describe('useBarcodeScanner', () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('emits a fast keyboard-wedge scan terminated by Enter', () => {
    const onScan = vi.fn()
    renderHook(() => useBarcodeScanner(onScan))

    scan('LBL-2026-0001')

    expect(onScan).toHaveBeenCalledWith('LBL-2026-0001')
  })

  it('ignores keys typed into inputs and other editable fields', () => {
    const onScan = vi.fn()
    renderHook(() => useBarcodeScanner(onScan))
    const input = document.createElement('input')
    const textarea = document.createElement('textarea')
    document.body.append(input, textarea)

    for (const char of 'LBL-0001') press(char, input)
    press('Enter', input)
    for (const char of 'LBL-0002') press(char, textarea)
    press('Enter', textarea)

    expect(onScan).not.toHaveBeenCalled()
    input.remove()
    textarea.remove()
  })

  it('ignores slowly typed values', () => {
    const onScan = vi.fn()
    renderHook(() => useBarcodeScanner(onScan))

    for (const char of 'LBL-0001') {
      press(char)
      vi.advanceTimersByTime(200)
    }
    press('Enter')

    expect(onScan).not.toHaveBeenCalled()
  })

  it('ignores scans shorter than the minimum length', () => {
    const onScan = vi.fn()
    renderHook(() => useBarcodeScanner(onScan))

    scan('LBL')

    expect(onScan).not.toHaveBeenCalled()
  })

  it('tolerates Shift keydowns from uppercase scanner input', () => {
    const onScan = vi.fn()
    renderHook(() => useBarcodeScanner(onScan))

    press('Shift')
    for (const char of 'LBL-0001') {
      press('Shift')
      press(char)
      vi.advanceTimersByTime(2)
    }
    press('Enter')

    expect(onScan).toHaveBeenCalledWith('LBL-0001')
  })

  it('ignores the same scan repeated within the duplicate window', () => {
    const onScan = vi.fn()
    renderHook(() => useBarcodeScanner(onScan))

    scan('LBL-0001')
    scan('LBL-0001')
    expect(onScan).toHaveBeenCalledTimes(1)

    vi.advanceTimersByTime(1_600)
    scan('LBL-0001')
    expect(onScan).toHaveBeenCalledTimes(2)
  })

  it('prevents the default Enter action only when a scan is emitted', () => {
    const onScan = vi.fn()
    renderHook(() => useBarcodeScanner(onScan))

    press('L')
    const shortEnter = new KeyboardEvent('keydown', { key: 'Enter', cancelable: true })
    window.dispatchEvent(shortEnter)
    expect(shortEnter.defaultPrevented).toBe(false)

    for (const char of 'LBL-0001') {
      press(char)
      vi.advanceTimersByTime(2)
    }
    const validEnter = new KeyboardEvent('keydown', { key: 'Enter', cancelable: true })
    window.dispatchEvent(validEnter)
    expect(validEnter.defaultPrevented).toBe(true)
    expect(onScan).toHaveBeenCalledWith('LBL-0001')
  })

  it('removes the listener on unmount', () => {
    const onScan = vi.fn()
    const { unmount } = renderHook(() => useBarcodeScanner(onScan))

    unmount()
    scan('LBL-0001')

    expect(onScan).not.toHaveBeenCalled()
  })
})
