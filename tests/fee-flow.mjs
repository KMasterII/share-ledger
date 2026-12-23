import { launch, url } from './headless.mjs'
import { legacySampleBook, assertCurrentLedger } from './fixtures.mjs'
import { feeFor, decode } from '../src/model.ts'
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
await mkdir('build', { recursive: true })
const browser = await launch()
const page = await browser.newPage({
  viewport: { width: 1320, height: 824 },
  reducedMotion: 'reduce',
  offline: true,
})
page.setDefaultTimeout(3400)
const errors = []
page.on('pageerror', (e) => errors.push(e.message))
page.on('console', (entry) => {
  if (entry.type() === 'error') errors.push(entry.text())
})
await page.addInitScript((book) => {
  window.webkit = {
    messageHandlers: {
      ledger: {
        postMessage: async ({ action, text }) => {
          if (action === 'load') return sessionStorage.ledger || JSON.stringify({ version: 2, book })
          if (action === 'save') sessionStorage.ledger = text
          if (action === 'export') sessionStorage.backup = text
          return 'ok'
        },
      },
    },
  }
}, legacySampleBook())
const modal = page.locator('dialog')
const button = (label, root = modal) => root.getByRole('button', { name: label, exact: true })
const field = (name) => modal.getByLabel(name, { exact: true })
const choice = (name) => modal.locator('.roster-row > button').filter({ hasText: name })
const fee = field('账号月费')
const account = page.locator('[data-account=a1]')
const openBill = async () => account.locator('.fee-total').click()
const save = () => button('保存').click()
const per = (name) => field(name + '报销金额')
async function verify(expected) {
  const raw = await page.evaluate(async () => {
    await window.ledgerFlush()
    return sessionStorage.ledger
  })
  assertCurrentLedger(JSON.parse(raw))
  const db = decode(raw)
  const a = db.book.accounts.find((a) => a.id === 'a1')
  assert.deepEqual(
    a.payments.map((r) => [r.cents, !!r.auto]),
    expected,
  )
  return a
}
try {
  await page.goto(url)
  await account.waitFor()
  for (const provider of ['gem', 'gpt']) {
    const icon = page.locator('.service.' + provider + ' svg.service-art').first()
    assert.ok(await icon.isVisible())
    assert.ok((await icon.boundingBox()).width > 0)
  }
  await account.locator('.title').click()
  await fee.fill('100')
  await save()
  const initial = await verify([
    [8000, false],
    [6000, false],
  ])
  assert.equal(feeFor(initial), 10000)
  assert.equal(initial.feeCents, 10000)
  await openBill()
  assert.equal(await fee.inputValue(), '100')
  await button('全部均摊').click()
  await choice('小满').click()
  assert.equal(await per('林夏').inputValue(), '33.34')
  assert.equal(await per('小满').inputValue(), '33.33')
  await per('林夏').fill('20')
  assert.equal(await per('小满').inputValue(), '40.00')
  await modal.locator('h2').click()
  await modal.screenshot({ path: 'build/monthly-split.png' })
  await per('林夏').fill('150')
  await save()
  assert.match(await modal.locator('.error').innerText(), /余款/)
  await button('林夏恢复均摊').click()
  assert.equal(await modal.locator('.error').count(), 0)
  assert.equal(await per('小满').inputValue(), '33.33')
  await per('林夏').fill('20')
  await save()
  await verify([
    [2000, false],
    [4000, true],
    [4000, true],
  ])
  await page.reload()
  await account.waitFor()
  assert.match(await account.innerText(), /月费.*100/)
  const box = await account.boundingBox()
  await page.screenshot({
    path: 'build/new-overview.png',
    clip: { x: box.x - 10, y: box.y - 60, width: box.width * 2 + 38, height: box.height + 70 },
  })
  await openBill()
  await fee.fill('150')
  assert.equal(await per('小满').inputValue(), '65.00')
  await save()
  await verify([
    [2000, false],
    [6500, true],
    [6500, true],
  ])
  await openBill()
  await choice('陈默').click()
  await save()
  await verify([
    [2000, false],
    [13000, true],
  ])
  await button('添加账号', page).click()
  await modal.getByPlaceholder('输入账号，不需要密码').fill('new.log@example.com')
  await fee.fill('88.88')
  await button('添加账号').click()
  const first = page.locator('.account').first()
  await first.locator('.fee-total').click()
  await choice('阿杰').click()
  await choice('小满').click()
  assert.equal(await per('小满').inputValue(), '44.44')
  await save()
  await button('数据与备份', page).click()
  await button('导出当前账本').click()
  const raw = await page.evaluate(() => sessionStorage.backup)
  assertCurrentLedger(JSON.parse(raw))
  const saved = decode(raw)
  assert.equal(feeFor(saved.book.accounts[0]), 8888)
  assert.equal(saved.book.accounts[0].feeCents, 8888)
  assert.deepEqual(
    saved.book.accounts[0].payments.map((p) => p.cents),
    [4444, 4444],
  )
  assert.deepEqual(errors, [])
  console.log(
    '通过 · 两款离线图标显示，创建和编辑月费，手填保留，全部均摊，混合分配，超额保护，恢复均摊，重开与导出',
  )
} catch (e) {
  await page.screenshot({ path: 'build/fee-failure.png' })
  console.log(errors)
  throw e
} finally {
  await browser.close()
}
