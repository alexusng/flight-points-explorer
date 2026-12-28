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

/** Every way to book on screen. The first one in each row is its best price. */
const ways = (page: Page) => page.locator('main section > ol button:not([aria-expanded])')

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
  await page.getByText('Type it in or use a file').click()
  await page.getByLabel(/Assistant’s reply/).fill(text)
  await page.getByRole('button', { name: 'Import', exact: true }).click()
}

test('checks the form and fits the screen', async ({ page }, info) => {
  await expect(page.getByText(/demo/i)).toHaveCount(0)
  await page.getByRole('link', { name: 'Copy and open Claude' }).click()
  await expect(page.getByText('Enter a city or airport code')).toBeVisible()
  await expect(page.getByLabel('To', { exact: true })).toBeFocused()
  await page.getByLabel('To', { exact: true }).fill('hnd')
  await expect(page.locator('form p', { hasText: 'Tokyo Haneda' })).toBeVisible()
  await page.getByRole('button', { name: 'Swap airports' }).click()
  await expect(page.getByLabel('From', { exact: true })).toHaveValue('HND')
  await noSidewaysScroll(page)
  await page.screenshot({ path: `test-results/search-${info.project.name}.png`, fullPage: true })
})

test('imports results, groups one flight and ranks unknown prices last', async ({ page }, info) => {
  await importText(page, '```json\n' + file(
    offer({ programName: 'Korean Air SKYPASS', milesPerPassenger: 100 }),
    offer({ programName: 'Cathay Pacific Asia Miles', milesPerPassenger: 80000 }), offer()) + '\n```')
  await expect(page.getByRole('heading', { name: '1 flight for 1 traveler' })).toBeVisible()
  await expect(ways(page)).toHaveCount(1)
  await page.getByRole('button', { name: '2 more ways to book, from 100,000' }).click()
  await expect(ways(page)).toHaveText([/ANA.*60,000/, /Cathay.*100,000/, /Korean.*no Amex transfer/])
  await expect(page.getByRole('link', { name: 'Seats.aero', exact: true })).toHaveAttribute('href', 'https://seats.aero')
  await ways(page).first().click()
  await page.getByLabel(/Cash price/).fill('1300')
  await expect(page.getByText('Each point replaces 2.00¢ of cash')).toBeVisible()
  await expect(page.getByText('about 130,000 points at 1¢ each')).toBeVisible()
  await expect(page.getByRole('dialog').getByText('Good deal · 2.0¢ per point')).toBeVisible()
  await noSidewaysScroll(page)
  await page.screenshot({ path: `test-results/import-${info.project.name}.png` })
  await page.getByRole('button', { name: 'Close' }).click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await page.getByLabel('Travelers').selectOption('3')
  await expect(page.getByText('Not enough seats for 3')).toHaveCount(3)
  await page.reload()
  await expect(page.getByRole('heading', { name: '1 flight for 3 travelers' })).toBeVisible()
  await page.getByRole('link', { name: 'Search', exact: true }).click()
  await page.getByRole('link', { name: 'Results' }).click()
  await expect(page.getByRole('button', { name: '2 more ways to book, from 300,000' })).toBeVisible()
})

