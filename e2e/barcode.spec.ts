import { expect, test } from '@playwright/test'
import {
  apiCreateCustomer,
  apiCreateLabel,
  loginCapturing,
  stubPrint,
} from './helpers'

test.describe.configure({ mode: 'serial' })

function todayISO(): string {
  return new Date().toISOString().slice(0, 10)
}

test('label barcode renders and scans back to the label', async ({ page }) => {
  stubPrint(page)
  const supa = await loginCapturing(page)
  const suffix = Date.now().toString(36)
  const customerId = await apiCreateCustomer(page, supa, `E2E Barcode ${suffix}`, '100')
  const slNo = await apiCreateLabel(page, supa, customerId, todayISO(), 5, 100)

  await page.goto('/')
  const search = page.getByPlaceholder('Search customer or SL No..')
  await search.fill(slNo)
  await search.press('Enter')
  await page.waitForURL(/\/preview\/\d+/, { timeout: 10_000 })

  await expect(page.getByRole('img', { name: `Barcode ${slNo}` })).toBeVisible()
  await expect(page.locator('.label-print-root').getByText(slNo, { exact: true })).toBeVisible()
})

test('a keyboard-wedge scan opens the matching label from anywhere', async ({ page }) => {
  stubPrint(page)
  const supa = await loginCapturing(page)
  const suffix = Date.now().toString(36)
  const customerId = await apiCreateCustomer(page, supa, `E2E Scan ${suffix}`, '100')
  const slNo = await apiCreateLabel(page, supa, customerId, todayISO(), 5, 100)

  await page.goto('/')
  await page.getByRole('heading', { name: 'Recent Labels' }).click()
  await page.keyboard.type(slNo, { delay: 5 })
  await page.keyboard.press('Enter')

  await page.waitForURL(/\/preview\/\d+/, { timeout: 10_000 })
  await expect(page.locator('.label-print-root').getByText(slNo, { exact: true })).toBeVisible()
})
