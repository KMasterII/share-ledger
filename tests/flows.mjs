import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { launch, url } from './headless.mjs'
import { legacySampleBook, assertCurrentLedger } from './fixtures.mjs'
await mkdir('build', { recursive: true })
const browser = await launch()
const page = await browser.newPage({ viewport: { width: 1320, height: 824 }, reducedMotion: 'reduce' })
page.setDefaultTimeout(2800)
const errors = []
page.on('pageerror', (e) => errors.push(e.message))
page.on('console', (m) => {
  if (m.type() === 'error') errors.push(m.text())
})
page.on('request', (r) => {
  if (/^https?:/i.test(r.url())) errors.push('outbound ' + r.url())
})
// Mac 消息接口模拟，测试只读写页面临时存储。
await page.addInitScript(() => {
  window.webkit = {
    messageHandlers: {
      ledger: {
        postMessage: async ({ action, text }) => {
          if (action === 'load') return sessionStorage.ledger || ''
          if (action === 'save') {
            if (window.failSave) throw new Error('模拟保存失败')
            sessionStorage.ledger = text
          }
          if (action === 'export') sessionStorage.bak = text
          if (action === 'import') return sessionStorage.bak || ''
          if (action === 'copy') sessionStorage.copy = text
          return 'ok'
        },
      },
    },
  }
})
const $ = (s) => page.locator(s)
const btn = (name, el = page) => el.getByRole('button', { name, exact: true })
const tap = async (name, el = page) => btn(name, el).first().click()
const modal = $('dialog')
const enter = (name) => tap(name, modal)
const card = (id) => $('[data-account="' + id + '"]')
const chip = (id, role, name) =>
  card(id)
    .locator('[data-drop="' + role + '"] .chip')
    .filter({ hasText: name })
const screenshot = (name) => page.screenshot({ path: 'build/' + name + '.png' })
async function drag(el, id, role, alt = false) {
  const target = card(id).locator('[data-drop="' + role + '"]')
  await target.scrollIntoViewIfNeeded()
  const a = await el.boundingBox(),
    b = await target.boundingBox()
  const mouse = page.mouse
  if (alt) await page.keyboard.down('Alt')
  await mouse.move(a.x + a.width / 2, a.y + a.height / 2)
  await mouse.down()
  await mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 12 })
  assert.ok(await target.evaluate((n) => n.classList.contains('landing')))
  await mouse.up()
  if (alt) await page.keyboard.up('Alt')
}
const saved = () =>
  page.evaluate(async () => {
    await window.ledgerFlush()
    return JSON.parse(sessionStorage.ledger)
  })
