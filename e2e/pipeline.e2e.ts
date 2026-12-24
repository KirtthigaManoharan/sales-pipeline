import { expect, test, type Page } from '@playwright/test'
import { performance } from 'node:perf_hooks'

const dealId = 'deal-08378'
const stage = (page: Page, value?: string) =>
  page.getByRole('combobox', {
    name: value
      ? new RegExp(`Stage for .* ${dealId}: ${value}$`)
      : new RegExp(`Stage for .* ${dealId}:`),
  })
const showing = (page: Page, text: string) =>
  page.getByRole('navigation', { name: 'Deals pagination' })
    .getByText(text, { exact: true })

async function openFresh(page: Page) {
  const start = performance.now()
  await page.goto('/')
  await expect(showing(page, 'Showing 1–100 of 50,000 deals')).toBeVisible({
    timeout: 60_000,
  })
  console.log('Cold navigation + initialized table (ms):', Math.round(performance.now() - start))
}

async function reliable(page: Page, delay?: number, failNext = false) {
  await page.getByRole('button', { name: 'Open simulation settings' }).click()
  await page.getByRole('button', { name: 'Reliable 300 ms · 0%' }).click()
  if (delay !== undefined) {
    await page.getByRole('spinbutton', { name: 'Maximum latency (ms)' }).fill(String(delay))
    await page.getByRole('spinbutton', { name: 'Minimum latency (ms)' }).fill(String(delay))
    await page.getByRole('button', { name: 'Apply network settings' }).click()
  }
  if (failNext) await page.getByRole('button', { name: 'Fail next save', exact: true }).click()
  await page.getByRole('button', { name: 'Close simulation settings' }).click()
}

async function searchDeal(page: Page) {
  await page.getByRole('textbox', { name: 'Search deals' }).fill(dealId)
  await expect(showing(page, 'Showing 1–1 of 1 deals')).toBeVisible()
}

async function changeStage(page: Page, destination: string) {
  await stage(page).click()
  await page.getByRole('option', { name: destination, exact: true }).click()
}

async function selectPage(page: Page) {
  await page.getByRole('checkbox', { name: 'Select all deals on this page' }).check()
}

async function confirmBulk(page: Page, total: number, destination: string) {
  await page.getByRole('combobox', { name: 'Destination stage for selected deals' }).selectOption(destination)
  await page.getByRole('button', { name: 'Move to stage', exact: true }).click()
  await expect(page.getByRole('dialog', { name: `Move ${total.toLocaleString('en-US')} deals?` })).toBeVisible()
  await page.getByRole('button', { name: 'Confirm move', exact: true }).click()
}

