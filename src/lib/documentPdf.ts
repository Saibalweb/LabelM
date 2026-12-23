import logoDataUrl from '@/assets/brand/logo.png?inline'
import { barcodePngDataUrl } from '@/lib/barcode'
import { formatAmount, formatCurrency, formatDate, formatWeight, todayISO } from '@/lib/format'
import { DEFAULT_INVOICE_OPTIONS, DEFAULT_LABEL_OPTIONS } from '@/lib/documentOptions'
import { resolveCompanyHeader, resolveInvoiceCustomer } from '@/lib/invoiceDocument'
import {
  DEFAULT_LABEL_HEIGHT_MM,
  DEFAULT_LABEL_WIDTH_MM,
  isCompactLabel,
  labelSafeMarginMm,
} from '@/lib/labelPresets'
import { A4_HEIGHT_MM, A4_WIDTH_MM } from '@/lib/printDocument'
import type {
  CompanyProfile,
  Invoice,
  InvoiceOptions,
  Label,
  LabelOptions,
} from '@/lib/types'

export interface LabelPdfOptions {
  widthMm?: number
  heightMm?: number
  company?: CompanyProfile | null
  options?: LabelOptions
  filename?: string
}

export interface InvoicePdfOptions {
  company?: CompanyProfile | null
  options?: InvoiceOptions
  filename?: string
}

const MM_PER_PT = 0.352778
const A4_MARGIN_MM = 12

function sanitizeFilename(value: string): string {
  return value.replace(/[^\w.-]+/g, '-').replace(/^-+|-+$/g, '') || 'invoice'
}

/**
 * jsPDF's built-in Helvetica only covers WinAnsi (Latin-1), so glyphs like the
 * rupee sign (U+20B9) render as garbage. Map the common ones to ASCII
 * equivalents and drop anything still outside Latin-1.
 */
function toPdfText(text: string): string {
  const mapped = text
    .replace(/₹/g, 'Rs ')
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2013\u2014]/g, '-')
    .replace(/\u00a0/g, ' ')
  return Array.from(mapped)
    .filter((char) => (char.codePointAt(0) ?? 0) <= 0xff)
    .join('')
}

/**
 * Renders one PDF page per label at the configured size (default 50x50mm),
 * mirroring the on-screen thermal layout: 5mm safe margin, header / customer
 * + serial / metric rows / boxed grand total. Hidden fields keep their slot
 * as empty space so the layout ratio stays fixed.
 * jsPDF is imported lazily so it stays out of the initial bundle.
 */
export async function exportLabelsPdf(
  labels: Label[],
  opts: LabelPdfOptions = {}
): Promise<void> {
  if (labels.length === 0) return

  const { jsPDF } = await import('jspdf')
  const width = opts.widthMm ?? DEFAULT_LABEL_WIDTH_MM
  const height = opts.heightMm ?? DEFAULT_LABEL_HEIGHT_MM
  const options = opts.options ?? DEFAULT_LABEL_OPTIONS
  const orientation = width >= height ? 'landscape' : 'portrait'

  const doc = new jsPDF({ unit: 'mm', format: [width, height], orientation })

  labels.forEach((label, index) => {
    if (index > 0) doc.addPage([width, height], orientation)
    drawLabel(doc, label, opts.company, options, width, height)
  })

  const filename =
    opts.filename ??
    (labels.length === 1
      ? `label-${labels[0].slNo}.pdf`
      : `labels-${labels.length}-${todayISO()}.pdf`)
  doc.save(filename)
}

