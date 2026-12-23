import { useState } from 'react'
import {
  ArrowRightLeft,
  Check,
  CheckCircle2,
  Circle,
  Copy,
  PencilLine,
  Plus,
  Trash2,
  UserRoundPlus,
  RotateCcw,
} from 'lucide-react'
import {
  type Book,
  type Person,
  type Account,
  type Role,
  type Provider,
  type Source,
  providers,
  feeFor,
  withFee,
  allocate,
  sum,
  type Share,
  type Payment,
  uid,
  norm,
  matches,
  paymentFor,
  payments,
  replaceAccount,
  removeRole,
  toCents,
  transfer,
  money,
} from './model'
import { Avatar, Service } from './art'
import { Modal } from './ui'

export interface Tools {
  book: Book
  close: () => void
  save: (book: Book, msg: string) => void
}
function validateName(people: Person[], name: string, id?: string) {
  if (!name.trim()) throw new Error('请填写姓名')
  if (people.some((p) => norm(p.name) === norm(name) && p.id !== id))
    throw new Error('已有同名人员，可以加上备注来区分')
}
export function PersonForm({ tools: t, person: p }: { tools: Tools; person?: Person }) {
  const [name, setName] = useState(p?.name || '')
  const [avatar, setAvatar] = useState(p?.avatar ?? t.book.people.length % 12)
  function submit() {
    const { people } = t.book
    validateName(people, name, p?.id)
    const item = { name: name.trim(), avatar, id: p?.id || uid() }
    t.save(
      { ...t.book, people: p ? people.map((q) => (q.id === p.id ? item : q)) : [...people, item] },
      p ? '人员信息已更新' : '已添加 ' + item.name,
    )
  }
  return (
    <Modal title={p ? '编辑人员' : '添加人员'} close={t.close} onSave={submit} submit={p ? '保存' : '添加'}>
      <label>
        姓名或昵称
        <input
          data-first
          maxLength={30}
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="输入姓名或昵称"
        />
      </label>
      <div>
        <div className="field-title">选择头像</div>
        <div className="portraits">
          {Array.from({ length: 12 }, (_, i) => (
            <button
              type="button"
              key={i}
              aria-label={'头像 ' + (i + 1)}
              aria-pressed={i === avatar}
              onClick={() => setAvatar(i)}
            >
              <Avatar person={{ avatar: i }} size={44} />
            </button>
          ))}
        </div>
      </div>
    </Modal>
  )
}

const yuan = (cents: number) => (cents ? String(cents / 100) : '')
function monthlyFee(value: string) {
  if (!value.trim()) return 0
  try {
    return toCents(value)
  } catch {
    throw new Error('月费请填写大于 0 的金额，最多两位小数。不设月费可留空。')
  }
}

export function AccountForm({ tools: t, account: a }: { tools: Tools; account?: Account }) {
  const [provider, setProvider] = useState<Provider>(a?.provider || 'ChatGPT')
  const [title, setTitle] = useState(a?.title || '')
  const [login, setLogin] = useState(a?.login || '')
  const [rate, setRate] = useState(yuan(a ? feeFor(a) : 0))
  function submit() {
    if (!login.trim()) throw new Error('请填写账号或邮箱')
    if (
      t.book.accounts.some((b) => b.id !== a?.id && b.provider === provider && norm(b.login) === norm(login))
    )
      throw new Error('这个平台下已经有相同账号')
    const entry = withFee(
      {
        ...a,
        id: a?.id || uid(),
        provider,
        title: title.trim() || provider,
        login: login.trim(),
        riders: a?.riders || [],
        payments: a?.payments || [],
      },
      monthlyFee(rate),
    )
    t.save(
      a ? replaceAccount(t.book, entry) : { ...t.book, accounts: [entry, ...t.book.accounts] },
      a ? '账号已更新' : '已添加 ' + entry.title,
    )
  }
  return (
    <Modal
      title={a ? '编辑账号' : '添加账号'}
      close={t.close}
      onSave={submit}
      submit={a ? '保存' : '添加账号'}
    >
      <div>
        <div className="field-title">账号平台</div>
        <div className="platforms">
          {providers.map((b) => (
            <button key={b} type="button" aria-pressed={b === provider} onClick={() => setProvider(b)}>
              <Service type={b} small />
              {b}
            </button>
          ))}
        </div>
      </div>
      <label>
        账号或邮箱
        <input
          data-first
          autoCapitalize="off"
          autoComplete="off"
          spellCheck={false}
          placeholder="输入账号，不需要密码"
          maxLength={140}
          value={login}
          onChange={(e) => setLogin(e.target.value)}
        />
      </label>
      <label>
        显示名称（选填）
        <input
          maxLength={60}
          value={title}
          placeholder={
            '如 ' +
            (provider === '其他' ? '工作账号' : provider + (provider === 'ChatGPT' ? ' Plus' : ' Pro'))
          }
          onChange={(e) => setTitle(e.target.value)}
        />
      </label>
      <label>
        账号月费（元，选填）
        <input
          aria-label="账号月费"
          inputMode="decimal"
          value={rate}
          placeholder="不设月费时手动填写报销金额"
          onChange={(e) => setRate(e.target.value)}
        />
      </label>
      <p className="hint">只按报销人数均摊。已有手填金额会保留，可在「登记报销」中点「全部均摊」。</p>
    </Modal>
  )
}

