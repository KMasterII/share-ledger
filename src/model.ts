export type Provider = 'ChatGPT' | 'Gemini' | '其他'
export type Person = { id: string; name: string; avatar: number }
export type Payment = { person: string; cents: number; auto?: true }
export type Account = {
  id: string
  provider: Provider
  title: string
  login: string
  riders: string[]
  payments: Payment[]
  feeCents?: number
}
export type Book = { people: Person[]; accounts: Account[] }
export type DB = { version: 3; book: Book }
export type Role = 'ride' | 'pay'
export type Source = { person: string; from?: string; role?: Role }
export const providers: Provider[] = ['ChatGPT', 'Gemini', '其他']
export const uid = () =>
  crypto.randomUUID?.() ??
  Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join('')
export const norm = (s: string) => s.trim().toLowerCase()
export const matches = (text: string, term: string) => norm(text).includes(norm(term))

export function toCents(value: string): number {
  const m = /^(\d{1,7})(?:\.(\d{1,2}))?$/.exec(value.trim())
  if (!m) throw new Error('金额请填 0.01 到 9,999,999.99 之间的数字，最多两位小数')
  const cents = Number(m[1]) * 100 + Number((m[2] || '').padEnd(2, '0'))
  if (!cents) throw new Error('报销金额须大于 0 元')
  return cents
}
export function money(cents: number, full = false): string {
  const decimals = cents % 100
  return (
    '¥' +
    Math.floor(cents / 100).toLocaleString('en-US') +
    (full || decimals ? '.' + String(decimals).padStart(2, '0') : '')
  )
}
export const sum = (rows: Payment[]) => rows.reduce((v, p) => v + p.cents, 0)
export const payments = (a: Account) => a.payments
export const paymentFor = (a: Account, id: string) => a.payments.find((p) => p.person === id)
export const participates = (a: Account, id: string) => a.riders.includes(id) || !!paymentFor(a, id)
export const replaceAccount = (book: Book, account: Account): Book => ({
  ...book,
  accounts: book.accounts.map((a) => (a.id === account.id ? account : a)),
})

export type Share = { person: string; cents?: number }
const validFee = (n: number) => Number.isSafeInteger(n) && n >= 0 && n <= 999999999
export const feeFor = (a: Account) => a.feeCents ?? 0

// 未指定金额的人员均摊剩余月费。按勾选顺序分掉余下的几分，保证总额精确。
export function allocate(fee: number, shares: Share[]): Payment[] {
  if (!validFee(fee)) throw new Error('月费无效')
  let left = fee,
    count = 0
  const selected = new Set<string>()
  for (const { person, cents } of shares) {
    if (selected.has(person)) throw new Error('同一人不能重复报销')
    selected.add(person)
    if (cents === undefined) count++
    else {
      if (!validFee(cents) || cents === 0) throw new Error('请输入有效报销金额')
      left -= cents
    }
  }
  if (count && !fee) throw new Error('请先设置月费，或填写每个人的报销金额')
  if (count && left < count)
    throw new Error('余款不足，每位均摊人员至少需要 0.01 元。请调整月费或自定义金额。')
  const base = count ? Math.floor(left / count) : 0
  let extras = count ? left % count : 0
  return shares.map(({ person, cents }) =>
    cents === undefined ? { person, cents: base + (extras-- > 0 ? 1 : 0), auto: true } : { person, cents },
  )
}
function shareFor(p: Payment, fee: number): Share {
  return p.auto && fee ? { person: p.person } : { person: p.person, cents: p.cents }
}
export function setPayments(a: Account, shares: Share[]): Account {
  return { ...a, payments: allocate(feeFor(a), shares) }
}
export function withFee(a: Account, fee: number, shares?: Share[]): Account {
  const next: Account = { ...a, feeCents: fee }
  if (fee === 0) delete next.feeCents
  return setPayments(next, shares ?? a.payments.map((p) => shareFor(p, fee)))
}
export function removePerson(book: Book, id: string): Book {
  return {
    people: book.people.filter((p) => p.id !== id),
    accounts: book.accounts.map((a) => removeRole(removeRole(a, 'ride', id), 'pay', id)),
  }
}
export function removeRole(a: Account, role: Role, id: string): Account {
  if (role === 'ride') return { ...a, riders: a.riders.filter((r) => r !== id) }
  const fee = feeFor(a)
  return setPayments(
    a,
    a.payments.filter((p) => p.person !== id).map((p) => shareFor(p, fee)),
  )
}

