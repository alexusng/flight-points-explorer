// Regenerates public/icons from the drawing below, using the Chrome that Playwright drives.
import { chromium } from '@playwright/test'

const plane = 'M44 10c3 0 5 4 5 9v17l30 18v8L49 53v18l9 7v6l-14-4-14 4v-6l9-7V53L9 62v-8l30-18V19c0-5 2-9 5-9z'
const svg = (scale, radius) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 88 88" width="100%" height="100%">
  <rect width="88" height="88" rx="${radius}" fill="#0b5c6b"/>
  <g transform="translate(44 44) rotate(45) scale(${scale}) translate(-44 -47)"><path d="${plane}" fill="#fff"/></g></svg>`

const browser = await chromium.launch({ channel: 'chrome' })
const page = await browser.newPage()
for (const [name, size, scale, radius] of [
  ['icon-192', 192, 0.8, 18], ['icon-512', 512, 0.8, 18], ['maskable-512', 512, 0.6, 0], ['apple-touch-icon', 180, 0.72, 0],
]) {
  await page.setViewportSize({ width: size, height: size })
  await page.setContent(`<style>*{margin:0}svg{display:block}</style>${svg(scale, radius)}`)
  await page.screenshot({ path: `public/icons/${name}.png`, omitBackground: true })
}
await browser.close()