function drawCompactLabel(
  doc: import('jspdf').jsPDF,
  label: Label,
  company: CompanyProfile | null | undefined,
  options: LabelOptions,
  width: number,
  height: number
): void {
  const m = labelSafeMarginMm(width, height)
  const x0 = m
  const iw = width - 2 * m
  const right = x0 + iw
  const bottom = height - m

  const companyName = (company?.companyName || 'My Company').toUpperCase()
  const customerName = (label.customerName || 'Walk-in Customer').toUpperCase()
  const barcode = options.showBarcode ? barcodePngDataUrl(label.slNo) : null
  const barcodeEnabled = barcode != null

  const setFont = (size: number, bold: boolean) => {
    doc.setFont('helvetica', bold ? 'bold' : 'normal')
    doc.setFontSize(size)
  }

  const measure = (text: string, size: number, bold: boolean): number => {
    setFont(size, bold)
    return doc.getTextDimensions(toPdfText(text)).w
  }

  const fitText = (
    text: string,
    maxWidth: number,
    size: number,
    bold = true,
    minSize = 4
  ): { text: string; size: number } => {
    const source = toPdfText(text)
    let fontSize = size
    let fitted = source
    let textWidth = measure(fitted, fontSize, bold)
    if (textWidth > maxWidth && maxWidth > 0) {
      fontSize = Math.max(minSize, (fontSize * maxWidth) / textWidth)
      textWidth = measure(fitted, fontSize, bold)
    }
    if (textWidth > maxWidth && maxWidth > 0) {
      while (fitted.length > 1 && measure(`${fitted}...`, fontSize, bold) > maxWidth) {
        fitted = fitted.slice(0, -1)
      }
      fitted = `${fitted.trimEnd()}...`
    }
    return { text: fitted, size: fontSize }
  }

  const writeText = (
    text: string,
    x: number,
    y: number,
    size: number,
    bold: boolean,
    align?: 'center' | 'right'
  ) => {
    setFont(size, bold)
    doc.text(toPdfText(text), x, y, align ? { align } : undefined)
  }

  const headerRowH = 3.4
  const customerRowH = 3.4
  const metaRowH = 3.1
  const y = m
  const tagSize = 4.2

  // Row 1: company name (larger with tag) + amount (right)
  const row1Baseline = y + 2.6
  const amountSize = 7.6
  const amountText = options.showAmount ? formatCurrency(label.amount) : ''
  const amountFit = amountText ? fitText(amountText, iw * 0.55, amountSize, true) : null
  const amountWidth = amountFit ? measure(amountFit.text, amountFit.size, true) : 0
  const gap = amountFit ? 1.5 : 0
  if (options.showCompanyName) {
    const tag = 'COMPANY'
    const tagWidth = measure(tag, tagSize, true) + 0.8
    writeText(tag, x0, row1Baseline, tagSize, true)
    const fitted = fitText(companyName, iw - amountWidth - gap - tagWidth, 8.0, true)
    writeText(fitted.text, x0 + tagWidth, row1Baseline, fitted.size, true)
  }
  if (amountFit) {
    writeText(amountFit.text, right, row1Baseline, amountFit.size, true, 'right')
  }

  // Row 2: customer name (smaller with tag so it never reads like the company)
  const row2Baseline = y + headerRowH + 2.4
  if (options.showCustomerName) {
    const tag = 'CUSTOMER'
    const tagWidth = measure(tag, tagSize, true) + 0.8
    writeText(tag, x0, row2Baseline, tagSize, true)
    const fitted = fitText(customerName, iw - tagWidth, 6.0, true)
    writeText(fitted.text, x0 + tagWidth, row2Baseline, fitted.size, true)
  }

  doc.setDrawColor(0)
  doc.setLineWidth(0.25)
  const headerBottom = y + headerRowH + customerRowH
  doc.line(x0, headerBottom, right, headerBottom)

  // Row 3: date + weight, with serial fallback when the barcode is unavailable
  const metaTop = headerBottom
  const metaBaseline = metaTop + 2.25
  const showSerialFallback = options.showSlNo && !barcodeEnabled
  const serialFit = showSerialFallback ? fitText(label.slNo, iw * 0.5, 5.7, true) : null
  const serialWidth = serialFit ? measure(serialFit.text, serialFit.size, true) : 0
  const serialPad = 1.2
  const metaText = [
    options.showDate ? `DATE: ${formatDate(label.date)}` : null,
    options.showWeight ? `WT: ${formatWeight(label.weight)} g` : null,
  ]
    .filter(Boolean)
    .join('  ·  ')
  if (metaText) {
    const maxWidth = iw - (serialFit ? serialWidth + serialPad * 2 + 1.5 : 0)
    const fitted = fitText(metaText, maxWidth, 5.7, true)
    writeText(fitted.text, x0, metaBaseline, fitted.size, true)
  }
  if (serialFit) {
    doc.setLineWidth(0.2)
    const boxLeft = right - serialWidth - serialPad * 2
    doc.rect(boxLeft, metaTop + 0.25, serialWidth + serialPad * 2, 2.7)
    writeText(serialFit.text, right - serialPad, metaBaseline, serialFit.size, true, 'right')
  }
  const metaBottom = metaTop + metaRowH
  doc.setLineWidth(0.2)
  doc.line(x0, metaBottom, right, metaBottom)

  // Barcode band fills the remaining printable height, serial caption below.
  if (barcodeEnabled && barcode) {
    const bandTop = metaBottom + 0.4
    const serialH = options.showSlNo ? 2.8 : 0
    const bandHeight = Math.max(1, bottom - bandTop - serialH)
    const aspect = barcode.widthPx / barcode.heightPx
    const maxBarH = Math.max(1, bandHeight - 0.4)
    const imgW = Math.min(iw, maxBarH * aspect)
    const imgH = imgW / aspect
    const imgX = width / 2 - imgW / 2
    const imgY = bandTop + Math.max(0, (bandHeight - imgH) / 2)
    doc.addImage(barcode.dataUrl, 'PNG', imgX, imgY, imgW, imgH)
    if (options.showSlNo) {
      writeText(label.slNo, width / 2, bottom - 0.3, 5.7, true, 'center')
    }
  }
}