test('50,000 records, bounded DOM, filters, global selection, keyboard, warm load', async ({ page }) => {
  await openFresh(page)
  await expect(page.locator('tbody tr')).toHaveCount(100)
  let start = performance.now()
  await page.getByRole('combobox', { name: 'Rows per page' }).selectOption('200')
  await expect(page.locator('tbody tr')).toHaveCount(200)
  console.log('100 → 200 rows (ms):', Math.round(performance.now() - start))
  start = performance.now()
  await page.getByRole('button', { name: 'Last page' }).click()
  await expect(showing(page, 'Showing 49,801–50,000 of 50,000 deals')).toBeVisible()
  console.log('Last page (ms):', Math.round(performance.now() - start))
  await page.getByRole('button', { name: 'First page' }).click()
  await page.getByRole('combobox', { name: 'Rows per page' }).selectOption('100')

  start = performance.now()
  await page.getByRole('button', { name: 'My Deals', exact: true }).click()
  await expect(showing(page, 'Showing 1–100 of 2,537 deals')).toBeVisible()
  console.log('My Deals filter (ms):', Math.round(performance.now() - start))
  await page.getByRole('button', { name: 'All Deals', exact: true }).click()
  await expect(showing(page, 'Showing 1–100 of 50,000 deals')).toBeVisible()

  await selectPage(page)
  await page.getByRole('button', { name: 'Select all 50,000 matching deals' }).click()
  await expect(page.getByText('50,000 selected', { exact: true })).toBeVisible()
  await page.getByRole('combobox', { name: 'Destination stage for selected deals' }).selectOption('Lost')
  await page.getByRole('button', { name: 'Move to stage', exact: true }).click()
  await expect(page.getByRole('dialog', { name: 'Move 50,000 deals?' })).toBeVisible()
  await page.getByRole('button', { name: 'Cancel', exact: true }).click()
  await expect(page.getByText('50,000 selected', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Clear', exact: true }).click()

  const filter = page.getByRole('combobox', { name: 'Filter by stage: All stages' })
  await filter.press('Enter')
  await page.getByRole('option', { name: 'All stages', exact: true }).press('End')
  await page.getByRole('option', { name: 'Lost', exact: true }).press('ArrowUp')
  await page.getByRole('option', { name: 'Won', exact: true }).press('Enter')
  await expect(page.getByRole('combobox', { name: 'Filter by stage: Won' })).toBeVisible()
  await expect(showing(page, 'Showing 1–100 of 4,000 deals')).toBeVisible()
  await page.getByRole('button', { name: 'Clear all', exact: true }).click()

  start = performance.now()
  await searchDeal(page)
  console.log('Debounced exact ID search (ms):', Math.round(performance.now() - start))
  await page.getByRole('button', { name: 'Clear all', exact: true }).click()
  start = performance.now()
  await page.reload()
  await expect(showing(page, 'Showing 1–100 of 50,000 deals')).toBeVisible()
  console.log('Warm reload + table ready (ms):', Math.round(performance.now() - start))
})

test('single rollback, retry, thousand-deal bulk move and partial failure', async ({ page }) => {
  await openFresh(page)
  await searchDeal(page)
  await expect(stage(page, 'New Lead')).toBeVisible()
  await reliable(page, undefined, true)
  await changeStage(page, 'Contacted')
  await expect(page.getByText('Save failed', { exact: true })).toBeVisible()
  await expect(stage(page, 'New Lead')).toBeVisible()
  await page.getByRole('button', { name: 'Retry save for Premium Subscription' }).click()
  await expect(stage(page, 'Contacted')).toBeEnabled()
  await expect(page.getByRole('cell', { name: '✓ Saved', exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Clear all', exact: true }).click()

  await page.getByRole('button', { name: 'My Deals', exact: true }).click()
  await expect(showing(page, 'Showing 1–100 of 2,537 deals')).toBeVisible()
  await selectPage(page)
  await page.getByRole('button', { name: 'Select all 2,537 matching deals' }).click()
  const start = performance.now()
  await confirmBulk(page, 2537, 'Lost')
  const bulk = page.getByRole('region', { name: 'Bulk move status' })
  await expect(bulk.getByText('Move finished', { exact: true })).toBeVisible({ timeout: 60_000 })
  console.log('2,537 selection → bulk completion (ms, includes confirmation interaction):', Math.round(performance.now() - start))
  await expect(bulk.getByText('2,374 saved', { exact: true })).toBeVisible()
  await expect(bulk.getByText('163 skipped', { exact: true })).toBeVisible()
  await expect(bulk.getByText('0 failed', { exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: /Lost 5,374/ })).toBeVisible()
  await page.getByRole('button', { name: 'Clear', exact: true }).click()
  await page.getByRole('button', { name: 'Dismiss summary' }).click()

  await page.getByRole('button', { name: 'All Deals', exact: true }).click()
  await page.getByRole('combobox', { name: 'Filter by stage: All stages' }).click()
  await page.getByRole('option', { name: 'New Lead', exact: true }).click()
  await page.getByRole('combobox', { name: 'Rows per page' }).selectOption('25')
  await reliable(page, undefined, true)
  await selectPage(page)
  await confirmBulk(page, 25, 'Lost')
  await expect(bulk.getByText('Move finished with save issues', { exact: true })).toBeVisible()
  await expect(bulk.getByText('24 saved', { exact: true })).toBeVisible()
  await expect(bulk.getByText('1 failed', { exact: true })).toBeVisible()
  await bulk.getByRole('button', { name: 'Retry 1 failed saves' }).click()
  await expect(bulk.getByText('Move finished', { exact: true })).toBeVisible()
  await expect(bulk.getByText('1 saved', { exact: true })).toBeVisible()
  await expect(bulk.getByText('0 failed', { exact: true })).toBeVisible()
})

test('same-context live update, version conflict, and explicit resolution', async ({ page, context }) => {
  await openFresh(page)
  await searchDeal(page)
  await reliable(page, 3000)
  const other = await context.newPage()
  await other.goto('/')
  await expect(showing(other, 'Showing 1–100 of 50,000 deals')).toBeVisible({ timeout: 60_000 })
  await other.getByRole('combobox', { name: 'Current salesperson: Priya Sharma' }).click()
  await other.getByRole('option', { name: 'Meera Nair', exact: true }).click()
  await expect(other.getByRole('combobox', { name: 'Current salesperson: Meera Nair' })).toBeVisible()
  await searchDeal(other)
  await reliable(other, 3000)

  async function collide(first: string, second: string) {
    await stage(page).click()
    await stage(other).click()
    await Promise.all([
      page.getByRole('option', { name: first, exact: true }).click(),
      other.getByRole('option', { name: second, exact: true }).click(),
    ])
    const hasConflict = (p: Page) => p.getByText('Save issues', { exact: true }).isVisible()
    await expect.poll(async () => Number(await hasConflict(page)) + Number(await hasConflict(other))).toBe(1)
    const firstLost = await hasConflict(page)
    const loser = firstLost ? page : other
    const winner = firstLost ? other : page
    const requested = firstLost ? first : second
    const latest = firstLost ? second : first
    await expect(stage(winner, latest)).toBeEnabled()
    const review = loser.getByRole('button', { name: `Review conflict for ${dealId}` })
    if (!(await review.isVisible())) await loser.getByText('Save issues', { exact: true }).click()
    await review.click()
    await expect(loser.getByRole('dialog', { name: 'Resolve save conflict' })).toBeVisible()
    return { loser, winner, requested, latest }
  }

  const first = await collide('Proposal Sent', 'Negotiation')
  await first.loser.getByRole('button', { name: 'Keep latest', exact: true }).click()
  await expect(stage(first.loser, first.latest)).toBeEnabled()
  await expect(first.loser.getByRole('cell', { name: '✓ Saved', exact: true })).toBeVisible()

  const second = await collide('Won', 'Contacted')
  await second.loser.getByRole('button', { name: 'Apply my change', exact: true }).click()
  await expect(stage(second.loser, second.requested)).toBeEnabled()
  await expect(second.loser.getByRole('cell', { name: '✓ Saved', exact: true })).toBeVisible()
  await expect(stage(second.winner, second.requested)).toBeVisible()

  // Confirm filtered membership is stable until the user requests a refresh.
  await page.getByRole('combobox', { name: 'Filter by stage: All stages' }).click()
  await page.getByRole('option', { name: second.requested, exact: true }).click()
  await expect(showing(page, 'Showing 1–1 of 1 deals')).toBeVisible()
  await changeStage(other, 'Demo Done')
  await expect(stage(page, 'Demo Done')).toBeVisible()
  await expect(showing(page, 'Showing 1–1 of 1 deals')).toBeVisible()
  await page.getByRole('button', { name: 'Refresh view', exact: true }).click()
  await expect(showing(page, 'Showing 0–0 of 0 deals')).toBeVisible()
})