try {
  await page.goto(url)
  await $('.appbar').waitFor()
  assert.equal(await $('.side-person').count(), 0)
  assert.equal(await btn('切换账本').count(), 0)
  assert.equal(await $('.account').count(), 0)
  await tap('添加人员')
  await $('dialog input').fill('袁小明')
  await tap('头像 8')
  await enter('添加')
  await tap('添加账号')
  await screenshot('account')
  await enter('Gemini')
  await $('dialog input').nth(0).fill('example@my-company.test')
  await $('dialog input').nth(1).fill('Gemini 项目组')
  assert.equal(await $('dialog select').count(), 0)
  assert.doesNotMatch(await modal.innerText(), /归属人|示例账本/)
  await enter('添加账号')
  const account = (await saved()).book.accounts[0]
  assert.ok(!('owner' in account))
  assert.equal(account.provider, 'Gemini')
  await tap('添加拼车成员')
  await $('dialog .roster-row button').click()
  await enter('保存')
  await tap('添加报销人员')
  await page.getByLabel('查找或新建人员').fill('付欣')
  await tap('新建')
  await page.getByLabel('付欣报销金额').fill('99.09')
  await enter('保存')
  await saved()
  await page.reload()
  await card(account.id).waitFor()
  assert.equal(await chip(account.id, 'ride', '付欣').count(), 0)
  assert.equal(await chip(account.id, 'pay', '付欣').count(), 1)
  assert.equal(await chip(account.id, 'pay', '袁小明').count(), 0)
  assert.equal(await chip(account.id, 'ride', '袁小明').count(), 1)
  await $('.login').click()
  assert.equal(await page.evaluate(() => sessionStorage.copy), 'example@my-company.test')
  console.log('通过 · 空账本、新增账号与人员、保存后重开')
  await tap('数据与备份')
  await enter('导出当前账本')
  const exported = await page.evaluate(() => JSON.parse(sessionStorage.bak))
  assert.deepEqual(exported, await saved())
  assertCurrentLedger(exported)
  assert.ok(!('owner' in exported.book.accounts[0]))
  await tap('人员管理')
  await tap('付欣 更多操作')
  await tap('删除人员')
  await enter('删除人员')
  assert.equal((await saved()).book.people.length, 1)
  await tap('数据与备份')
  await enter('从备份导入')
  await enter('确认导入')
  assert.equal((await saved()).book.people.length, 2)
  assert.equal(await chip(account.id, 'pay', '付欣').count(), 1)
  await page.evaluate(() => (window.failSave = true))
  await tap('example@my-company.test 更多操作')
  await tap('删除账号')
  await enter('删除账号')
  await $('.warning').waitFor()
  await page.evaluate(() => (window.failSave = false))
  await tap('重试')
  await $('.warning').waitFor({ state: 'detached' })
  await tap('撤销')
  assert.equal((await saved()).book.accounts[0].payments.length, 1)

  // 旧版的两个账本都被编辑过。保留人员名单，旧归属信息不变成拼车或报销记录。
  const demo = legacySampleBook()
  for (const account of demo.accounts) account.owner = ''
  demo.accounts[0].owner = 'p7'
  const legacy = {
    version: 1,
    current: 'personal',
    demo,
    personal: {
      people: [...demo.people, { id: 'p8', name: '新同事', avatar: 8 }],
      accounts: [{ ...demo.accounts[0], riders: ['p0'], payments: [], owner: 'p8' }],
    },
  }
  await page.evaluate(async (db) => {
    await window.ledgerFlush()
    sessionStorage.ledger = JSON.stringify(db)
  }, legacy)
  await page.reload()
  await card('a1').waitFor()
  assert.equal(await $('.side-person').count(), 9)
  assert.doesNotMatch(await $('body').innerText(), /示例账本|归属人|我的账本/)
  assert.equal(await chip('a1', 'ride', '可可').count(), 0)
  assert.equal(await chip('a1', 'pay', '新同事').count(), 0)
  assert.equal(await chip('a1', 'pay', '陈默').count(), 1)
  assert.equal(await $('.account').count(), 6)
  await tap('列表视图')
  assert.equal(await $('.list .account').count(), 6)
  await tap('卡片视图')
  await $('.filters button').nth(1).click()
  assert.equal(await $('.account').count(), 3)
  await $('.filters button').nth(0).click()
  await $('.side-person').first().click()
  assert.equal(await $('.account').count(), 2)
  await tap('清空搜索')
  await drag($('.side-person').nth(3), 'a1', 'ride')
  assert.equal(await chip('a1', 'ride', '陈默').count(), 1)
  const migrated = await saved()
  assert.deepEqual(Object.keys(migrated).sort(), ['book', 'version'])
  assertCurrentLedger(migrated)
  assert.ok(migrated.book.accounts.every((a) => !('owner' in a)))
  await tap('撤销')
  assert.equal(await chip('a1', 'ride', '陈默').count(), 0)
  await drag(chip('a1', 'ride', '林夏'), 'a2', 'ride')
  assert.equal(await chip('a1', 'ride', '林夏').count(), 0)
  assert.equal(await chip('a2', 'ride', '林夏').count(), 1)
  assert.equal(await chip('a1', 'pay', '林夏').count(), 1)
  await drag(chip('a2', 'ride', '林夏'), 'a1', 'ride', true)
  assert.equal(await chip('a2', 'ride', '林夏').count(), 1)
  assert.equal(await chip('a1', 'ride', '林夏').count(), 1)
  await drag(chip('a1', 'ride', '林夏'), 'a2', 'ride')
  assert.equal(await chip('a1', 'ride', '林夏').count(), 1)
  assert.match(await $('.toast').innerText(), /已经/)
  await drag(chip('a1', 'ride', '小满'), 'a2', 'pay')
  const amount = page.getByLabel('小满报销金额')
  await amount.fill('28.888')
  await enter('保存')
  assert.match(await $('.error').innerText(), /两位小数/)
  await amount.fill('28.88')
  await screenshot('roster')
  await enter('保存')
  assert.match(await card('a2').innerText(), /178.88/)
  assert.equal(await chip('a1', 'ride', '小满').count(), 1)
  await drag(chip('a2', 'pay', '小满'), 'a3', 'pay')
  assert.equal(await chip('a2', 'pay', '小满').count(), 0)
  assert.equal(await chip('a3', 'pay', '小满').count(), 1)
  await chip('a3', 'pay', '小满').click()
  await enter('复制到其他账号')
  await $('dialog select').selectOption('a1')
  await enter('复制')
  assert.equal(await chip('a3', 'pay', '小满').count(), 1)
  assert.equal(await chip('a1', 'pay', '小满').count(), 1)
  await chip('a1', 'pay', '小满').click()
  await enter('修改报销金额')
  await amount.fill('42')
  await enter('保存')
  assert.match(await card('a1').innerText(), /182.00/)
  console.log('通过 · 筛选、拖动、重复拦截、按住 Option 复制、修改金额、撤销')
  await tap('报销明细')
  await screenshot('report')
  await tap('复制明细')
  const report = await page.evaluate(() => sessionStorage.copy)
  assert.match(report, /小满.*42\.00/)
  assert.doesNotMatch(report, /2026年12月|2026-12|当月报销/)
  const savedBook = await saved()
  assertCurrentLedger(savedBook)
  const expectedCount = savedBook.book.accounts.flatMap((a) => a.payments).length
  assert.equal(await $('.detail:not(.headings)').count(), expectedCount)
  await tap('人员管理')
  await screenshot('people')
  assert.doesNotMatch(await $('body').innerText(), /名下账号|归属人/)
  await page.reload()
  await card('a1').waitFor()
  assert.deepEqual(await saved(), savedBook)
  assert.match(await card('a1').innerText(), /182\.00/)
  await chip('a1', 'pay', '小满').click()
  await enter('移除报销')
  assert.equal(await chip('a1', 'pay', '小满').count(), 0)
  assert.equal(await chip('a1', 'ride', '小满').count(), 1)
  assert.equal(await chip('a3', 'pay', '小满').count(), 1)
  await tap('撤销')
  assert.deepEqual(await saved(), savedBook)
  console.log('通过 · 旧双账本合并、复制表格、单份报销回读、移除与撤销')
  assert.deepEqual(errors, [])
  console.log('通过 · 备份导入、删除保护、保存失败恢复、撤销、无外网请求')
} catch (e) {
  console.log((await $('body').innerText()).slice(-1100), errors)
  await screenshot('failure')
  throw e
} finally {
  await browser.close()
}
