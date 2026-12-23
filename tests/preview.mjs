import { launch, distUrl } from './headless.mjs'
import { sampleBook, seedPreview } from './fixtures.mjs'
const browser = await launch()
try {
  const page = await browser.newPage({ viewport: { width: 1320, height: 824 }, reducedMotion: 'reduce' })
  page.on('pageerror', (e) => console.log('page error', e.message))
  page.on('console', (m) => {
    if (m.type() === 'error' || m.type() === 'warning') console.log(m.text())
  })
  await seedPreview(page, sampleBook())
  await page.goto(distUrl)
  await page.waitForSelector('.account', { timeout: 5000 })
  for (const [width, height] of [
    [1320, 844],
    [1320, 824],
    [860, 620],
    [1180, 790],
    [1520, 980],
    [550, 800],
  ]) {
    await page.setViewportSize({ width, height })
    const stats = await page.evaluate(() => ({
      rows: Array.from(document.querySelectorAll('.account')).map((a) => a.clientHeight),
      over: [...document.querySelectorAll('body *')]
        .filter(
          (n) =>
            n instanceof HTMLElement &&
            n.clientWidth > 0 &&
            n.scrollWidth > n.clientWidth + 1 &&
            !n.matches('.truncate,input,svg,button.title'),
        )
        .map((n) => n.className),
    }))
    console.log(width, stats)
    await page.screenshot({
      path: height === 844 ? 'build/overview.png' : 'build/overview-' + width + '.png',
    })
  }
} finally {
  await browser.close()
}