function drawLabel(
  doc: import('jspdf').jsPDF,
  label: Label,
  company: CompanyProfile | null | undefined,
  options: LabelOptions,
  width: number,
  height: number
): void {
  if (isCompactLabel(width, height)) {
    drawCompactLabel(doc, label, company, options, width, height)
    return
  }

  const s = Math.min(2.2, Math.max(0.8, Math.min(width, height) / 50))
  const m = labelSafeMarginMm(width, height)
  const x0 = m
  const iw = width - 2 * m
  const ih = height - 2 * m
  const right = x0 + iw

  const companyName = (company?.companyName || 'My Company').toUpperCase()
  const customerName = (label.customerName || 'Walk-in Customer').toUpperCase()
  const phone = company?.phones.find((entry) => entry.showOnLabel) ?? company?.phones[0]
  const address = company?.address ?? null
  const barcode = options.showBarcode ? barcodePngDataUrl(label.slNo) : null
  const barcodeEnabled = barcode != null

  const write = (
    text: string,
    x: number,
    y: number,
    { size = 7.5 * s, bold = false, align }: { size?: number; bold?: boolean; align?: 'center' | 'right' } = {}
  ) => {
    doc.setFont('helvetica', bold ? 'bold' : 'normal')
    doc.setFontSize(size)
    doc.text(toPdfText(text), x, y, align ? { align } : undefined)
  }

  // Fixed zone heights (mm). The barcode variant compacts hidden header slots
  // so a 50x50mm label still fits on one page.
  const headerH = barcodeEnabled
    ? (4.6 +
        (options.showPhone && phone ? 2.7 : 0) +
        (options.showAddress && address ? 2.7 : 0)) *
      s
    : 9.6 * s
  const customerH = (barcodeEnabled ? 5.6 : 6) * s
  const barcodeH = barcodeEnabled ? (options.showSlNo ? 7.4 : 5.6) * s : 0
  const metricRowH = (barcodeEnabled ? 2.9 : 3.6) * s
  const metricsH = 3 * metricRowH
  const totalH = (barcodeEnabled ? 5.8 : 6.5) * s
  const zoneCount = barcodeEnabled ? 5 : 4
  const gap = Math.max(
    0.6 * s,
    (ih - (headerH + customerH + barcodeH + metricsH + totalH)) / zoneCount
  )

  let y = m

  // Header zone (centred company identity)
  let cy = y
  if (options.showCompanyName) {
    write(companyName, width / 2, cy + 11 * s * MM_PER_PT, { size: 11 * s, bold: true, align: 'center' })
  }
  cy += 4.2 * s
  if (options.showPhone && phone) {
    write(`TEL: ${phone.value}`, width / 2, cy + 6 * s * MM_PER_PT, { size: 6 * s, bold: true, align: 'center' })
    cy += 2.7 * s
  } else if (!barcodeEnabled) {
    cy += 2.7 * s
  }
  if (options.showAddress && address) {
    write(address.replace(/\n/g, ', ').toUpperCase(), width / 2, cy + 5 * s * MM_PER_PT, {
      size: 5 * s,
      align: 'center',
    })
    cy += 2.7 * s
  } else if (!barcodeEnabled) {
    cy += 2.7 * s
  }
  doc.setDrawColor(0)
  doc.setLineWidth(0.3 * s)
  doc.line(x0, y + headerH, right, y + headerH)
  y += headerH + gap

  // Customer + serial zone. With a barcode, the serial moves into its own band.
  const custBase = y + 2.2 * s
  if (options.showCustomerName) {
    write('BILLED TO / CUSTOMER', x0, custBase, { size: 5 * s, bold: true })
    write(customerName, x0, custBase + 3.4 * s, { size: 8.5 * s, bold: true })
  }
  if (options.showSlNo && !barcodeEnabled) {
    write('SERIAL NO.', right, custBase, { size: 5 * s, bold: true, align: 'right' })
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(7 * s)
    const sl = toPdfText(label.slNo)
    const tw = doc.getTextDimensions(sl).w
    const pad = 0.8 * s
    doc.setLineWidth(0.2 * s)
    doc.rect(right - tw - 2 * pad, custBase + 1.2 * s, tw + 2 * pad, 3.4 * s)
    doc.text(sl, right - pad, custBase + 1.2 * s + 2.5 * s, { align: 'right' })
  }
  doc.setLineWidth(0.15 * s)
  doc.line(x0, y + customerH, right, y + customerH)
  y += customerH + gap

  // Barcode band: aspect-preserved PNG + optional human-readable serial underneath.
  if (barcodeEnabled && barcode) {
    const aspect = barcode.widthPx / barcode.heightPx
    const maxH = 4.8 * s
    const imgW = Math.min(iw, maxH * aspect)
    const imgH = imgW / aspect
    doc.addImage(
      barcode.dataUrl,
      'PNG',
      width / 2 - imgW / 2,
      y + (options.showSlNo ? 0.2 * s : 0.4 * s),
      imgW,
      imgH
    )
    if (options.showSlNo) {
      write(label.slNo, width / 2, y + barcodeH - 0.4 * s, {
        size: 7 * s,
        bold: true,
        align: 'center',
      })
    }
    y += barcodeH + gap
  }

  // Metric rows: label left, value right, hairline dividers
  const rows: [boolean, string, string][] = [
    [options.showDate, 'DATE:', formatDate(label.date)],
    [options.showWeight, 'WEIGHT:', `${formatWeight(label.weight)} g`],
    [options.showRate, 'RATE:', `${formatCurrency(label.rate)}/g`],
  ]
  doc.setLineWidth(0.1 * s)
  rows.forEach(([on, rowLabel, value], rowIndex) => {
    const rowY = y + rowIndex * metricRowH
    if (on) {
      write(rowLabel, x0, rowY + 2.4 * s, { size: (barcodeEnabled ? 6.6 : 7) * s })
      write(value, right, rowY + 2.4 * s, {
        size: (barcodeEnabled ? 7 : 7.5) * s,
        bold: true,
        align: 'right',
      })
    }
    if (rowIndex < rows.length - 1) {
      doc.line(x0, rowY + metricRowH, right, rowY + metricRowH)
    }
  })
  y += metricsH + gap

  // Grand total box
  doc.setLineWidth(0.5 * s)
  doc.rect(x0, y, iw, totalH)
  if (options.showAmount) {
    const base = y + totalH / 2 + (barcodeEnabled ? 2.8 : 3) * s * MM_PER_PT
    write('GRAND TOTAL:', x0 + 1.5 * s, base, { size: 7 * s, bold: true })
    write(formatCurrency(label.amount), right - 1.5 * s, base, {
      size: 11 * s,
      bold: true,
      align: 'right',
    })
  }
}