const savedDates = (page: Page) => page.evaluate(() => {
  const { query } = JSON.parse(localStorage.getItem('points-explorer:draft') ?? '{}') as { query: { startDate: string; endDate: string } }
  return [query.startDate, query.endDate]
})
const inWords = (days: number) => new Date(`${inDays(days)}T00:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })

test('takes the whole trip in one text box', async ({ page }) => {
  const box = page.getByLabel('Trip dates')
  await box.fill(`${inWords(20)} - ${inWords(25)}`)
  await expect(page.getByText(/Leave .* Return .*, 5 nights/)).toBeVisible()
  await page.getByLabel('To', { exact: true }).fill('HND')
  expect(await savedDates(page)).toEqual([inDays(20), inDays(25)])
  await page.reload()
  await expect(box).toHaveValue(new RegExp(`^${inWords(20)}.* - ${inWords(25)}, \\d{4}$`))
  await box.fill(inWords(30))
  await expect(page.getByText(/One way, leave/)).toBeVisible()
  expect(await savedDates(page)).toEqual([inDays(30), ''])
  await box.fill('next week')
  await expect(page.getByText('Not a date yet.')).toBeVisible()
  await page.getByRole('button', { name: 'Just copy' }).click()
  await expect(page.getByText('Enter dates like Jan 15 - Jan 20')).toBeVisible()
  await expect(box).toBeFocused()
  await expect(page.getByText(/Prompt copied/)).toHaveCount(0)
  await noSidewaysScroll(page)
})

test('picks both dates in one popup', async ({ page }, info) => {
  const label = (days: number) => new Intl.DateTimeFormat('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' })
    .format(new Date(`${inDays(days)}T00:00`))
  const day = (days: number) => page.getByRole('button', { name: label(days), exact: true })
  const calendar = page.getByRole('button', { name: 'Pick dates on a calendar' })
  await calendar.click()
  await expect(day(14)).toBeFocused()
  await day(20).click()
  await expect(page.getByText('Now tap the day you return.')).toBeVisible()
  await day(25).click()
  await expect(day(22)).toHaveAttribute('aria-pressed', 'true')
  expect(await page.getByRole('dialog').evaluate((d) => d.scrollWidth - d.clientWidth)).toBeLessThanOrEqual(0)
  await page.screenshot({ path: `test-results/dates-${info.project.name}.png` })
  await page.getByRole('button', { name: 'Done' }).click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  expect(await savedDates(page)).toEqual([inDays(20), inDays(25)])

  await calendar.click()
  await day(30).click()
  await day(28).click() // Earlier than the first tap, so it starts over.
  await page.keyboard.press('ArrowRight')
  await expect(day(29)).toBeFocused()
  await page.getByRole('button', { name: 'One way' }).click()
  expect(await savedDates(page)).toEqual([inDays(28), ''])

  await calendar.click()
  await day(40).click()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).toHaveCount(0)
  expect(await savedDates(page)).toEqual([inDays(28), ''])
  await page.screenshot({ path: `test-results/dates-field-${info.project.name}.png` })
})

test('adds up a round trip and lets each flight be changed', async ({ page }, info) => {
  const back = (change: object) => offer({ origin: 'HND', destination: 'ORD', departureDate: inDays(25), departureAt: `${inDays(25)}T17:00`, ...change })
  await page.getByLabel('To', { exact: true }).fill('HND')
  await page.getByLabel('Trip dates').fill(`${inWords(20)} - ${inWords(25)}`)
  await importText(page, file(
    offer(), offer({ flightNumber: 'EX2', milesPerPassenger: 70000 }),
    back({ flightNumber: 'EX3', milesPerPassenger: 55000 }), back({ flightNumber: 'EX4', milesPerPassenger: 90000 })))
  const panel = page.getByRole('region', { name: /round trip/i })
  await expect(panel).toContainText('Cheapest round trip')
  await expect(panel).toContainText('115,000')
  await expect(panel).toContainText('$200.00')
  await noSidewaysScroll(page)
  await page.screenshot({ path: `test-results/round-trip-${info.project.name}.png`, fullPage: true })
  await expect(page.locator('main section > ol > li')).toHaveCount(2)
  await page.locator('main section > ol > li').filter({ hasText: 'EX2' }).getByLabel('Use for my outbound').check()
  await expect(panel).toContainText('Your round trip')
  await expect(panel).toContainText('125,000')
  await page.getByRole('button', { name: 'Back to ORD (2)' }).click()
  await page.locator('main section > ol > li').filter({ hasText: 'EX4' }).getByLabel('Use for my return').check()
  await expect(panel).toContainText('160,000')
  await panel.getByRole('button', { name: /Use the cheapest instead/ }).first().click()
  await expect(panel).toContainText('150,000')
  await panel.getByRole('button', { name: /^Back/ }).click()
  await expect(page.getByRole('dialog')).toContainText('EX4')
  await page.getByRole('button', { name: 'Close' }).click()
  await page.reload()
  await expect(panel).toContainText('115,000')
})

test('says when only one direction came back', async ({ page }) => {
  await page.getByLabel('To', { exact: true }).fill('HND')
  await importText(page, file(offer()))
  await expect(page.getByText('No return flights came back.')).toBeVisible()
  await expect(page.getByRole('region', { name: /round trip/i })).toHaveCount(0)
  await page.getByText('Get more results', { exact: true }).click()
  await page.getByRole('button', { name: 'Copy follow-up' }).click()
  await expect(page.getByLabel('Search prompt')).toHaveValue(/any flights from HND to ORD\. Search that direction now/)
  await importText(page, file(offer({ origin: 'HND', destination: 'ORD', departureDate: inDays(25), departureAt: `${inDays(25)}T17:00`, flightNumber: 'EX3' })))
  await expect(page.getByRole('region', { name: /round trip/i })).toBeVisible()
  await page.getByText('Get more results', { exact: true }).click()
  await page.getByRole('button', { name: 'Copy follow-up' }).click()
  await expect(page.getByLabel('Search prompt')).not.toHaveValue(/Search that direction now/)
})

test('finds trips through a hub and keeps the halves out of the flight list', async ({ page }, info) => {
  await page.getByLabel('To', { exact: true }).fill('SGN')
  await page.getByLabel('Trip dates').fill(`${inWords(20)} - ${inWords(30)}`)
  await importText(page, file(offer({ destination: 'SGN', programName: 'United MileagePlus' })))
  await expect(page.getByText('Only United MileagePlus came back for this route.')).toBeVisible()
  await page.getByRole('button', { name: 'See hub options' }).click()
  await expect(page.locator('#hubs > summary')).toBeFocused()
  const panel = page.getByRole('region', { name: 'Try nearby hubs' })
  await expect(panel.getByRole('button', { name: 'Remove Hong Kong (HKG)' })).toBeVisible()
  await noSidewaysScroll(page)
  await panel.getByRole('button', { name: 'Just copy' }).click()
  await expect(panel.getByLabel('Search prompt')).toHaveValue(/1\. ORD to HKG, departing/)
  await page.screenshot({ path: `test-results/hub-ask-${info.project.name}.png`, fullPage: true })
  await panel.getByText('Type it in or use a file').click()
  const at = (days: number, time: string) => ({ departureDate: inDays(days), departureAt: `${inDays(days)}T${time}` })
  await panel.getByLabel(/Assistant’s reply/).fill(file(
    offer({ destination: 'HKG', flightNumber: 'CX1', milesPerPassenger: 38000, durationMinutes: 960, ...at(20, '10:00'), arrivalAt: `${inDays(21)}T15:00` }),
    offer({ origin: 'HKG', destination: 'SGN', flightNumber: 'VN1', milesPerPassenger: 9000, durationMinutes: 150, taxes: { amount: 780, currency: 'HKD', scope: 'per_person' }, ...at(21, '20:00') }),
    offer({ origin: 'HKG', destination: 'SGN', flightNumber: 'VN2', milesPerPassenger: 5000, ...at(21, '16:00') }),
    offer({ origin: 'SGN', destination: 'HKG', flightNumber: 'VN3', milesPerPassenger: 9000, ...at(30, '08:00'), arrivalAt: `${inDays(30)}T12:00` }),
    offer({ origin: 'HKG', destination: 'ORD', flightNumber: 'CX2', milesPerPassenger: 40000, ...at(30, '21:00') })))
  await panel.getByRole('button', { name: 'Import', exact: true }).click()
  const hubs = page.getByRole('region', { name: /through a hub/i })
  await expect(hubs).toContainText('5h 0m between flights')
  await expect(hubs).toContainText('47,000')
  await expect(hubs).toContainText('23h 30m in all')
  await expect(hubs).toContainText('+ about $200')
  await expect(page.getByRole('button', { name: 'See hub options' })).toHaveCount(0)
  const round = page.getByRole('region', { name: /round trip/i })
  await expect(round).toContainText('96,000')
  await expect(round).toContainText('as four one-way awards')
  await hubs.getByLabel('Longest wait').selectOption('6')
  await expect(hubs).toContainText('47,000')
  await expect(hubs).toContainText('No flights here connect in 3 to 6 hours')
  await hubs.getByLabel('Longest wait').selectOption('24')
  await page.locator('main section > ol > li').getByLabel('Use for my outbound').check()
  await expect(round).toContainText('as three one-way awards')
  await round.getByRole('button', { name: /Use the cheapest instead/ }).click()
  await expect(hubs).not.toContainText('VN2')
  await expect(page.locator('#results-title')).toHaveText('1 flight for 1 traveler')
  await noSidewaysScroll(page)
  await page.screenshot({ path: `test-results/hub-trips-${info.project.name}.png`, fullPage: true })
  await hubs.getByRole('button', { name: /HKG → SGN/ }).click()
  await expect(page.getByRole('dialog')).toContainText('VN1')
  await page.getByRole('button', { name: 'Close' }).click()
  await page.reload()
  await expect(hubs).toContainText('47,000')
})

test('starts with hubs when a route has no flights of its own', async ({ page }) => {
  await page.getByLabel('To', { exact: true }).fill('HAN')
  await page.getByText('Few results or one airline? Try nearby hubs').click()
  await page.getByRole('region', { name: 'Try nearby hubs' }).getByRole('button', { name: 'Just copy' }).click()
  await importText(page, file(
    offer({ destination: 'HKG', arrivalAt: `${inDays(21)}T15:00` }),
    offer({ origin: 'HKG', destination: 'HAN', flightNumber: 'VN1', departureDate: inDays(21), departureAt: `${inDays(21)}T20:00` })))
  await expect(page.locator('#results-title')).toHaveText('1 trip through a hub for 1 traveler')
  await expect(page.getByText('flights came back')).toHaveCount(0)
})

test.describe('on an iPhone', () => {
  test.use({ userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1' })
  test('opens the ChatGPT app with the prompt filled in', async ({ page, context }) => {
    await context.route('https://chatgpt.com/**', (route) => route.fulfill({ body: 'stub', contentType: 'text/html' }))
    const link = page.getByRole('link', { name: 'Copy and open ChatGPT' })
    await expect(link).toHaveAttribute('href', 'https://chatgpt.com/open-app')
    await expect(link).not.toHaveAttribute('target')
    await page.getByLabel('To', { exact: true }).fill('HND')
    await link.click()
    await page.waitForURL('https://chatgpt.com/?prompt=*')
    const params = new URL(page.url()).searchParams
    expect([...params.keys()]).toEqual(['prompt'])
    expect(params.get('prompt')).toContain('to HND')
    // Leaving in the same tab is the one outside request allowed here.
    expect(problems.get(page)!.splice(0)).toEqual([`outside request: ${page.url()}`])
  })
})

test('keeps the search and the results after the app is closed', async ({ page, context }) => {
  await page.getByLabel('To', { exact: true }).fill('HND')
  await page.getByLabel('Travelers').selectOption('4')
  await page.reload()
  await expect(page.getByLabel('To', { exact: true })).toHaveValue('HND')
  await expect(page.getByLabel('Travelers')).toHaveValue('4')
  await importText(page, file(offer({ seats: 4 })))
  await page.getByRole('link', { name: 'Search', exact: true }).click()
  await page.getByLabel('To', { exact: true }).fill('CDG')
  await page.getByLabel('Add to my current results (1)').check()
  const reopened = await context.newPage()
  await reopened.goto(page.url())
  await expect(reopened.getByLabel('To', { exact: true })).toHaveValue('CDG')
  await expect(reopened.getByLabel('Add to my current results (1)')).toBeChecked()
  await reopened.getByRole('link', { name: 'Results' }).click()
  await expect(reopened.locator('#results-title')).toHaveText('1 flight for 4 travelers')
})

test('gives the top spot and the badge to a flight with enough seats', async ({ page }) => {
  await importText(page, file(
    offer({ seats: 1, milesPerPassenger: 50000 }), offer({ flightNumber: 'EX2', seats: 4 }), offer({ flightNumber: 'EX3', milesPerPassenger: 'lots' })))
  await expect(page.getByText('Skipped 1 of 3 results')).toBeVisible()
  await page.getByLabel('Travelers').selectOption('4')
  await expect(page.locator('ol > li').filter({ hasText: 'Fewest points' })).toContainText('EX2')
  await expect(page.locator('main section > ol > li').first()).toContainText('EX2')
})

test('applies the search limits itself, and keeps filters after a reload', async ({ page }) => {
  await page.getByText('More options').click()
  await page.getByRole('combobox', { name: 'Airlines' }).selectOption('ANA')
  await page.getByLabel('Nonstop only').check()
  await importText(page, file(
    offer({ operatingCarrier: 'NH', stops: 0 }), offer({ operatingCarrier: 'United', flightNumber: 'UA1', stops: 0 }), offer({ operatingCarrier: 'ANA', flightNumber: 'NH2', stops: 1 })))
  await expect(page.locator('#results-title')).toHaveText('1 flight for 1 traveler')
  await expect(page.getByText('1 of 3 prices')).toBeVisible()
  await page.getByText('Filters (2 on)').click()
  await page.getByLabel('Nonstop only').uncheck()
  await expect(page.locator('#results-title')).toHaveText('2 flights for 1 traveler')
  await page.reload()
  await expect(page.locator('#results-title')).toHaveText('2 flights for 1 traveler')
  await page.getByRole('link', { name: 'Search', exact: true }).click()
  await page.getByLabel('Add to my current results (3)').check()
  await importText(page, file(offer({ operatingCarrier: 'United', flightNumber: 'UA3', stops: 0 })))
  await expect(page.locator('#results-title')).toHaveText('4 flights for 1 traveler')
})

test('a reply with no flights explains why and keeps earlier results', async ({ page }, info) => {
  await importText(page, file(offer()))
  await page.getByRole('link', { name: 'Search', exact: true }).click()
  await importText(page, JSON.stringify({ version: 2, source: 'Seats.aero', columns: ['programName'], rows: [] }))
  await expect(page.getByRole('alert')).toContainText('could not use Seats.aero')
  await expect(page.getByRole('link', { name: 'add the Seats.aero plugin' }).last()).toBeVisible()
  await noSidewaysScroll(page)
  await page.screenshot({ path: `test-results/empty-${info.project.name}.png`, fullPage: true })
  await page.reload()
  await page.getByRole('link', { name: 'Results' }).click()
  await expect(page.locator('#results-title')).toHaveText('1 flight for 1 traveler')
})

test('a bad import explains itself', async ({ page }) => {
  await importText(page, file(offer({ milesPerPassenger: 'lots', bookingUrl: 'javascript:alert(1)' })))
  await expect(page.getByRole('alert')).toContainText('Result 1, milesPerPassenger')
  await expect(page.getByRole('alert')).toContainText('Result 1, bookingUrl')
  await expect(page.locator('#results-title')).toHaveCount(0)
})

test('copies the prompt, refuses it as a reply, then pastes the real reply', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  await page.getByLabel('To', { exact: true }).fill('HND')
  await page.getByRole('button', { name: 'Just copy' }).click()
  await expect(page.getByText(/Prompt copied/)).toBeVisible()
  expect(await page.evaluate(() => navigator.clipboard.readText())).toContain('from ORD to HND')
  await page.getByRole('button', { name: 'Paste reply' }).click()
  await expect(page.getByRole('alert')).toContainText('That is the search prompt')
  await page.evaluate((text) => navigator.clipboard.writeText(text), file(offer()))
  await page.getByRole('button', { name: 'Paste reply' }).click()
  await expect(page.locator('#results-title')).toBeFocused()
  await expect(page.locator('#results-title')).toHaveText('1 flight for 1 traveler')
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
  await page.getByRole('link', { name: 'Results' }).click()
  await expect(ways(page)).toContainText('40,000')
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

test('says when only one cabin came back', async ({ page }) => {
  const note = page.getByText('Only business came back.')
  await importText(page, file(offer()))
  await expect(note).toBeVisible()
  await page.getByText('Filters', { exact: true }).click()
  await page.getByRole('combobox', { name: 'Cabin' }).selectOption('business')
  await expect(note).toHaveCount(0)
  await page.getByRole('link', { name: 'Search', exact: true }).click()
  await importText(page, file(offer(), offer({ cabin: 'economy', flightNumber: 'EX2' })))
  await expect(page.locator('#results-title')).toHaveText('2 flights for 1 traveler')
  await expect(note).toHaveCount(0)
})

test('sorts and filters several flights', async ({ page }, info) => {
  await importText(page, file(
    offer({ arrivalAt: `${inDays(21)}T14:20`, durationMinutes: 800, stops: 0 }),
    offer({ programName: 'Air Canada Aeroplan', milesPerPassenger: 75000 }),
    offer({ flightNumber: 'SA7', operatingCarrier: 'Sample Air', cabin: 'economy', milesPerPassenger: 30000, programName: 'Aeromexico Rewards', departureAt: null, stops: 1 }),
    offer({ flightNumber: 'SA9', operatingCarrier: 'Sample Air', cabin: 'first', departureDate: inDays(15), departureAt: `${inDays(15)}T08:00`, taxes: null, programName: 'Korean Air SKYPASS' })))
  await expect(page.locator('#results-title')).toHaveText('3 flights for 1 traveler')
  await expect(page.getByText('Fewest points')).toHaveCount(1)
  await page.screenshot({ path: `test-results/results-${info.project.name}.png`, fullPage: true })
  const first = ways(page).first()
  await page.getByRole('button', { name: 'Lowest first' }).click()
  await expect(first).toContainText('ANA')
  await expect(page.getByText('Fewest points')).toHaveCount(0)
  await page.screenshot({ path: `test-results/descending-${info.project.name}.png` })
  await page.getByRole('button', { name: 'Date', exact: true }).click()
  await expect(first).toContainText('Korean')
  await page.getByRole('button', { name: 'Earliest first' }).click()
  await expect(page.getByRole('button', { name: 'Latest first' })).toBeVisible()
  await expect(first).not.toContainText('Korean')
  await page.getByText('Filters', { exact: true }).click()
  await page.getByRole('combobox', { name: 'Airlines' }).selectOption('Example Air')
  await expect(page.locator('#results-title')).toHaveText('1 flight for 1 traveler')
  await page.getByRole('combobox', { name: 'Airlines' }).selectOption('Sample Air')
  await expect(page.locator('#results-title')).toHaveText('3 flights for 1 traveler')
  await page.screenshot({ path: `test-results/filters-${info.project.name}.png` })
  await page.getByRole('button', { name: 'Remove Example Air' }).click()
  await page.getByLabel('Bookable with Amex points').check()
  await page.getByRole('combobox', { name: 'Cabin' }).selectOption('economy')
  await expect(page.locator('#results-title')).toHaveText('1 flight for 1 traveler')
  await noSidewaysScroll(page)
})

for (const [name, url] of [['Claude', 'https://claude.ai/new'], ['ChatGPT', 'https://chatgpt.com/']] as const) {
  test(`copies the prompt and opens ${name}`, async ({ page, context }, info) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write'])
    await context.route((to) => to.origin === new URL(url).origin, (route) => route.fulfill({ body: 'stub', contentType: 'text/html' }))
    await page.getByLabel('To', { exact: true }).fill('HND')
    await page.getByText('More options').click()
    await page.getByRole('combobox', { name: 'Airlines' }).selectOption('ANA')
    await page.getByLabel('Nonstop only').check()
    await noSidewaysScroll(page)
    const [opened] = await Promise.all([page.waitForEvent('popup'), page.getByRole('link', { name: `Copy and open ${name}` }).click()])
    await opened.waitForURL((to) => to.origin + to.pathname === url)
    const filled = new URL(opened.url()).searchParams.get('prompt')
    await opened.close()
    await page.bringToFront()
    const copied = await page.evaluate(() => navigator.clipboard.readText())
    expect(filled).toBe(name === 'ChatGPT' ? copied : null)
    expect(copied).toContain('operated by: ANA.')
    expect(copied).toContain('Only nonstop flights.')
    await page.screenshot({ path: `test-results/ask-${info.project.name}.png`, fullPage: true })
  })
}

test('adds more results from a follow-up and from a new search', async ({ page }) => {
  await importText(page, file(offer()))
  await page.getByText('Get more results', { exact: true }).click()
  await importText(page, file(offer(), offer({ flightNumber: 'EX2' })))
  await expect(page.locator('#results-title')).toHaveText('2 flights for 1 traveler')
  await page.getByText('Get more results', { exact: true }).click()
  await importText(page, file())
  await expect(page.getByRole('alert')).toContainText('no more flights')
  await expect(page.getByText('Can you use Seats.aero in this chat?')).toHaveCount(0)
  await page.getByRole('link', { name: 'Search', exact: true }).click()
  await page.getByLabel('Add to my current results (2)').check()
  await importText(page, file(offer({ flightNumber: 'EX3' })))
  await expect(page.locator('#results-title')).toHaveText('3 flights for 1 traveler')
  await page.reload()
  await expect(page.locator('#results-title')).toHaveText('3 flights for 1 traveler')
  await page.getByRole('link', { name: 'Search', exact: true }).click()
  await importText(page, file(offer({ flightNumber: 'EX4' })))
  await expect(page.locator('#results-title')).toHaveText('1 flight for 1 traveler')
})

test('opens flight details for the option that was clicked', async ({ page }, info) => {
  await importText(page, file(
    offer({ arrivalAt: `${inDays(21)}T14:20`, durationMinutes: 800, stops: 1, connections: 'YYZ', aircraft: 'Boeing 787-9' }),
    offer({ programName: 'Delta SkyMiles', milesPerPassenger: 85000 })))
  await page.getByRole('button', { name: '1 more way to book, from 85,000' }).click()
  await page.getByRole('button', { name: /Delta SkyMiles/ }).click()
  const dialog = page.getByRole('dialog')
  await expect(dialog).toContainText('10:00 AM')
  await expect(dialog).toContainText('2:20 PM')
  await expect(dialog).toContainText('Connects in YYZ')
  await expect(dialog).toContainText('Boeing 787-9')
  await expect(dialog.getByText('Plus $51.00 Amex transfer fee')).toBeVisible()
  await expect(dialog.locator('details[open]')).toHaveCount(1)
  await expect(dialog.locator('details[open]')).toContainText('Delta')
  await expect(dialog.getByRole('link', { name: /Google Flights/ })).toHaveAttribute('href', /ORD%20to%20HND/)
  expect(await dialog.evaluate((d) => d.scrollWidth - d.clientWidth)).toBeLessThanOrEqual(0)
  await page.screenshot({ path: `test-results/details-${info.project.name}.png` })
  await dialog.locator('details[open]').getByText('Transfer checklist').click()
  await dialog.getByLabel('Transfer 85,000 points to Delta SkyMiles. This cannot be undone.').check()
  await page.reload()
  await page.getByRole('button', { name: '1 more way to book, from 85,000' }).click()
  await page.getByRole('button', { name: /Delta SkyMiles/ }).click()
  await dialog.locator('details[open]').getByText('Transfer checklist').click()
  await expect(dialog.getByLabel('Transfer 85,000 points to Delta SkyMiles. This cannot be undone.')).toBeChecked()
  await expect(dialog.getByLabel(/^Check that the name on your Delta/)).not.toBeChecked()
  await page.keyboard.press('Escape')
  await expect(dialog).toHaveCount(0)
})

test('saves flights to a trip, compares them, and updates them from a new import', async ({ page }, info) => {
  const old = new Date(Date.now() - 3 * 86_400_000).toISOString()
  await importText(page, file(offer({ stops: 0, durationMinutes: 800 }), offer({ flightNumber: 'EX2', milesPerPassenger: 50000, stops: 1, observedAt: old })))
  await expect(page.getByText('Last seen 3 days ago')).toBeVisible()
  for (const [flight, cash] of [['EX1', '1500'], ['EX2', '700']] as const) {
    await page.locator('main section > ol > li').filter({ hasText: flight }).getByRole('button').click()
    await page.getByLabel(/Cash price/).fill(cash)
    await page.getByLabel('Save to trip').fill('Japan in spring')
    await page.getByRole('button', { name: 'Save', exact: true }).click()
    await expect(page.getByText('Saved in Japan in spring.')).toBeVisible()
    await page.getByRole('button', { name: 'Close' }).click()
  }
  await page.getByRole('link', { name: 'Trips (2)' }).click()
  await page.reload()
  const table = page.getByRole('region', { name: 'Compare flights for Japan in spring' })
  await expect(table.getByRole('row', { name: /Verdict/ })).toContainText('Good deal (2.3¢)')
  await expect(table.getByRole('row', { name: /Verdict/ })).toContainText('Pay cash (1.2¢)')
  await expect(table.getByRole('row', { name: /Amex points/ })).toContainText('50,000 ✓')
  await page.getByLabel('Note').first().fill('Window seats')
  await page.locator('main section > ul > li').filter({ hasText: 'EX2' }).getByRole('button', { name: /Flight details/ }).click()
  await expect(page.getByRole('dialog')).toContainText('EX2')
  await page.getByRole('button', { name: 'Close' }).click()
  await noSidewaysScroll(page)
  await page.screenshot({ path: `test-results/trips-${info.project.name}.png`, fullPage: true })
  await page.goBack()
  await page.getByRole('link', { name: 'Search', exact: true }).click()
  await importText(page, file(offer({ milesPerPassenger: 45000 })))
  await page.getByRole('link', { name: 'Trips (2)' }).click()
  await expect(table.getByRole('row', { name: /Amex points/ })).toContainText('45,000 ✓')
  await expect(page.getByLabel('Note').first()).toHaveValue('Window seats')
  page.once('dialog', (d) => d.accept())
  await page.getByRole('button', { name: 'Remove from trip' }).first().click()
  await expect(page.getByRole('link', { name: 'Trips (1)' })).toBeVisible()
})

test('compares the cheapest way to book overall, including ways hidden by filters', async ({ page }) => {
  await importText(page, file(
    offer({ milesPerPassenger: 50000, taxes: { amount: 900, currency: 'USD', scope: 'per_person' } }),
    offer({ programName: 'Air Canada Aeroplan', milesPerPassenger: 55000, taxes: { amount: 10, currency: 'USD', scope: 'per_person' } }),
    offer({ flightNumber: 'EX2', milesPerPassenger: 60000 })))
  await page.getByText('Filters', { exact: true }).click()
  await page.getByRole('combobox', { name: 'Book with' }).selectOption('ANA Mileage Club')
  for (const flight of ['EX1', 'EX2']) {
    await page.locator('main section > ol > li').filter({ hasText: flight }).getByRole('button').click()
    await page.getByRole('button', { name: 'Save', exact: true }).click()
    await page.getByRole('button', { name: 'Close' }).click()
  }
  await page.getByRole('link', { name: 'Trips (2)' }).click()
  await expect(page.getByRole('row', { name: /Book with/ })).toContainText('Air Canada Aeroplan')
  await expect(page.getByRole('row', { name: /Overall cost/ })).toContainText('$835.00 ✓')
})

test('keeps changes made in two tabs', async ({ page, context }) => {
  await importText(page, file(offer(), offer({ flightNumber: 'EX2' })))
  const other = await context.newPage()
  await other.goto(page.url())
  await ways(page).first().click()
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  await expect(other.getByRole('link', { name: 'Trips (1)' })).toBeVisible()
  await ways(other).nth(1).click()
  await other.getByLabel(/Cash price/).fill('900')
  await other.reload()
  await expect(other.getByRole('link', { name: 'Trips (1)' })).toBeVisible()
  await expect(other.getByText(/¢ per point/)).toHaveCount(1)
})

test('goes back to the first screen after a fresh start', async ({ page, baseURL }) => {
  await importText(page, file(offer()))
  await page.goto('about:blank')
  await page.goto(baseURL!)
  await expect(page.locator('#results-title')).toBeVisible()
  await page.getByRole('link', { name: 'Search', exact: true }).click()
  await expect(page.locator('#results-title')).toHaveCount(0)
  await page.goBack()
  await expect(page.locator('#results-title')).toBeVisible()
})

test('says so in the flight details when saving fails', async ({ page }) => {
  await importText(page, file(offer()))
  await page.evaluate(() => { Storage.prototype.setItem = () => { throw new Error('full') } })
  await ways(page).first().click()
  await page.getByLabel(/Cash price/).fill('900')
  await expect(page.getByRole('dialog').getByRole('alert')).toContainText('could not save')
  await expect(page.getByRole('dialog').getByText(/¢ per point/)).toBeVisible()
})

test('prices Alaska through Marriott and explains both steps', async ({ page }, info) => {
  await importText(page, file(offer({ programName: 'Alaska Atmos Rewards', milesPerPassenger: 7500, taxes: { amount: 25.6, currency: 'USD', scope: 'per_person' } })))
  await expect(ways(page)).toContainText('23,000')
  await expect(ways(page)).toContainText('Transfer through Marriott Bonvoy, which can take days')
  await ways(page).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByText('Transfer checklist').click()
  await expect(dialog.getByLabel(/move 22,500 points to Alaska Atmos Rewards. Check that you will get 7,500 miles/)).toBeVisible()
  expect(await dialog.evaluate((d) => d.scrollWidth - d.clientWidth)).toBeLessThanOrEqual(0)
  await dialog.getByText('Transfer checklist').scrollIntoViewIfNeeded()
  await page.screenshot({ path: `test-results/alaska-${info.project.name}.png` })
})

test('offers a new version only when there is one', async ({ page }, info) => {
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => true))
  await expect.poll(() => page.evaluate(() => navigator.serviceWorker.controller !== null)).toBe(true)
  await expect(page.getByText('A new version is ready.')).toHaveCount(0)
  await page.reload()
  await expect(page.getByText('A new version is ready.')).toHaveCount(0)
  await page.evaluate(() => navigator.serviceWorker.dispatchEvent(new Event('controllerchange')))
  await expect(page.getByText('A new version is ready.')).toBeVisible()
  await noSidewaysScroll(page)
  await page.screenshot({ path: `test-results/update-${info.project.name}.png` })
  await page.getByRole('button', { name: 'Update now' }).click()
  await expect(page.getByText('A new version is ready.')).toHaveCount(0)
})

test('finds airports by city', async ({ page }, info) => {
  const to = page.getByLabel('To', { exact: true })
  const from = page.getByLabel('From', { exact: true })
  const list = page.getByRole('listbox', { name: 'Airports for To' })
  await to.pressSequentially('tokyo')
  await expect(list.getByRole('option')).toHaveText(['Tokyo HanedaHND', 'Tokyo NaritaNRT'])
  const box = (await list.boundingBox())!
  expect(box.x).toBeGreaterThanOrEqual(0)
  expect(box.x + box.width).toBeLessThanOrEqual(page.viewportSize()!.width)
  await page.screenshot({ path: `test-results/airports-${info.project.name}.png` })
  await list.getByRole('option', { name: /Narita/ }).click()
  await expect(to).toHaveValue('NRT')
  await expect(list).toBeHidden()

  await to.fill('new york')
  await to.press('ArrowDown')
  await to.press('Enter')
  await expect(to).toHaveValue('LGA')

  // Three letters are a code, but typing on still searches.
  await from.click()
  await page.keyboard.type('san francisco')
  await from.press('Tab')
  await expect(from).toHaveValue('SFO')
  await expect(page.locator('form p', { hasText: 'San Francisco' })).toBeVisible()

  await to.fill('nowhere')
  await page.getByRole('button', { name: 'Just copy' }).click()
  await expect(page.getByText('Enter a city or airport code')).toBeVisible()
  await expect(to).toHaveValue('nowhere')
  await noSidewaysScroll(page)
})

test('shows the lowest price for each day and narrows to one', async ({ page }, info) => {
  const on = (days: number, flightNumber: string, milesPerPassenger: number, change = {}) =>
    offer({ departureDate: inDays(days), departureAt: `${inDays(days)}T10:00`, flightNumber, milesPerPassenger, ...change })
  await importText(page, file(on(20, 'EX1', 60000), on(20, 'EX2', 52000), on(21, 'EX3', 45000), on(21, 'EX4', 30000, { seats: 0 }), on(23, 'EX5', 70000)))
  const days = page.getByRole('group', { name: 'Lowest Amex points by day' }).getByRole('button')
  await expect(days).toHaveText([/52,000$/, /45,000Lowest$/, /None$/, /70,000$/])
  await expect(days.nth(2)).toBeDisabled()
  await noSidewaysScroll(page)
  await page.screenshot({ path: `test-results/days-${info.project.name}.png`, fullPage: true })
  await days.nth(0).click()
  await expect(ways(page)).toHaveCount(2)
  await expect(ways(page).first()).toContainText('EX2')
  await page.getByRole('button', { name: 'Show all days' }).click()
  await expect(ways(page)).toHaveCount(5)
})