export function Roster({
  tools: t,
  account: a,
  role,
  add,
  edit,
}: {
  tools: Tools
  account: Account
  role: Role
  add?: string
  edit?: string
}) {
  const pay = role === 'pay'
  const current = payments(a)
  const [rate, setRate] = useState(yuan(feeFor(a)))
  const hasRate = !!rate.trim()
  const [people, setPeople] = useState(t.book.people)
  const [entries, setEntries] = useState(() => {
    const m = new Map<string, string>()
    if (pay) current.forEach((p) => m.set(p.person, p.auto ? '' : yuan(p.cents)))
    else a.riders.forEach((id) => m.set(id, ''))
    if (add) m.set(add, '')
    return m
  })
  const [term, setTerm] = useState('')
  function change(id: string, value?: string) {
    const m = new Map(entries)
    if (value === undefined) m.delete(id)
    else m.set(id, value)
    setEntries(m)
  }
  function create() {
    const p = { name: term.trim(), avatar: people.length % 12, id: uid() }
    setPeople([...people, p])
    change(p.id, '')
    setTerm('')
    requestAnimationFrame(() => {
      if (pay) document.getElementById('amount-' + p.id)?.focus()
      else document.querySelector('.roster-row:last-child')?.scrollIntoView({ block: 'nearest' })
    })
  }
  // 空金额跟随月费，手动输入的金额固定。编辑时仅预览，点保存后才写入。
  function shares(): Share[] {
    return [...entries].map(([person, text]) => {
      if (!text && hasRate) return { person }
      const prev = current.find((p) => p.person === person)
      if (!text && prev?.auto) return { person, cents: prev.cents }
      try {
        return { person, cents: toCents(text) }
      } catch (e) {
        throw new Error(people.find((p) => p.id === person)!.name + ' · ' + (e as Error).message)
      }
    })
  }
  let rows: Payment[] = [],
    fee = 0,
    problem = ''
  if (pay) {
    try {
      fee = monthlyFee(rate)
      rows = allocate(fee, shares())
    } catch (e) {
      problem = (e as Error).message
    }
  }
  const preview = new Map(rows.map((p) => [p.person, p]))
  const difference = fee - sum(rows)
  const automatic = rows.filter((p) => p.auto).length
  function submit() {
    if (term.trim() && !people.some((p) => matches(p.name, term)))
      throw new Error('点击“新建”加入这个人，或清空搜索内容')
    if (problem) {
      if (term) setTerm('')
      throw new Error(problem)
    }
    const next = pay ? withFee(a, fee, shares()) : { ...a, riders: [...entries.keys()] }
    t.save(replaceAccount({ ...t.book, people }, next), pay ? '报销已更新' : '拼车成员已更新')
  }
  const canAdd = !!term.trim() && !people.some((p) => norm(p.name) === norm(term))
  return (
    <Modal title={pay ? '登记报销' : '管理拼车成员'} close={t.close} onSave={submit} wide>
      <div className="context">
        <Service type={a.provider} />
        <div>
          <b>{a.title}</b>
          <small>{a.login}</small>
        </div>
      </div>
      {pay ? (
        <section className="billing">
          <div className="rate-row">
            <label className="currency">
              账号月费 ¥
              <input
                aria-label="账号月费"
                inputMode="decimal"
                value={rate}
                placeholder="选填"
                onChange={(e) => setRate(e.target.value)}
              />
            </label>
            <button
              type="button"
              className="text"
              disabled={!fee || !entries.size}
              onClick={() => {
                setEntries(new Map([...entries.keys()].map((id) => [id, ''])))
                setTerm('')
              }}
            >
              全部均摊
            </button>
          </div>
          <p className="hint">
            {!hasRate
              ? '填入月费即可按报销人数均摊，也可以直接填写每个人的金额。'
              : '修改个人金额可固定该笔，剩余月费由其他报销人均摊。'}
          </p>
        </section>
      ) : (
        <p className="hint">勾选正在使用这个账号的人员。这里的改动不会影响报销。</p>
      )}
      <div className="name-add">
        <input
          maxLength={30}
          aria-label="查找或新建人员"
          placeholder="查找或输入新姓名"
          value={term}
          onChange={(e) => setTerm(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
              e.preventDefault()
              if (canAdd) create()
            }
          }}
        />
        <button type="button" className="text" disabled={!canAdd} onClick={create}>
          <UserRoundPlus />
          新建
        </button>
      </div>
      <div className="roster">
        {people
          .filter((p) => matches(p.name, term))
          .map((p) => {
            const on = entries.has(p.id)
            const custom = entries.get(p.id)
            const auto = hasRate && custom === ''
            const amount = preview.get(p.id)?.cents
            const fallback = !hasRate && current.find((q) => q.person === p.id && q.auto)
            return (
              <div className="roster-row" key={p.id}>
                <button
                  type="button"
                  aria-pressed={on}
                  onClick={() => {
                    change(p.id, on ? undefined : '')
                    if (pay && !on && !hasRate)
                      requestAnimationFrame(() => document.getElementById('amount-' + p.id)?.focus())
                  }}
                >
                  {on ? <CheckCircle2 /> : <Circle />}
                  <Avatar person={p} />
                  <span className="truncate">{p.name}</span>
                </button>
                {pay && on && (
                  <div className="individual">
                    {hasRate &&
                      (auto ? (
                        <span className="automatic">均摊</span>
                      ) : (
                        <button
                          className="manual"
                          type="button"
                          title="恢复均摊"
                          aria-label={p.name + '恢复均摊'}
                          onClick={() => change(p.id, '')}
                        >
                          自定义
                          <RotateCcw />
                        </button>
                      ))}
                    <label className="currency">
                      ¥
                      <input
                        id={'amount-' + p.id}
                        data-first={(add || edit) === p.id ? true : undefined}
                        aria-label={p.name + '报销金额'}
                        onFocus={(e) => e.target.select()}
                        inputMode="decimal"
                        value={
                          custom ||
                          (amount !== undefined
                            ? (amount / 100).toFixed(2)
                            : fallback
                              ? yuan(fallback.cents)
                              : '')
                        }
                        onChange={(e) => change(p.id, e.target.value)}
                        placeholder="0.00"
                      />
                    </label>
                  </div>
                )}
              </div>
            )
          })}
        {!people.some((p) => matches(p.name, term)) && (
          <div className="short-empty">
            {term ? '点击「新建」添加这位成员' : '先在上方输入姓名，再点「新建」'}
          </div>
        )}
      </div>
      <div className="payment-summary" aria-live="polite">
        <span>
          已选 {entries.size} 人
          {pay && hasRate && !problem && entries.size > 0 ? ' · ' + automatic + ' 人均摊' : ''}
        </span>
        {pay && !problem && (
          <span>
            合计 <b>{money(sum(rows), true)}</b>
          </span>
        )}
        {pay && hasRate && !problem && entries.size > 0 && difference !== 0 && (
          <span className="difference">
            {difference > 0 ? '未分摊 ' : '超出月费 '}
            {money(Math.abs(difference), true)}
          </span>
        )}
        {pay && hasRate && problem && <span className="difference live-problem">{problem}</span>}
      </div>
    </Modal>
  )
}