export function exportLabelPdf(label: Label, opts: LabelPdfOptions = {}): Promise<void> {
  return exportLabelsPdf([label], {
    ...opts,
    filename: opts.filename ?? `label-${label.slNo}.pdf`,
  })
}

/**
 * Draws a single A4 invoice page (with automatic page breaks for long line-item
 * tables) onto an existing jsPDF document.
 */
function drawInvoice(
  doc: import('jspdf').jsPDF,
  invoice: Invoice,
  companyProfile: CompanyProfile | null | undefined,
  options: InvoiceOptions
): void {
  const company = resolveCompanyHeader(invoice.companySnapshot, companyProfile ?? null)
  const customer = resolveInvoiceCustomer(invoice)
  const left = A4_MARGIN_MM
  const right = A4_WIDTH_MM - A4_MARGIN_MM
  const contentWidth = right - left
  const bottom = A4_HEIGHT_MM - A4_MARGIN_MM

  const write = (
    text: string,
    x: number,
    y: number,
    { size = 9, bold = false, align }: { size?: number; bold?: boolean; align?: 'right' } = {}
  ) => {
    doc.setFont('helvetica', bold ? 'bold' : 'normal')
    doc.setFontSize(size)
    doc.text(toPdfText(text), x, y, align ? { align } : undefined)
  }

  // Brand mark (top-left)
  doc.addImage(logoDataUrl, 'PNG', left, A4_MARGIN_MM - 1, 12, 12)

  // Company header (left)
  let y = A4_MARGIN_MM + 14
  write(company.companyName || 'My Company', left, y, { size: 16, bold: true })
  y += 7
  if (options.showTagline && company.tagline) {
    write(company.tagline, left, y, { size: 9 })
    y += 4.5
  }
  if (options.showAddress && company.address) {
    for (const part of company.address.split('\n')) {
      write(part, left, y, { size: 8.5 })
      y += 4
    }
  }
  if (options.showPhones && company.phones.length > 0) {
    const phones = company.phones
      .map((phone) => `${phone.label ? `${phone.label}: ` : ''}${phone.value}`)
      .join(' · ')
    write(phones, left, y, { size: 8.5 })
    y += 4
  }
  if (options.showEmail && company.email) {
    write(company.email, left, y, { size: 8.5 })
    y += 4
  }
  if (options.showWebsite && company.website) {
    write(company.website, left, y, { size: 8.5 })
    y += 4
  }
  if (options.showGst && company.gstNumber) {
    write(`GSTIN: ${company.gstNumber}`, left, y, { size: 8.5 })
    y += 4
  }
  if (options.showContactPerson && company.contactPerson) {
    write(company.contactPerson, left, y, { size: 8.5 })
    y += 4
  }

  // Invoice meta (right)
  const meta: [string, string][] = [
    ['Invoice No:', `#${invoice.invoiceNumber}`],
    ['Date Issued:', formatDate(invoice.createdAt)],
  ]
  if (options.showDueDate) {
    meta.push(['Due Date:', invoice.dueDate ? formatDate(invoice.dueDate) : '—'])
  }
  meta.push(['Billing Period:', invoice.billingPeriod])
  let metaY = A4_MARGIN_MM + 4
  for (const [label, value] of meta) {
    write(label, right - 44, metaY, { size: 8.5, align: 'right' })
    write(value, right, metaY, { size: 8.5, bold: true, align: 'right' })
    metaY += 5
  }

  y = Math.max(y, metaY) + 4
  doc.setDrawColor(180)
  doc.setLineWidth(0.3)
  doc.line(left, y, right, y)
  y += 9

  // Bill To
  write('BILL TO', left, y, { size: 8, bold: true })
  y += 5
  write(customer.name || 'Unknown customer', left, y, { size: 12, bold: true })
  y += 6
  if (customer.address) {
    for (const part of customer.address.split('\n')) {
      write(part, left, y, { size: 9 })
      y += 4.5
    }
  }
  if (customer.email) {
    write(customer.email, left, y, { size: 9 })
    y += 4.5
  }
  if (customer.phone) {
    write(customer.phone, left, y, { size: 9 })
    y += 4.5
  }
  y += 4

  const colSl = left
  const colDate = left + 20
  const colWeight = left + 72
  const colRate = left + 122
  const colAmount = right

  const drawTableHeader = () => {
    write('SL NO', colSl, y, { size: 8, bold: true })
    write('DATE', colDate, y, { size: 8, bold: true })
    write('WEIGHT (G)', colWeight, y, { size: 8, bold: true, align: 'right' })
    write('RATE', colRate, y, { size: 8, bold: true, align: 'right' })
    write('AMOUNT', colAmount, y, { size: 8, bold: true, align: 'right' })
    y += 2.5
    doc.setDrawColor(120)
    doc.setLineWidth(0.4)
    doc.line(left, y, right, y)
    doc.setLineWidth(0.2)
    y += 5
  }
  drawTableHeader()

  for (const item of invoice.lineItems) {
    if (y > bottom - 22) {
      doc.addPage('a4', 'portrait')
      y = A4_MARGIN_MM + 4
      drawTableHeader()
    }
    write(item.slNo, colSl, y, { size: 8.5 })
    write(formatDate(item.date), colDate, y, { size: 8.5 })
    write(formatWeight(item.weightG), colWeight, y, { size: 8.5, align: 'right' })
    write(formatAmount(item.rate), colRate, y, { size: 8.5, align: 'right' })
    write(formatAmount(item.amount), colAmount, y, { size: 8.5, bold: true, align: 'right' })
    y += 1.5
    doc.setDrawColor(220)
    doc.line(left, y, right, y)
    y += 5
  }

  // Totals
  if (y > bottom - 24) {
    doc.addPage('a4', 'portrait')
    y = A4_MARGIN_MM + 4
  }
  const totalsX = left + contentWidth * 0.6
  y += 4
  doc.setDrawColor(120)
  doc.setLineWidth(0.4)
  doc.line(totalsX, y, right, y)
  doc.setLineWidth(0.2)
  y += 6
  write('Total Weight', totalsX, y, { size: 9 })
  write(`${formatWeight(invoice.totalWeight)} g`, right, y, { size: 9, bold: true, align: 'right' })
  y += 8
  write('Total', totalsX, y, { size: 12, bold: true })
  write(formatCurrency(invoice.totalAmount), right, y, { size: 13, bold: true, align: 'right' })

  const summary = invoice.accountSummary
  if (!summary) return

  if (y > bottom - 58) {
    doc.addPage('a4', 'portrait')
    y = A4_MARGIN_MM + 4
  }

  y += 9
  doc.setDrawColor(120)
  doc.setLineWidth(0.4)
  doc.line(left, y, right, y)
  doc.setLineWidth(0.2)
  y += 5
  write('ACCOUNT SUMMARY', left, y, { size: 9, bold: true })
  write(`Account summary as of ${formatDate(new Date().toISOString())}`, right, y, {
    size: 8,
    align: 'right',
  })
  y += 5

  const columnGap = 6
  const columnWidth = (contentWidth - columnGap) / 2
  const leftColumn = left
  const rightColumn = left + columnWidth + columnGap
  const rightEdge = (column: number) => column + columnWidth

  write('PREVIOUS INVOICES', leftColumn, y, { size: 7.5, bold: true })
  write('CURRENT INVOICE', rightColumn, y, { size: 7.5, bold: true })
  y += 4.5

  const previousRows: [string, string][] = [
    ['Previous Total Weight', `${formatWeight(summary.previousTotalWeight)} g`],
    ['Previous Total Billed', formatCurrency(summary.previousTotalAmount)],
    ['Previous Payments Received', formatCurrency(summary.previousTotalPaid)],
    ['Previous Remaining Due', formatCurrency(summary.previousTotalDue)],
  ]
  const currentRows: [string, string][] = [
    ['Current Invoice Weight', `${formatWeight(summary.currentTotalWeight)} g`],
    ['Current Invoice Total', formatCurrency(summary.currentTotalAmount)],
    ['Current Invoice Paid', formatCurrency(summary.currentPaid)],
    ['Current Invoice Remaining', formatCurrency(summary.currentDue)],
  ]
  const rowCount = Math.max(previousRows.length, currentRows.length)
  for (let index = 0; index < rowCount; index++) {
    const previous = previousRows[index]
    const current = currentRows[index]
    if (previous) {
      write(previous[0], leftColumn, y, { size: 7.5 })
      write(previous[1], rightEdge(leftColumn), y, {
        size: 7.5,
        bold: true,
        align: 'right',
      })
    }
    if (current) {
      write(current[0], rightColumn, y, { size: 7.5 })
      write(current[1], rightEdge(rightColumn), y, {
        size: 7.5,
        bold: true,
        align: 'right',
      })
    }
    y += 4.5
  }

  y += 2.5
  doc.setDrawColor(120)
  doc.line(left, y, right, y)
  y += 5
  write('Total Remaining Payment', left, y, { size: 9, bold: true })
  write(formatCurrency(summary.totalRemaining), right, y, {
    size: 11,
    bold: true,
    align: 'right',
  })
}

