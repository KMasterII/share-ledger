import assert from 'node:assert/strict'
import { launch, distUrl } from './headless.mjs'
import { sampleBook, seedPreview } from './fixtures.mjs'
const browser = await launch()
const page = await browser.newPage({ reducedMotion: 'reduce' })
const data = sampleBook()
const { accounts, people } = data
people[0].name = '长姓名'.repeat(10)
accounts[0].title = '自定义'.repeat(20)
accounts[0].login = 'long'.repeat(30) + '@example.com'
accounts[0].riders = people.map((p) => p.id)
accounts[0].payments = people.map((p) => ({ person: p.id, cents: 999999999 }))
await seedPreview(page, data)
const issues = new Set()
async function check(section) {
  const problems = await page.evaluate(() =>
    [
      ...document.querySelectorAll(
        'main,.accounts,.metric,.table-line,.account,.zone,.chips,.chip,.sheet,.page-head,.views,.body,.appbar,.content,.list,.toast,.modal-body',
      ),
    ]
      .filter((n) => n.scrollWidth > n.clientWidth + 1)
      .map((n) => n.className + ' ' + n.scrollWidth + '/' + n.clientWidth),
  )
  problems.forEach((p) => issues.add(page.viewportSize().width + ' ' + section + ' ' + p))
}
try {
  await page.goto(distUrl)
  await page.waitForSelector('.account', { timeout: 4000 })
  for (const width of [480, 610, 735, 850, 851, 860, 990, 991, 1150, 1151, 1261, 1320, 1640, 1920]) {
    await page.setViewportSize({ width, height: 730 })
    await page.locator('nav button').nth(0).click()
    await page.getByLabel('卡片视图').click()
    await check('grid')
    if (width === 860) await page.screenshot({ path: 'build/long-grid.png' })
    await page.getByLabel('列表视图').click()
    await check('list')
    await page.locator('nav button').nth(1).click()
    await check('people')
    if (width === 860) await page.screenshot({ path: 'build/long-people.png' })
    await page.locator('nav button').nth(2).click()
    await check('report')
  }
  assert.deepEqual([...issues], [])
  console.log('通过 · 14 种宽度下的长姓名、长邮箱、多人拼车与大额报销')
} finally {
  await browser.close()
}
