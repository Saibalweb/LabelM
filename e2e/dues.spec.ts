import { expect, test } from '@playwright/test'
import { addCustomer, createLabel, login, selectCustomerById, stubPrint } from './helpers'

test.describe.configure({ mode: 'serial' })

const suffix = Date.now().toString(36)
const custName = `E2E Dues Cust ${suffix}`

test('dues aggregation, search, sort and customer account payment page', async ({ page }) => {
  stubPrint(page)
  await login(page)

  await addCustomer(page, { name: custName, rate: '300' })
  const row = page.getByRole('row', { name: new RegExp(custName) })
  const customerId = (await row.locator('td').first().innerText()).trim()

  // 2 labels → ₹1,500 total
  await createLabel(page, { customerId, weight: '3' })
  await page.goto('/create')
  await selectCustomerById(page, customerId)
  await page.getByPlaceholder('0.00').fill('2')
  await page.getByRole('button', { name: 'Generate Label' }).click()
  await page.waitForURL(/\/preview\/\d+/)

  // Generate the invoice
  await page.goto('/invoice/new')
  await page.getByPlaceholder('Search customer by name or ID...').fill(custName)
  await page.getByRole('button', { name: new RegExp(custName) }).first().click()
  await expect(page.getByText('2 of 2 labels selected')).toBeVisible({ timeout: 10_000 })
  await page.getByRole('button', { name: 'Generate Invoice' }).click()
  await page.waitForURL(/\/invoice\/\d+/, { timeout: 15_000 })

  // Pay part of it so a balance remains
  await page.getByRole('button', { name: 'Record Payment' }).click()
  await page.getByLabel('Amount (₹)').fill('500')
  await page.getByRole('button', { name: 'Save Payment' }).click()
  await expect(page.getByText('Partial', { exact: true })).toBeVisible({ timeout: 10_000 })

  // Dues overview aggregates this customer
  await page.goto('/dues')
  await expect(page.getByRole('main').getByText(custName).first()).toBeVisible({ timeout: 10_000 })
  // Avatar shows the customer id, not initials
  await expect(page.getByRole('main').getByText(`#${customerId}`).first()).toBeVisible()
  await expect(
    page.getByRole('button', { name: new RegExp(custName) })
  ).toContainText('₹1,000.00') // remaining due

  // Search
  const search = page.getByRole('main').getByPlaceholder('Search customer or invoice...')
  await search.fill('zzz-nope')
  await expect(page.getByText('No customers match your search or filters.')).toBeVisible()
  await search.fill(custName)
  await expect(page.getByRole('main').getByText(custName).first()).toBeVisible()

  // Sort options are functional (moved inside the filter sheet)
  await page.getByRole('button', { name: /Filters/ }).click()
  await page.getByRole('combobox').selectOption('Name A-Z')
  await page.getByRole('button', { name: /Apply Filters/ }).click()
  await expect(page.getByRole('main').getByText(custName).first()).toBeVisible()

  // Open the dedicated customer Due/Payment page instead of expanding a row
  await page.getByRole('button', { name: new RegExp(custName) }).click()
  await page.waitForURL(/\/dues\/customer\/\d+/)
  await expect(
    page.getByRole('main').getByRole('heading', { name: custName, exact: true })
  ).toBeVisible()
  await expect(page.getByRole('button', { name: 'Receive Payment' })).toBeVisible()
  await expect(page.getByRole('button', { name: /^Pay INV-/ }).first()).toBeVisible()
  await expect(page.getByTestId('customer-total-outstanding')).toHaveText('₹1,000')
  await expect(page.getByText('Customer Payment History')).toBeVisible()

  // Viewing an invoice still opens its full payment details
  await page.getByRole('button', { name: /^View INV-/ }).first().click()
  await page.waitForURL(/\/invoice\/\d+/)
  await expect(page.getByRole('button', { name: 'Record Payment' })).toBeVisible()

  // Filters sheet applies the server-side payment-status filter
  await page.goto('/dues')
  await page.getByRole('button', { name: /Filters/ }).click()
  await expect(page.getByRole('heading', { name: 'Filter Dues' })).toBeVisible()
  await page.getByLabel('Partial').check()
  await expect(page.getByText('1 active')).toBeVisible()
  await page.getByRole('button', { name: /Apply Filters/ }).click()
  await expect(page.getByRole('main').getByText(custName).first()).toBeVisible({ timeout: 10_000 })

  // Reset all restores the default view
  await page.getByRole('button', { name: /Filters/ }).click()
  await page.getByRole('button', { name: /Reset All/ }).click()
  await expect(page.getByText('1 active')).not.toBeVisible()
  // Reset clears the search too; close the sheet, then re-scope so the row is visible.
  await page.keyboard.press('Escape')
  await search.fill(custName)
  await expect(page.getByRole('main').getByText(custName).first()).toBeVisible({ timeout: 10_000 })
})