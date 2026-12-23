import test from 'node:test'
import assert from 'node:assert/strict'
import {
  decode,
  initial,
  money,
  participates,
  paymentFor,
  payments,
  readBook,
  removePerson,
  removeRole,
  sum,
  toCents,
  transfer,
} from '../src/model.ts'

const row = (person, cents) => ({ person, cents })
const ride = { person: 'p1', from: 'a', role: 'ride' }
const pay = { person: 'p2', from: 'a', role: 'pay' }

function fixture() {
  return {
    people: ['Amy', '小林', '小王'].map((name, i) => ({ id: 'p' + (i + 1), name, avatar: i })),
    accounts: [
      {
        id: 'a',
        provider: 'ChatGPT',
        title: 'Plus',
        login: 'a@example.test',
        riders: ['p1'],
        payments: [row('p1', 2310), row('p2', 4500)],
      },
      {
        id: 'b',
        provider: 'Gemini',
        title: 'Pro',
        login: 'b@example.test',
        riders: [],
        payments: [row('p1', 8100)],
      },
    ],
  }
}

test('金额按分计算、按元展示，拒绝负数、零、超限和多余小数', () => {
  assert.equal(toCents(' 0.01 '), 1)
  assert.equal(toCents('9999999.99'), 999999999)
  assert.equal(toCents('0.1') + toCents('0.20'), 30)
  assert.equal(money(123450), '¥1,234.50')
  assert.equal(money(123400), '¥1,234')
  assert.equal(money(0, true), '¥0.00')
  for (const value of ['', '0', '0.00', '-2', '12.345', '10000000', '1e2', 'NaN']) {
    assert.throws(() => toCents(value), /金额/)
  }
})

test('拼车与报销独立，按账号合计每人的一笔报销', () => {
  const [a] = fixture().accounts
  assert.ok(participates(a, 'p2'))
  assert.ok(!participates(a, 'p3'))
  assert.equal(sum(payments(a)), 6810)
  assert.deepEqual(removeRole(a, 'ride', 'p1'), { ...a, riders: [] })
  assert.deepEqual(removeRole(a, 'pay', 'p1'), { ...a, payments: [row('p2', 4500)] })
})

test('从人员列表添加，跨角色拖动保留原角色，未设费用须输入有效报销金额', () => {
  const added = transfer(fixture(), { person: 'p3' }, 'a', 'ride', false)
  const source = { ...ride, person: 'p3' }
  for (const invalid of [undefined, 0, -1, 0.1, 1e9, NaN]) {
    assert.throws(() => transfer(added, source, 'a', 'pay', false, invalid))
  }
  const book = transfer(added, source, 'a', 'pay', false, 99)
  const [a, b] = transfer(book, pay, 'b', 'ride', false).accounts
  assert.deepEqual(a.riders, ['p1', 'p3'])
  assert.equal(paymentFor(a, 'p3').cents, 99)
  assert.equal(paymentFor(a, 'p2').cents, 4500)
  assert.deepEqual(b.riders, ['p2'])
})

for (const copy of [false, true]) {
  test((copy ? '复制' : '移动') + '仅处理指定角色，保留原始账本供撤销', () => {
    const book = fixture()
    const [a, b] = book.accounts
    assert.deepEqual(transfer(book, ride, 'b', 'ride', copy).accounts, [
      { ...a, riders: copy ? ['p1'] : [] },
      { ...b, riders: ['p1'] },
    ])
    assert.deepEqual(transfer(book, pay, 'b', 'pay', copy).accounts, [
      { ...a, payments: copy ? a.payments : [row('p1', 2310)] },
      { ...b, payments: [...b.payments, row('p2', 4500)] },
    ])
    assert.deepEqual(book, fixture())
  })
}

test('目标已存在、同区原地放下或目标不存在均不得误删来源', () => {
  const book = fixture()
  assert.throws(() => transfer(book, { ...pay, person: 'p1' }, 'b', 'pay', false))
  assert.throws(() => transfer(book, ride, 'a', 'ride', false))
  assert.throws(() => transfer(book, ride, 'missing', 'ride', true))
  assert.throws(() => transfer(book, { person: 'missing' }, 'b', 'ride', true))
  assert.deepEqual(book, fixture())
})

test('删除人员清除各账号关联，同时保留他人的记录与金额', () => {
  const original = fixture()
  const [a, b] = original.accounts
  assert.deepEqual(removePerson(original, 'p1'), {
    people: original.people.slice(1),
    accounts: [
      { ...a, riders: [], payments: [row('p2', 4500)] },
      { ...b, payments: [] },
    ],
  })
  assert.deepEqual(original, fixture())
})

test('首次使用只有一个空账本，第三版导入还原同一人多账号记录', () => {
  assert.deepEqual(initial(), { version: 3, book: { people: [], accounts: [] } })
  const db = { version: 3, book: fixture() }
  assert.deepEqual(decode(JSON.stringify(db)), db)
  assert.throws(() => decode(JSON.stringify({ ...db, version: 99 })))
  assert.throws(() => decode('{'))
})

