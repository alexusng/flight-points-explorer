import { expect, test, type Page } from '@playwright/test'

const problems = new WeakMap<Page, string[]>()

test.beforeEach(async ({ page, baseURL }) => {
  const found: string[] = []
  problems.set(page, found)
  page.on('pageerror', (e) => found.push(e.message))
  page.on('console', (m) => m.type() === 'error' && found.push(m.text()))
  page.on('request', (r) => {
    if (!r.url().startsWith(baseURL!) && !r.url().startsWith('blob:') && !r.url().startsWith('data:')) found.push(`outside request: ${r.url()}`)
  })
  await page.goto('./')
})
test.afterEach(({ page }) => expect(problems.get(page)).toEqual([]))

const noSidewaysScroll = async (page: Page) =>
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0)

const inDays = (days: number) => {
  const d = new Date(Date.now() + days * 86_400_000)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}
const offer = (change: object = {}) => ({
  programName: 'ANA Mileage Club', origin: 'ORD', destination: 'HND', departureDate: inDays(20), cabin: 'business',
  milesPerPassenger: 60000, observedAt: null, seats: 2, operatingCarrier: 'Example Air', flightNumber: 'EX1',
  departureAt: `${inDays(20)}T10:00`, taxes: { amount: 100, currency: 'USD', scope: 'per_person' }, ...change,
})
const file = (...offers: object[]) => JSON.stringify({ version: 1, source: 'Seats.aero', offers })
const importText = async (page: Page, text: string) => {
  await page.getByRole('button', { name: 'My results' }).click()
  await page.getByLabel(/Paste the assistant/).fill(text)
  await page.getByRole('button', { name: 'Import', exact: true }).click()
}

test('demo search shows labeled results and the math', async ({ page }, info) => {
  await page.getByRole('button', { name: 'Search demo flights' }).click()
  await expect(page.getByText('Enter a three-letter airport code')).toBeVisible()
  await expect(page.getByLabel('To', { exact: true })).toBeFocused()
  await page.getByLabel('To', { exact: true }).fill('hnd')
  await page.keyboard.press('Enter')
  await expect(page.getByText('DEMO: made-up flights and prices')).toBeVisible()
  await page.locator('summary').first().press('Enter')
  await expect(page.getByText('Amex points to transfer').first()).toBeVisible()
  await expect(page.getByText('Transfers are final.').first()).toBeVisible()
  await noSidewaysScroll(page)
  await page.screenshot({ path: `test-results/demo-${info.project.name}.png` })
})

test('imports results, groups one flight and ranks unknown prices last', async ({ page }, info) => {
  await importText(page, '```json\n' + file(
    offer({ programName: 'United MileagePlus', milesPerPassenger: 100 }),
    offer({ programName: 'Cathay Pacific Asia Miles', milesPerPassenger: 80000 }), offer()) + '\n```')
  await expect(page.getByRole('heading', { name: '1 flight for 1 traveler' })).toBeVisible()
  await expect(page.locator('ol summary')).toHaveText([/ANA.*60,000/, /Cathay.*100,000/, /United.*no Amex transfer/])
  await expect(page.getByRole('link', { name: 'Seats.aero', exact: true })).toHaveAttribute('href', 'https://seats.aero')
  await page.locator('ol summary').first().click()
  await page.getByLabel(/Cash price/).first().fill('1300')
  await expect(page.getByText('2.00¢ per Amex point')).toBeVisible()
  await noSidewaysScroll(page)
  await page.screenshot({ path: `test-results/import-${info.project.name}.png`, fullPage: true })
  await page.getByLabel('Travelers').selectOption('3')
  await expect(page.getByText('Not enough seats for 3')).toHaveCount(3)
  await page.reload()
  await expect(page.getByRole('heading', { name: '1 flight for 1 traveler' })).toBeVisible()
})

test('a bad import explains itself and does not fall back to demo', async ({ page }) => {
  await importText(page, file(offer({ milesPerPassenger: 'lots', bookingUrl: 'javascript:alert(1)' })))
  await expect(page.getByRole('alert')).toContainText('offers.0.milesPerPassenger')
  await expect(page.getByRole('alert')).toContainText('offers.0.bookingUrl')
  await expect(page.getByText(/DEMO/)).toHaveCount(0)
})

test('copies a prompt for the search', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  await page.getByRole('button', { name: 'My results' }).click()
  await page.getByLabel('To', { exact: true }).fill('HND')
  await page.getByRole('button', { name: 'Copy search prompt' }).click()
  await expect(page.getByText('Prompt copied.')).toBeVisible()
  expect(await page.evaluate(() => navigator.clipboard.readText())).toContain('from ORD to HND')
})

test('settings persist, change results, and can be cleared', async ({ page }, info) => {
  await importText(page, file(offer()))
  await page.getByRole('link', { name: 'Settings' }).click()
  await page.getByLabel('Amex Membership Rewards points').fill('40000')
  await page.locator('summary', { hasText: 'ANA Mileage Club' }).click()
  await page.locator('#miles-ana').fill('10000')
  await page.locator('#bonus-ana').fill('25')
  await noSidewaysScroll(page)
  await page.getByLabel('Theme').selectOption('dark')
  await page.screenshot({ path: `test-results/settings-${info.project.name}.png` })
  await page.reload()
  await expect(page.getByLabel('Amex Membership Rewards points')).toHaveValue('40,000')
  await page.getByRole('link', { name: 'Back to search' }).click()
  await expect(page.locator('ol summary')).toContainText('40,000')
  await page.screenshot({ path: `test-results/dark-${info.project.name}.png` })
  await page.getByRole('link', { name: 'Settings' }).click()
  page.once('dialog', (d) => d.accept())
  await page.getByRole('button', { name: 'Clear everything' }).click()
  expect(await page.evaluate(() => [localStorage.length, sessionStorage.length])).toEqual([0, 0])
})

test('works offline, caches no personal data, and leaves other apps alone', async ({ page, context }) => {
  await page.evaluate(() => caches.open('some-other-app'))
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => true))
  await importText(page, file(offer()))
  await page.reload()
  await context.setOffline(true)
  await page.reload()
  await expect(page.getByRole('heading', { name: '1 flight for 1 traveler' })).toBeVisible()
  await context.setOffline(false)
  const cached = await page.evaluate(async () => {
    const names = await caches.keys()
    const mine = await caches.open(names.find((n) => n.startsWith('points-explorer-'))!)
    return { names, urls: (await mine.keys()).map((r) => new URL(r.url).pathname) }
  })
  expect(cached.names).toContain('some-other-app')
  expect(cached.urls.every((u) => /^\/points-explorer\/(assets\/.*|icons\/.*|example-awards\.json|manifest\.webmanifest)?$/.test(u))).toBe(true)
})

test('manifest and icons resolve under the subpath', async ({ page }) => {
  const sizes = await page.evaluate(async () => {
    const url = document.querySelector<HTMLLinkElement>('link[rel=manifest]')!.href
    const manifest = await (await fetch(url)).json() as { icons: { src: string; sizes: string }[] }
    return Promise.all(manifest.icons.map(async (icon) => {
      const image = await createImageBitmap(await (await fetch(new URL(icon.src, url))).blob())
      return [icon.sizes, `${image.width}x${image.height}`]
    }))
  })
  expect(sizes).toHaveLength(3)
  for (const [declared, actual] of sizes) expect(actual).toBe(declared)
})

test('the page is not allowed to contact other sites', async ({ page }) => {
  const blocked = await page.evaluate(() => fetch('https://example.com').then(() => false, () => true))
  expect(blocked).toBe(true)
  problems.get(page)!.splice(0)
})