/**
 * Renders one A4 PDF page per invoice. jsPDF is imported lazily so it stays out
 * of the initial bundle.
 */
export async function exportInvoicesPdf(
  invoices: Invoice[],
  opts: InvoicePdfOptions = {}
): Promise<void> {
  if (invoices.length === 0) return

  const { jsPDF } = await import('jspdf')
  const options = opts.options ?? DEFAULT_INVOICE_OPTIONS
  const doc = new jsPDF({ unit: 'mm', format: 'a4', orientation: 'portrait' })

  invoices.forEach((invoice, index) => {
    if (index > 0) doc.addPage('a4', 'portrait')
    drawInvoice(doc, invoice, opts.company, options)
  })

  const filename =
    opts.filename ??
    (invoices.length === 1
      ? `invoice-${sanitizeFilename(invoices[0].invoiceNumber)}.pdf`
      : `invoices-${invoices.length}-${todayISO()}.pdf`)
  doc.save(filename)
}

export function exportInvoicePdf(
  invoice: Invoice,
  opts: InvoicePdfOptions = {}
): Promise<void> {
  return exportInvoicesPdf([invoice], {
    ...opts,
    filename: opts.filename ?? `invoice-${sanitizeFilename(invoice.invoiceNumber)}.pdf`,
  })
}