test('第三版导入拒绝重复人员、同平台重复账号、重复报销、失效引用和越界字段', () => {
  for (const mutate of [
    (a, b, p) => {
      p[1].name = ' AMY '
    },
    (a, b, p) => {
      p[1].id = p[0].id
    },
    (a, b, p) => {
      p[0].avatar = 12
    },
    (a, b) => {
      b.id = a.id
    },
    (a, b) => {
      b.provider = a.provider
      b.login = ' A@example.test '
    },
    (a) => a.riders.push('p1'),
    (a) => a.riders.push('unknown'),
    (a) => a.payments.push(row('p1', 9)),
    (a) => a.payments.push(row('unknown', 9)),
    (a) => a.payments.push(row('p3', 0.5)),
    (a) => {
      a.feeCents = -1
    },
  ]) {
    const book = fixture()
    mutate(...book.accounts, book.people)
    assert.throws(() => readBook(book))
  }
})

// 只有旧格式迁移场景包含月份。刻意让旧记录排在末尾，验证按日期而非按数组顺序选取。
const dec = '2026-12',
  jan = '2027-01'
const oldRow = (person, month, cents) => ({ person, month, cents })
function oldBook() {
  const book = fixture()
  book.accounts[0].payments = [oldRow('p1', jan, 2310), oldRow('p2', dec, 4500), oldRow('p1', dec, 1234)]
  book.accounts[1].payments = [oldRow('p1', dec, 8100)]
  return book
}
function legacy(book) {
  book.accounts.forEach((a) => {
    a.owner = 'p3'
  })
  return book
}
function migrate(demo, personal, current = 'demo') {
  return decode(JSON.stringify({ version: 1, current, demo, personal }))
}

test('旧单本按账号和人分别取最新金额，保留仅有较早记录的人，去掉旧归属关系与月份', () => {
  for (const version of [1, 2]) {
    const book = version === 1 ? legacy(oldBook()) : oldBook()
    const result = decode(JSON.stringify({ version, book }))
    assert.equal(result.version, 3)
    assert.deepEqual(result.book.people, fixture().people)
    const [a, b] = result.book.accounts
    assert.ok(!('owner' in a))
    assert.ok(!participates(a, 'p3'))
    assert.equal(payments(a).length, 2)
    assert.deepEqual(paymentFor(a, 'p1'), row('p1', 2310))
    assert.deepEqual(paymentFor(a, 'p2'), row('p2', 4500))
    assert.deepEqual(paymentFor(b, 'p1'), row('p1', 8100))
    assert.deepEqual(decode(JSON.stringify(result)), result)
  }
})

test('旧双本即使当前选中空账本，也保留另一侧已编辑的内容', () => {
  const expected = decode(JSON.stringify({ version: 2, book: oldBook() }))
  for (const current of ['personal', 'demo']) {
    assert.deepEqual(migrate(legacy(oldBook()), initial().book, current), expected)
    assert.deepEqual(migrate(initial().book, legacy(oldBook()), current), expected)
  }
})

test('旧双本跨 ID 按姓名与平台账号合并，相同金额不叠加，以最新记录为准', () => {
  const other = legacy(oldBook())
  other.people[0].id = 'newId'
  other.people[0].name = 'amy'
  const account = other.accounts[0]
  account.id = 'newAccount'
  account.login = 'A@example.test'
  account.riders = ['newId', 'p2']
  account.payments = [oldRow('newId', dec, 1234), oldRow('newId', '2027-02', 800)]
  other.accounts = [account]
  for (const current of ['personal', 'demo']) {
    const result = migrate(legacy(oldBook()), other, current)
    assert.equal(result.version, 3)
    assert.equal(result.book.people.length, 3)
    assert.equal(result.book.accounts.length, 2)
    const a = result.book.accounts.find((a) => a.login.toLowerCase() === 'a@example.test')
    const id = result.book.people.find((p) => p.name.toLowerCase() === 'amy').id
    const lin = result.book.people.find((p) => p.name === '小林').id
    assert.deepEqual(new Set(a.riders), new Set([id, lin]))
    assert.equal(a.payments.length, 2)
    assert.equal(sum(a.payments), 4500 + 800)
    assert.deepEqual(paymentFor(a, id), row(id, 800))
    assert.deepEqual(paymentFor(a, lin), row(lin, 4500))
    assert.deepEqual(decode(JSON.stringify(result)), result)
  }
})

test('旧双本相同 ID 的不同人员或账号重新关联，同邮箱不同平台各自保留', () => {
  const other = {
    people: [{ id: 'p1', name: '新成员', avatar: 1 }],
    accounts: [
      { ...oldBook().accounts[0], provider: 'Gemini', owner: '', payments: [oldRow('p1', dec, 888)] },
    ],
  }
  const { book } = migrate(legacy(oldBook()), other)
  assert.equal(book.people.length, 4)
  assert.equal(book.accounts.length, 3)
  const id = book.people.find((p) => p.name === '新成员').id
  const extra = book.accounts.find((a) => a.login === 'a@example.test' && a.provider === 'Gemini')
  assert.deepEqual(extra.riders, [id])
  assert.deepEqual(extra.payments, [row(id, 888)])
  assert.deepEqual(readBook(book), book)
})

test('旧双本同月金额冲突要阻断，不能被更新月份遮盖', () => {
  for (const index of [0, 2]) {
    const other = legacy(oldBook())
    other.accounts[0].payments[index].cents++
    assert.throws(() => migrate(legacy(oldBook()), other))
  }
})

test('旧备份必须包含有效月份，防止缺失月份时误判最新记录', () => {
  for (const version of [1, 2]) {
    for (const month of [undefined, '2026-13']) {
      const book = oldBook()
      book.accounts[0].payments[0].month = month
      assert.throws(() => decode(JSON.stringify({ version, book })))
    }
  }
})
