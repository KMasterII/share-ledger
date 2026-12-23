import assert from 'node:assert/strict'
import test from 'node:test'
import {
  feeFor,
  paymentFor,
  payments,
  readBook,
  removePerson,
  removeRole,
  setPayments,
  sum,
  transfer,
  withFee,
} from '../src/model.ts'

const people = ['a', 'b', 'c', 'd'].map((id, avatar) => ({ id, name: '成员' + id, avatar }))
const book = (...accounts) => ({ people, accounts })
const account = (id = 'from') => ({
  id,
  provider: 'ChatGPT',
  title: id,
  login: id + '@example.com',
  riders: ['a', 'd'],
  payments: [],
})
const auto = (person) => ({ person })
const manual = (person, cents) => ({ person, cents })
const source = (person) => ({ person, from: 'from', role: 'pay' })

// 按人核对金额和模式，避免只核对总额时漏掉尾差分错人的情况。
function verify(a, amounts, automatic) {
  const rows = payments(a)
  assert.equal(rows.length, Object.keys(amounts).length)
  for (const [id, cents] of Object.entries(amounts)) {
    const found = paymentFor(a, id)
    assert.equal(found?.cents, cents, '成员 ' + id + ' 的金额')
    assert.equal(found.auto === true, automatic.includes(id), '成员 ' + id + ' 的均摊模式')
  }
  assert.equal(
    sum(rows),
    Object.values(amounts).reduce((s, n) => s + n, 0),
  )
}

test('100 元按三位报销人的选择顺序均摊，尾差给第一位，拼车成员不影响分配', () => {
  const a = withFee(account(), 10000)
  const split = setPayments(a, [auto('c'), auto('a'), auto('b')])
  verify(split, { a: 3333, b: 3333, c: 3334 }, ['a', 'b', 'c'])
  assert.deepEqual(split.riders, ['a', 'd'])
  assert.deepEqual(a.payments, [])
  verify(withFee(split, 10001), { a: 3334, b: 3333, c: 3334 }, ['a', 'b', 'c'])
})

test('混合模式先扣手动金额，再均摊余款，修改账号费用只改变自动金额', () => {
  const a = withFee(account(), 10000)
  const mixed = setPayments(a, [auto('b'), manual('a', 2301), auto('c')])
  verify(mixed, { a: 2301, b: 3850, c: 3849 }, ['b', 'c'])
  verify(withFee(mixed, 12001), { a: 2301, b: 4850, c: 4850 }, ['b', 'c'])
  assert.throws(() => withFee(mixed, 2000))
  verify(mixed, { a: 2301, b: 3850, c: 3849 }, ['b', 'c'])
})

test('有均摊人员时手动总额超出账号费用会报错，全部手动可高于或低于账号费用', () => {
  const a = withFee(account(), 10000)
  assert.throws(() => setPayments(a, [manual('a', 7000), manual('b', 3001), auto('c')]))
  for (const cents of [100, 10001]) {
    verify(setPayments(a, [manual('a', cents)]), { a: cents }, [])
  }
})

test('未设费用时可手动登记，设置或清除费用均保留自定义金额', () => {
  const old = readBook(book({ ...account(), payments: [manual('a', 5299)] })).accounts[0]
  assert.equal(feeFor(old), 0)
  verify(withFee(old, 10000), { a: 5299 }, [])
  const next = setPayments(old, [manual('a', 5299), manual('b', 8012)])
  const changed = withFee(next, 10000)
  verify(changed, { a: 5299, b: 8012 }, [])
  const cleared = withFee(changed, 0)
  assert.equal(feeFor(cleared), 0)
  verify(cleared, { a: 5299, b: 8012 }, [])
})

test('移除拼车成员不影响均摊，移除报销人或删除人员都重算剩余份额', () => {
  const a = setPayments(withFee(account(), 10000), [manual('a', 2000), auto('b'), auto('c')])
  verify(removeRole(a, 'ride', 'a'), { a: 2000, b: 4000, c: 4000 }, ['b', 'c'])
  verify(removeRole(a, 'pay', 'a'), { b: 5000, c: 5000 }, ['b', 'c'])
  verify(removePerson(book(a), 'b').accounts[0], { a: 2000, c: 8000 }, ['c'])
})

test('自动报销跨账号移动时两端分别按各自账号费用重算，复制时原账号不变', () => {
  const from = setPayments(withFee(account(), 10000), [auto('a'), auto('b')])
  const to = setPayments(withFee(account('to'), 15000), [auto('c')])
  for (const copy of [false, true]) {
    const [left, right] = transfer(book(from, to), source('a'), 'to', 'pay', copy).accounts
    verify(left, copy ? { a: 5000, b: 5000 } : { b: 10000 }, copy ? ['a', 'b'] : ['b'])
    verify(right, { a: 7500, c: 7500 }, ['a', 'c'])
  }
  verify(from, { a: 5000, b: 5000 }, ['a', 'b'])
  verify(to, { c: 15000 }, ['c'])
})

test('移动自定义报销时保留原金额，目标账号剩余费用由自动报销人员均摊', () => {
  const from = account()
  from.payments = [{ person: 'a', cents: 1725 }]
  const to = setPayments(withFee(account('to'), 10000), [auto('c')])
  const [left, right] = transfer(book(from, to), source('a'), 'to', 'pay', false).accounts
  verify(left, {}, [])
  verify(right, { a: 1725, c: 8275 }, ['c'])
})

test('备份回读保留账号费用、尾差及均摊标记，恢复后仍能重算', () => {
  const a = setPayments(withFee(account(), 10000), [manual('a', 3001), auto('b'), auto('c')])
  const [restored] = readBook(JSON.parse(JSON.stringify(book(a)))).accounts
  assert.equal(feeFor(restored), 10000)
  assert.equal(restored.feeCents, 10000)
  verify(restored, { a: 3001, b: 3500, c: 3499 }, ['b', 'c'])
  verify(withFee(restored, 11001), { a: 3001, b: 4000, c: 4000 }, ['b', 'c'])
})

test('重复调整同一人员的报销模式时只保留当前一笔金额', () => {
  const a = setPayments(withFee(account(), 12000), [auto('a'), auto('b')])
  const custom = setPayments(a, [manual('a', 3900), auto('b')])
  verify(custom, { a: 3900, b: 8100 }, ['b'])
  const reset = setPayments(custom, [auto('a'), auto('b')])
  verify(reset, { a: 6000, b: 6000 }, ['a', 'b'])
})
