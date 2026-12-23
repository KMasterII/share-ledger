// 仅供离线测试。正式应用从空账本开始。
import assert from 'node:assert/strict'

export function sampleBook() {
  const people = ['林夏', '阿杰', '小满', '陈默', '小宇', '安然', '大白', '可可'].map((name, i) => ({
    id: 'p' + i,
    name,
    avatar: i,
  }))
  function account(i, title, login, rides, rows) {
    return {
      id: 'a' + i,
      title,
      login: login + '@example.com',
      provider: title.startsWith('ChatGPT') ? 'ChatGPT' : 'Gemini',
      riders: rides.map((r) => 'p' + r),
      payments: rows.map(([who, yuan]) => ({ person: 'p' + who, cents: yuan * 100 })),
    }
  }
  const accounts = [
    account(
      1,
      'ChatGPT Plus',
      'studio.alpha',
      [0, 1, 2],
      [
        [0, 80],
        [3, 60],
      ],
    ),
    account(2, 'Gemini Pro', 'orbit.team', [3, 4], [[4, 150]]),
    account(
      3,
      'ChatGPT Pro',
      'nova.design',
      [5, 6, 7],
      [
        [5, 600],
        [1, 600],
      ],
    ),
    account(
      4,
      'Gemini Ultra',
      'atlas.lab',
      [1, 4, 6],
      [
        [1, 650],
        [6, 650],
      ],
    ),
    account(5, 'ChatGPT Plus', 'mint.work', [0, 7], []),
    account(
      6,
      'Gemini Pro',
      'sunny.cloud',
      [2, 5, 3],
      [
        [2, 70],
        [7, 80],
      ],
    ),
  ]
  return { people, accounts }
}

// 仅用于验证 v1/v2 的迁移。固定历史日期，不受运行机器当前时间影响。
export function legacySampleBook() {
  const book = sampleBook()
  for (const account of book.accounts) {
    for (const row of account.payments) row.month = '2026-12'
  }
  return book
}

// 在 decode 之前检查磁盘和导出内容，避免读取时的迁移掩盖旧格式写入。
export function assertCurrentLedger(db) {
  assert.equal(db.version, 3)
  for (const account of db.book.accounts) {
    assert.ok(!('rates' in account) && !('feeSnapshots' in account))
    assert.ok(account.payments.every((row) => !('month' in row)))
    assert.equal(new Set(account.payments.map((row) => row.person)).size, account.payments.length)
  }
}

// 预览和布局使用临时浏览器配置，不经过桌面应用。
export async function seedPreview(page, book) {
  await page.addInitScript(
    (db) => {
      localStorage.setItem('shareledger.db.v1', JSON.stringify(db))
    },
    { version: 3, book },
  )
}