export function MoveForm({
  tools: t,
  source: s,
  mode,
}: {
  tools: Tools
  source: Source
  mode: 'copy' | 'move' | 'assign'
}) {
  const p = t.book.people.find((p) => p.id === s.person)!
  const [role, setRole] = useState<Role>(s.role || 'ride')
  const [account, setAccount] = useState('')
  const [amount, setAmount] = useState('')
  const target = t.book.accounts.find((a) => a.id === account)
  const fee = target ? feeFor(target) : 0
  const blocked = (a: Account) => (role === 'ride' ? a.riders.includes(p.id) : !!paymentFor(a, p.id))
  const label = mode === 'assign' ? '添加' : mode === 'move' ? '移动' : '复制'
  return (
    <Modal
      title={label + '到账号'}
      close={t.close}
      submit={label}
      onSave={() => {
        if (!account) throw new Error('请先选择目标账号')
        t.save(
          transfer(
            t.book,
            s,
            account,
            role,
            mode !== 'move',
            role === 'pay' && !s.role && (amount.trim() || !fee) ? toCents(amount) : undefined,
          ),
          '已' + label + ' ' + p.name,
        )
      }}
    >
      <div className="context">
        <Avatar person={p} />
        <b>{p.name}</b>
      </div>
      {!s.role && (
        <div className="platforms">
          <button
            type="button"
            aria-pressed={role === 'ride'}
            onClick={() => {
              setRole('ride')
              setAccount('')
            }}
          >
            拼车
          </button>
          <button
            type="button"
            aria-pressed={role === 'pay'}
            onClick={() => {
              setRole('pay')
              setAccount('')
            }}
          >
            报销
          </button>
        </div>
      )}
      <label>
        选择账号
        <select value={account} onChange={(e) => setAccount(e.target.value)}>
          <option value="">请选择</option>
          {t.book.accounts.map((a) => (
            <option key={a.id} disabled={blocked(a)} value={a.id}>
              {a.title} · {a.login}
              {blocked(a) ? '（已添加）' : ''}
            </option>
          ))}
        </select>
      </label>
      {!t.book.accounts.some((a) => !blocked(a)) && <small>没有可选账号，请先添加其他账号。</small>}
      {role === 'pay' &&
        (!s.role ? (
          <label>
            报销金额（元）
            <input
              inputMode="decimal"
              placeholder={fee ? '留空按月费 ' + money(fee) + ' 自动均摊' : '0.00'}
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
            />
          </label>
        ) : (
          <p className="hint">
            {label}该笔报销记录。
            {fee &&
            s.from &&
            paymentFor(
              t.book.accounts.find((a) => a.id === s.from)!,
              p.id,
            )?.auto
              ? '按目标账号月费重新均摊。'
              : '保留原金额。'}
          </p>
        ))}
    </Modal>
  )
}