// 同一身份可以移动。同一人从拼车区拖到报销区，永远保留原来的拼车记录。
export function transfer(
  book: Book,
  source: Source,
  target: string,
  role: Role,
  copy: boolean,
  amount?: number,
): Book {
  const to = book.accounts.find((a) => a.id === target)
  const from = book.accounts.find((a) => a.id === source.from)
  const id = source.person
  if (!to || !book.people.some((p) => p.id === id)) throw new Error('找不到账号或人员')
  if (role === 'ride' ? to.riders.includes(id) : paymentFor(to, id)) {
    throw new Error(role === 'ride' ? '已经在该账号拼车了' : '该账号已登记过，请点击人名修改金额')
  }
  let updated = book
  if (from && source.role === role && !copy) {
    updated = replaceAccount(book, removeRole(from, role, id))
  }
  if (role === 'ride') return replaceAccount(updated, { ...to, riders: [...to.riders, id] })

  const fee = feeFor(to)
  const sourceRow = from && source.role === 'pay' ? paymentFor(from, id) : undefined
  const share = amount === undefined && sourceRow ? shareFor(sourceRow, fee) : { person: id, cents: amount }
  return replaceAccount(updated, setPayments(to, [...to.payments.map((p) => shareFor(p, fee)), share]))
}

export function initial(): DB {
  return { version: 3, book: { people: [], accounts: [] } }
}

function check(value: unknown): asserts value {
  if (!value) throw new Error('账本格式不正确，或存在重复记录、无效金额、找不到的人员')
}
const isId = (v: unknown) => typeof v === 'string' && /^[a-zA-Z0-9_-]{1,64}$/.test(v)
const isText = (v: unknown, len: number) => typeof v === 'string' && v.trim().length && v.length <= len
export function readBook(raw: unknown): Book {
  check(raw && typeof raw === 'object')
  const { people, accounts } = raw as Book
  check(Array.isArray(people) && Array.isArray(accounts))
  const ids = new Set<string>(),
    names = new Set<string>()
  for (const p of people) {
    check(p && isId(p.id) && !ids.has(p.id) && isText(p.name, 30) && !names.has(norm(p.name)))
    check(Number.isInteger(p.avatar) && p.avatar >= 0 && p.avatar < 12)
    ids.add(p.id)
    names.add(norm(p.name))
  }
  const accIds = new Set<string>(),
    logins = new Set<string>()
  for (const a of accounts) {
    check(a && isId(a.id) && !accIds.has(a.id) && providers.includes(a.provider))
    check(isText(a.title, 60) && isText(a.login, 140) && !logins.has(a.provider + norm(a.login)))
    accIds.add(a.id)
    logins.add(a.provider + norm(a.login))
    check(
      Array.isArray(a.riders) &&
        a.riders.every((id) => ids.has(id)) &&
        new Set(a.riders).size === a.riders.length,
    )
    check(a.feeCents === undefined || validFee(a.feeCents))
    check(Array.isArray(a.payments))
    for (const p of a.payments) {
      check(p && ids.has(p.person) && validFee(p.cents) && p.cents > 0 && !('month' in p))
      check(p.auto === undefined || p.auto === true)
      if (p.auto) check(feeFor(a) > 0)
    }
    const expected = allocate(
      feeFor(a),
      a.payments.map((p) => shareFor(p, feeFor(a))),
    )
    check(a.payments.every((p, i) => p.cents === expected[i].cents))
  }
  return {
    people: people.map(({ id, name, avatar }) => ({ id, name, avatar })),
    accounts: accounts.map(({ id, provider, title, login, riders, payments, feeCents }) => ({
      id,
      provider,
      title,
      login,
      riders: [...riders],
      ...(feeCents !== undefined ? { feeCents } : {}),
      payments: payments.map(({ person, cents, auto }) => ({ person, cents, ...(auto ? { auto } : {}) })),
    })),
  }
}