export function MemberActions({
  tools: t,
  account: a,
  role,
  person: p,
  open,
  copy,
}: {
  tools: Tools
  account: Account
  role: Role
  person: Person
  open: (v: React.ReactNode) => void
  copy: (v: string) => void
}) {
  const source = { person: p.id, role, from: a.id }
  const pay = role === 'pay'
  return (
    <Modal title={pay ? '报销记录' : '拼车成员'} close={t.close}>
      <div className="context">
        <Avatar person={p} size={44} />
        <div>
          <b>{p.name}</b>
          <small>
            {a.login}
            {pay
              ? ' · ' +
                money(paymentFor(a, p.id)!.cents, true) +
                (paymentFor(a, p.id)?.auto ? ' · 均摊' : ' · 自定义')
              : ''}
          </small>
        </div>
      </div>
      <div className="actions">
        {pay && (
          <button
            type="button"
            onClick={() => open(<Roster tools={t} account={a} role={role} edit={p.id} />)}
          >
            <PencilLine />
            修改报销金额
          </button>
        )}
        {!pay && !paymentFor(a, p.id) && (
          <button type="button" onClick={() => open(<Roster tools={t} account={a} role="pay" add={p.id} />)}>
            <Plus />
            为该成员登记报销
          </button>
        )}
        <button type="button" onClick={() => open(<MoveForm tools={t} source={source} mode="copy" />)}>
          <Copy />
          复制到其他账号
        </button>
        <button type="button" onClick={() => open(<MoveForm tools={t} source={source} mode="move" />)}>
          <ArrowRightLeft />
          移动到其他账号
        </button>
        <button
          type="button"
          onClick={() => {
            t.close()
            copy(p.name)
          }}
        >
          <Check />
          复制姓名
        </button>
        <button
          type="button"
          className="red"
          onClick={() =>
            t.save(replaceAccount(t.book, removeRole(a, role, p.id)), pay ? '已移除报销' : '已移出拼车')
          }
        >
          <Trash2 />
          {pay ? '移除报销' : '移出拼车'}
        </button>
      </div>
    </Modal>
  )
}