// 仅用于读取 1.0 和 1.1 的旧文件。先校验全部月份，再合并，避免不同月份重复计费。
type OldRow = { month: string; person: string; cents: number }
type OldAccount = Omit<Account, 'payments'> & { payments: OldRow[] }
type OldBook = { people: Person[]; accounts: OldAccount[] }
function readOld(raw: unknown): OldBook {
  check(raw && typeof raw === 'object')
  const { people, accounts } = raw as OldBook
  check(Array.isArray(accounts))
  const base = readBook({ people, accounts: accounts.map((a) => ({ ...a, payments: [] })) })
  const ids = new Set(base.people.map((p) => p.id))
  return {
    people: base.people,
    accounts: base.accounts.map((a, i) => {
      const rows = accounts[i].payments
      check(Array.isArray(rows))
      const seen = new Set<string>()
      for (const p of rows) {
        check(p && ids.has(p.person) && validFee(p.cents) && p.cents > 0)
        check(typeof p.month === 'string' && /^(19|20|21)\d\d-(0[1-9]|1[0-2])$/.test(p.month))
        check(!seen.has(p.month + p.person))
        seen.add(p.month + p.person)
      }
      return { ...a, payments: rows.slice() }
    }),
  }
}

// 旧版的两个名单各自分配 ID，不能只按 ID 识别人或账号。
function mergeBooks(first: OldBook, second: OldBook): OldBook {
  const people = new Map(first.people.map((p) => [norm(p.name), p]))
  const accounts = new Map(first.accounts.map((a) => [a.provider + norm(a.login), a]))
  const personIds = new Set(first.people.map((p) => p.id))
  const accountIds = new Set(first.accounts.map((a) => a.id))
  function freeId(id: string, used: Set<string>) {
    while (used.has(id)) id = uid()
    used.add(id)
    return id
  }
  const mapping = new Map<string, string>()
  for (const p of second.people) {
    const name = norm(p.name)
    if (!people.has(name)) people.set(name, { ...p, id: freeId(p.id, personIds) })
    mapping.set(p.id, people.get(name)!.id)
  }
  for (const source of second.accounts) {
    const key = source.provider + norm(source.login)
    const target = accounts.get(key) ?? {
      ...source,
      id: freeId(source.id, accountIds),
      riders: [],
      payments: [],
    }
    target.riders = [...new Set([...target.riders, ...source.riders.map((id) => mapping.get(id)!)])]
    const seen = new Map(target.payments.map((p) => [p.month + p.person, p.cents]))
    for (const row of source.payments) {
      const person = mapping.get(row.person)!
      const existing = seen.get(row.month + person)
      if (existing === undefined) target.payments.push({ ...row, person })
      else if (existing !== row.cents)
        throw new Error(row.month + ' 同一账号下的同一人有两笔不同金额，已停止合并并保留原文件。')
    }
    accounts.set(key, target)
  }
  return { people: [...people.values()], accounts: [...accounts.values()] }
}

export function decode(text: string): DB {
  const raw = JSON.parse(text)
  check(raw && [1, 2, 3].includes(raw.version))
  if (raw.version === 3) return { version: 3, book: readBook(raw.book) }
  let old: OldBook
  if (raw.version === 1 && ('demo' in raw || 'personal' in raw)) {
    check(raw.current === 'personal' || raw.current === 'demo')
    old = mergeBooks(readOld(raw[raw.current]), readOld(raw[raw.current === 'demo' ? 'personal' : 'demo']))
  } else old = readOld(raw.book)
  const accounts = old.accounts.map((a) => {
    const newest = new Map<string, OldRow>()
    for (const row of a.payments) {
      if ((newest.get(row.person)?.month ?? '') < row.month) newest.set(row.person, row)
    }
    return { ...a, payments: [...newest.values()].map(({ person, cents }) => ({ person, cents })) }
  })
  return { version: 3, book: readBook({ people: old.people, accounts }) }
}
