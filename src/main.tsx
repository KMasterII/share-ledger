import { useEffect, useRef, useState, type ReactNode, type PointerEvent } from 'react'
import { createRoot } from 'react-dom/client'
import {
  Search,
  Check,
  Plus,
  LayoutGrid,
  ReceiptText,
  UsersRound,
  GripVertical,
  CircleHelp,
  Copy,
  Ellipsis,
  PencilLine,
  Trash2,
  X,
  List,
  ArrowDownUp,
  BookOpen,
  HardDrive,
  HardDriveDownload,
  Upload,
  Download,
  UserRoundPlus,
  ChevronRight,
  ClipboardList,
  MousePointer2,
  CircleCheck,
  ArrowRightLeft,
} from 'lucide-react'
import {
  type DB,
  type Provider,
  type Account,
  type Person,
  type Book,
  type Role,
  type Source,
  providers,
  matches,
  participates,
  payments,
  paymentFor,
  sum,
  money,
  removePerson,
  transfer,
  feeFor,
  readBook,
} from './model'
import { copyText, exportBook, importBook, loadDB, persist } from './storage'
import { IconButton, Modal, Pop } from './ui'
import { Avatar, Service, Spot, Logo } from './art'
import { type Tools, AccountForm, PersonForm, MoveForm, Roster, MemberActions } from './forms'
import { startDrag } from './drag'
import './main.css'

const sheetValue = (value: string) => {
  const cell = value.replace(/[\t\r\n]/g, ' ')
  return /^[=+@-]/.test(cell.trimStart()) ? "'" + cell : cell
}
const pages = ['账号总览', '人员管理', '报销明细']
const sorting = ['默认顺序', '按账号名称', '报销金额从高到低', '拼车人数从多到少']
const errorText = (e: unknown) => (e instanceof Error ? e.message : String(e))

function App({ initial }: { initial: DB }) {
  const [db, setDb] = useState(initial)
  const book = db.book
  const { accounts, people } = book
  const [page, setPage] = useState(0)
  const [term, setTerm] = useState('')
  const [focusedPerson, focusPerson] = useState('')
  const [focusedAccount, focusAccount] = useState('')
  function searchFor(query: string, who = '', account = '') {
    setTerm(query)
    focusPerson(who)
    focusAccount(account)
  }
  const [filter, setFilter] = useState<Provider | ''>('')
  const [sort, setSort] = useState(0)
  const [layout, setLayout] = useState<'grid' | 'list'>('grid')
  const [modal, setModal] = useState<ReactNode>()
  function open(next: ReactNode) {
    setModal(next)
    if (next) setToast(undefined)
  }
  const [toast, setToast] = useState<{ text: string; prev?: DB }>()
  const [failure, setFailure] = useState('')
  const [pending, setPending] = useState(false)
  const serial = useRef(0)
  const scroll = useRef<HTMLElement>(null),
    search = useRef<HTMLInputElement>(null)
  const index = new Map(people.map((p) => [p.id, p]))
  const person = (id: string) => index.get(id)!
  const close = () => open(null)
  function notify(text: string, prev?: DB) {
    setToast({ text, prev })
  }
  useEffect(() => {
    if (!toast) return
    const id = setTimeout(() => setToast(undefined), toast.prev ? 6500 : 3300)
    return () => clearTimeout(id)
  }, [toast])
  useEffect(() => {
    const listener = (e: KeyboardEvent) => {
      if (
        e.isComposing ||
        document.querySelector('dialog[open]') ||
        document.body.classList.contains('dragging')
      )
        return
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        search.current?.focus()
        search.current?.select()
      }
      if (e.key === 'Escape' && !document.querySelector('.menu')) {
        searchFor('')
        search.current?.blur()
      }
    }
    window.addEventListener('keydown', listener)
    return () => window.removeEventListener('keydown', listener)
  }, [])
  function write(next: DB) {
    setDb(next)
    setPending(true)
    const ticket = ++serial.current
    persist(next)
      .then(
        () => {
          if (ticket === serial.current) setFailure('')
        },
        (e) => {
          if (ticket === serial.current) setFailure(errorText(e))
        },
      )
      .finally(() => {
        if (ticket === serial.current) setPending(false)
      })
  }
  function reset(n: number, query = '', who = '', account = '') {
    setPage(n)
    searchFor(query, who, account)
    setFilter('')
    setSort(0)
    scroll.current?.scrollTo(0, 0)
  }
  function save(next: Book, msg: string) {
    readBook(next)
    if (next.accounts.length > accounts.length) reset(0)
    if (filter === '其他' && !next.accounts.some((a) => a.provider === '其他')) setFilter('')
    if (next.people.length > people.length && page === 1) searchFor('')
    if (focusedPerson && !next.people.some((p) => p.id === focusedPerson)) searchFor('')
    if (focusedAccount && !next.accounts.some((a) => a.id === focusedAccount)) searchFor('')
    write({ version: 3, book: next })
    close()
    notify(msg, db)
  }
  const t: Tools = { book, close, save }
  const copy = (s: string) =>
    copyText(s).then(
      () => notify('已复制到剪贴板'),
      () => notify('复制失败，请检查剪贴板权限'),
    )
  function confirm(title: string, info: string, submit: string, fn: () => void, danger = false) {
    open(
      <Modal title={title} close={close} submit={submit} onSave={fn} danger={danger}>
        <p className="confirm">{info}</p>
      </Modal>,
    )
  }
  function backup() {
    open(
      <Backup
        book={book}
        close={close}
        done={() => {
          close()
          notify('已导出当前账本')
        }}
        restore={(b) =>
          confirm(
            '用备份替换当前账本？',
            '备份中有 ' +
              b.accounts.length +
              ' 个账号和 ' +
              b.people.length +
              ' 位人员。导入会替换现有的全部记录。',
            '确认导入',
            () => {
              reset(0)
              save(b, '已导入备份')
            },
            true,
          )
        }
      />,
    )
  }
  function removeAccount(a: Account) {
    confirm(
      '删除账号？',
      '将删除 ' +
        a.login +
        '，包括 ' +
        a.riders.length +
        ' 位拼车成员的关联和 ' +
        a.payments.length +
        ' 条报销记录。人员名单会保留。',
      '删除账号',
      () => save({ ...book, accounts: accounts.filter((b) => b.id !== a.id) }, '已删除账号'),
      true,
    )
  }
  function delPerson(p: Person) {
    const count = accounts.flatMap((a) => a.payments).filter((r) => r.person === p.id).length
    confirm(
      '删除人员？',
      '将从所有账号移除「' + p.name + '」的拼车关系和 ' + count + ' 条报销记录。',
      '删除人员',
      () => save(removePerson(book, p.id), '已删除 ' + p.name),
      true,
    )
  }
  function accountForm(a?: Account) {
    open(<AccountForm tools={t} account={a} />)
  }
  function personForm(p?: Person) {
    open(<PersonForm tools={t} person={p} />)
  }
  function assign(p: Person) {
    open(<MoveForm tools={t} source={{ person: p.id }} mode="assign" />)
  }
  function roster(a: Account, role: Role, add?: string, edit?: string) {
    open(<Roster tools={t} account={a} role={role} add={add} edit={edit} />)
  }
  function onDrag(e: PointerEvent<HTMLButtonElement>, s: Source) {
    startDrag(e, s, (id, role, duplicate) => {
      const a = accounts.find((a) => a.id === id)!
      if (role === 'pay' && s.role !== 'pay' && !paymentFor(a, s.person)) {
        roster(a, 'pay', s.person)
        return
      }
      try {
        const result = transfer(book, s, id, role, duplicate)
        save(
          result,
          '已' +
            (!s.from ? '添加' : duplicate || role !== s.role ? '复制' : '移动') +
            ' ' +
            person(s.person).name +
            ' 至 ' +
            a.login,
        )
      } catch (error) {
        notify(errorText(error))
      }
    })
  }
  const total = (a: Account) => sum(payments(a))
  const hits = (a: Account) => matches(a.title, term) || matches(a.login, term) || matches(a.provider, term)
  const cohorts = accounts.filter((a) => {
    if (focusedPerson) return participates(a, focusedPerson)
    if (focusedAccount) return a.id === focusedAccount
    return hits(a) || people.some((p) => participates(a, p.id) && matches(p.name, term))
  })
  const filtered = cohorts.filter((a) => !filter || a.provider === filter)
  if (sort === 1) filtered.sort((a, b) => a.title.localeCompare(b.title, 'zh-CN'))
  if (sort === 2) filtered.sort((a, b) => total(b) - total(a))
  if (sort === 3) filtered.sort((a, b) => b.riders.length - a.riders.length)
  const rows = accounts.flatMap((a) =>
    payments(a)
      .filter((p) => hits(a) || matches(person(p.person).name, term))
      .map((p) => ({ a, p })),
  )
  const allCents = filtered.reduce((v, a) => v + total(a), 0)
  const summary = [
    ['账号总数', filtered.length],
    ['拼车人数', new Set(filtered.flatMap((a) => a.riders)).size],
    [term || filter ? '筛选账号报销合计' : '报销总额', money(allCents, true)],
  ]
  const filteredPeople = people.filter(
    (p) => matches(p.name, term) || accounts.some((a) => hits(a) && participates(a, p.id)),
  )
  const navIcons = [<LayoutGrid />, <UsersRound />, <ReceiptText />]
  function zone(a: Account, role: Role) {
    const pay = role === 'pay'
    const members = pay ? payments(a).map((q) => q.person) : a.riders
    const label = pay ? '报销人员' : '拼车成员'
    const fee = feeFor(a)
    return (
      <div className="zone" data-drop={role}>
        <div className="zone-title">
          <button title={'管理' + label} onClick={() => roster(a, role)}>
            {pay ? <ReceiptText /> : <UsersRound />}
            {label}
          </button>
          {pay && (
            <button
              className="fee-total"
              onClick={() => roster(a, 'pay')}
              title="查看月费和报销，调整均摊金额"
            >
              {!fee && <span className="set-fee">设置月费</span>}
              <strong className={members.length ? 'amount' : 'amount muted'}>{money(total(a), true)}</strong>
              {!!fee && <span className="fee">/ 月费 {money(fee)}</span>}
            </button>
          )}
        </div>
        <div className="chips">
          {members.map((id) => {
            const p = person(id)
            return (
              <button
                key={id}
                className="chip"
                title={p.name + ' · 点击管理，拖动可移动，按住 ⌥ 拖动可复制'}
                onPointerDown={(e) => onDrag(e, { person: id, from: a.id, role })}
                onClick={() =>
                  open(<MemberActions tools={t} account={a} role={role} person={p} copy={copy} open={open} />)
                }
              >
                <Avatar person={p} size={23} />
                <span className="truncate">{p.name}</span>
                {pay && <span className="share">{money(paymentFor(a, id)!.cents)}</span>}
              </button>
            )
          })}
          <button
            className={'tiny-add' + (!members.length ? ' first' : '')}
            title={'添加' + label}
            aria-label={'添加' + label}
            onClick={() => roster(a, role)}
          >
            <Plus />
            {!members.length && (pay ? '登记报销' : '添加成员')}
          </button>
        </div>
      </div>
    )
  }
  function card(a: Account) {
    return (
      <article key={a.id} className="account" data-account={a.id}>
        <header>
          <button
            className="edit-logo"
            onClick={() => accountForm(a)}
            aria-label={'编辑账号 ' + a.login}
            title="编辑账号"
          >
            <Service type={a.provider} />
          </button>
          <div className="account-id">
            <button className="title truncate" title={a.title} onClick={() => accountForm(a)}>
              {a.title}
            </button>
            <button className="login" title={'复制账号 ' + a.login} onClick={() => copy(a.login)}>
              <span className="truncate">{a.login}</span>
              <Copy />
            </button>
          </div>
          <Pop label={a.login + ' 更多操作'} button={<Ellipsis />}>
            <button onClick={() => accountForm(a)}>
              <PencilLine />
              编辑账号
            </button>
            <button onClick={() => copy(a.login)}>
              <Copy />
              复制账号
            </button>
            <button
              onClick={() =>
                copy(
                  [
                    a.title + ' · ' + a.login,
                    feeFor(a) ? '月费 ' + money(feeFor(a), true) : '',
                    '拼车成员 ' + (a.riders.map((id) => person(id).name).join('、') || '无'),
                    '报销 ' + money(total(a), true),
                    ...payments(a).map((p) => person(p.person).name + ' ' + money(p.cents, true)),
                  ]
                    .filter(Boolean)
                    .join('\n'),
                )
              }
            >
              <ClipboardList />
              复制账号明细
            </button>
            <hr />
            <button className="red" onClick={() => removeAccount(a)}>
              <Trash2 />
              删除账号
            </button>
          </Pop>
        </header>
        {zone(a, 'ride')}
        {zone(a, 'pay')}
      </article>
    )
  }
  function overview() {
    return (
      <>
        <div className="metrics">
          {summary.map(([key, val], i) => (
            <div className={'metric m' + i} key={key}>
              <div>
                <span>{key}</span>
                <strong key={val} className={String(val).length > 10 ? 'smaller' : ''}>
                  {val}
                </strong>
              </div>
              <Spot index={i} />
            </div>
          ))}
        </div>
        <div className="toolbar">
          <div className="filters">
            <button aria-pressed={!filter} onClick={() => setFilter('')}>
              全部 <span>{cohorts.length}</span>
            </button>
            {providers.map((type) =>
              type !== '其他' || accounts.some((a) => a.provider === type) ? (
                <button key={type} aria-pressed={type === filter} onClick={() => setFilter(type)}>
                  <Service type={type} small />
                  {type} <span>{cohorts.filter((a) => a.provider === type).length}</span>
                </button>
              ) : null,
            )}
          </div>
          <div className="views">
            <Pop
              label="排序方式"
              styleName={'icon-button' + (sort ? ' active' : '')}
              button={<ArrowDownUp />}
            >
              {sorting.map((s, i) => (
                <button key={i} onClick={() => setSort(i)}>
                  {s}
                  {sort === i && <Check className="end" />}
                </button>
              ))}
            </Pop>
            <div className="switch-view">
              <IconButton label="卡片视图" aria-pressed={layout === 'grid'} onClick={() => setLayout('grid')}>
                <LayoutGrid />
              </IconButton>
              <IconButton label="列表视图" aria-pressed={layout === 'list'} onClick={() => setLayout('list')}>
                <List />
              </IconButton>
            </div>
          </div>
        </div>
        {filtered.length ? (
          <div className={'accounts ' + layout}>{filtered.map(card)}</div>
        ) : !accounts.length ? (
          <Empty
            title="添加你的第一个账号"
            text="先填账号或邮箱，再分别添加拼车成员和报销人员。"
            action="添加账号"
            run={() => accountForm()}
          />
        ) : (
          noHits()
        )}
      </>
    )
  }
  const noHits = () => (
    <Empty
      title="没有匹配的结果"
      text="试试其他姓名、邮箱或平台。"
      action="清除筛选"
      run={() => {
        setFilter('')
        searchFor('')
      }}
    />
  )
  function directory() {
    return !people.length ? (
      <Empty
        title="还没有人员"
        text="添加后，就能从侧栏拖动人名到不同账号。"
        action="添加人员"
        run={() => personForm()}
      />
    ) : !filteredPeople.length ? (
      noHits()
    ) : (
      <section className="sheet">
        <div className="table-line directory headings">
          <span>姓名</span>
          <span>拼车账号</span>
          <span>报销账号</span>
          <span>报销金额</span>
          <span>操作</span>
        </div>
        {filteredPeople.map((p) => {
          const rides = accounts.filter((a) => a.riders.includes(p.id))
          const pays = accounts.filter((a) => paymentFor(a, p.id))
          const names = (list: Account[]) =>
            list.length
              ? list.map((a) => (
                  <button key={a.id} title={a.login} onClick={() => reset(0, a.login, '', a.id)}>
                    <Service type={a.provider} small />
                    <span className="truncate">{a.login}</span>
                  </button>
                ))
              : '—'
          return (
            <div className="table-line directory" key={p.id}>
              <button className="table-name" onClick={() => personForm(p)}>
                <Avatar person={p} />
                <span className="truncate">{p.name}</span>
              </button>
              <div className="table-accounts" data-caption="拼车账号">
                {names(rides)}
              </div>
              <div className="table-accounts" data-caption="报销账号">
                {names(pays)}
              </div>
              <strong>{money(sum(pays.map((a) => paymentFor(a, p.id)!)), true)}</strong>
              <Pop label={p.name + ' 更多操作'} button={<Ellipsis />}>
                <button onClick={() => personForm(p)}>
                  <PencilLine />
                  编辑人员
                </button>
                <button onClick={() => assign(p)}>
                  <UserRoundPlus />
                  添加到账号
                </button>
                <button onClick={() => copy(p.name)}>
                  <Copy />
                  复制姓名
                </button>
                <hr />
                <button className="red" onClick={() => delPerson(p)}>
                  <Trash2 />
                  删除人员
                </button>
              </Pop>
            </div>
          )
        })}
      </section>
    )
  }
  function report() {
    const amount = sum(rows.map((r) => r.p))
    return (
      <>
        <div className="report-bar">
          <div>
            <span>
              {term ? '筛选结果' : '报销合计'} · {new Set(rows.map((r) => r.p.person)).size} 人 ·{' '}
              {rows.length} 笔
            </span>
            <strong>{money(amount, true)}</strong>
          </div>
          <button
            className="outlined"
            disabled={!rows.length}
            onClick={() =>
              copy(
                [
                  '报销明细',
                  '姓名\t平台\t账号\t报销金额（元）',
                  ...rows.map(({ a, p }) =>
                    [person(p.person).name, a.title, a.login, (p.cents / 100).toFixed(2)]
                      .map(sheetValue)
                      .join('\t'),
                  ),
                  '合计\t\t\t' + (amount / 100).toFixed(2),
                ].join('\n'),
              )
            }
          >
            <Copy />
            复制明细
          </button>
        </div>
        {rows.length ? (
          <section className="sheet">
            <div className="table-line detail headings">
              <span>报销人</span>
              <span>账号</span>
              <span>是否拼车</span>
              <span>报销金额</span>
              <span>操作</span>
            </div>
            {rows.map(({ a, p }) => (
              <div className="table-line detail" key={a.id + '#' + p.person}>
                <button className="table-name" onClick={() => reset(0, person(p.person).name, p.person)}>
                  <Avatar person={person(p.person)} />
                  <span className="truncate">{person(p.person).name}</span>
                </button>
                <button className="table-name" onClick={() => reset(0, a.login, '', a.id)}>
                  <Service type={a.provider} small />
                  <div className="truncate">
                    {a.title}
                    <small className="truncate">{a.login}</small>
                  </div>
                </button>
                <span>{a.riders.includes(p.person) ? '参与拼车' : '仅报销'}</span>
                <strong>{money(p.cents, true)}</strong>
                <IconButton label="修改报销金额" onClick={() => roster(a, 'pay', undefined, p.person)}>
                  <PencilLine />
                </IconButton>
              </div>
            ))}
          </section>
        ) : term ? (
          noHits()
        ) : (
          <Empty
            title="还没有报销记录"
            text="在账号卡片的报销区点击加号，或把人名拖进去。"
            action="前往账号总览"
            run={() => reset(0)}
          />
        )}
      </>
    )
  }
  return (
    <>
      <header className="appbar">
        <div className="branding">
          <Logo />
          拼车账本
        </div>
        <div className="search">
          <Search />
          <input
            ref={search}
            type="text"
            aria-label="搜索"
            placeholder="搜索账号、邮箱或人员"
            value={term}
            onChange={(e) => searchFor(e.target.value)}
          />
          {term ? (
            <IconButton
              label="清空搜索"
              onClick={() => {
                searchFor('')
                search.current?.focus()
              }}
            >
              <X />
            </IconButton>
          ) : (
            <kbd>⌘ K</kbd>
          )}
        </div>
        <div className="top-actions">
          <IconButton label="使用帮助" onClick={() => open(<Help close={close} />)}>
            <CircleHelp />
          </IconButton>
        </div>
      </header>
      <div className="body">
        <aside>
          <nav>
            {pages.map((s, i) => (
              <button
                key={s}
                title={s}
                aria-current={i === page ? 'page' : undefined}
                onClick={() => reset(i)}
              >
                {navIcons[i]}
                {s}
              </button>
            ))}
          </nav>
          <div className="side-heading">
            <button aria-label="查看全部人员" onClick={() => reset(1)}>
              人员 <span>{people.length}</span>
            </button>
            <IconButton label="添加人员" onClick={() => personForm()}>
              <Plus />
            </IconButton>
          </div>
          <div className="people">
            {people.map((p) => (
              <button
                className={'side-person' + (focusedPerson === p.id ? ' chosen' : '')}
                key={p.id}
                title={p.name + ' · 点击查看关联账号' + (page === 0 ? '，或拖到账号卡片' : '')}
                onClick={() => (focusedPerson === p.id ? reset(0) : reset(0, p.name, p.id))}
                onPointerDown={(e) => {
                  if (page === 0) onDrag(e, { person: p.id })
                }}
              >
                <Avatar person={p} />
                <span className="truncate">{p.name}</span>
                {page === 0 ? <GripVertical /> : <ChevronRight />}
              </button>
            ))}
            {!people.length && (
              <button className="add-person" onClick={() => personForm()}>
                <UserRoundPlus />
                添加人员
              </button>
            )}
          </div>
          {people.length > 0 && page === 0 && (
            <div className="tip">
              <MousePointer2 />
              拖动人名到账号卡片
            </div>
          )}
          <div className="storage">
            <button title="数据与备份" onClick={backup}>
              <HardDrive />
              数据与备份
              <ChevronRight />
            </button>
            <span>
              <CircleCheck />
              {failure ? '数据未保存' : pending ? '保存中…' : '本机存储'}
            </span>
          </div>
        </aside>
        <main ref={scroll}>
          <div className="content">
            {failure && (
              <div className="warning" role="alert">
                无法保存 · {failure}
                <button onClick={() => write(db)}>重试</button>
                <button onClick={backup}>备份</button>
              </div>
            )}
            <div className="page-head">
              <h1>{pages[page]}</h1>
              {page !== 2 && (
                <button className="filled push" onClick={() => (page === 0 ? accountForm() : personForm())}>
                  <Plus />
                  {page === 0 ? '添加账号' : '添加人员'}
                </button>
              )}
            </div>
            <div className="page" key={page}>
              {page === 0 ? overview() : page === 1 ? directory() : report()}
            </div>
          </div>
        </main>
      </div>
      {modal}
      {toast && !modal && (
        <div className="toast" role="status">
          <span>{toast.text}</span>
          {toast.prev && (
            <button
              onClick={() => {
                write(toast.prev!)
                notify('已撤销')
              }}
            >
              撤销
            </button>
          )}
          <IconButton label="关闭提示" onClick={() => setToast(undefined)}>
            <X />
          </IconButton>
        </div>
      )}
    </>
  )
}

function Help({ close }: { close: () => void }) {
  return (
    <Modal title="使用帮助" close={close}>
      <div className="help">
        <p>
          <BookOpen />
          <b>开始记账</b>点击「添加账号」，选择平台并填入账号或邮箱。拼车和报销可以分别添加。
        </p>
        <p>
          <UsersRound />
          <b>管理拼车</b>侧栏的加号可以新建人员。把人名拖到账号的拼车区，或点击卡片内的加号选择人员。
        </p>
        <p>
          <ReceiptText />
          <b>登记报销</b>
          报销人可以不拼车。填入账号月费后，勾选报销人即可均摊。手动输入可固定个人金额，余款由其他报销人均摊。点「全部均摊」可重新平分。
        </p>
        <p>
          <ArrowRightLeft />
          <b>移动和复制</b>在账号间拖动同类记录可直接移动，按住 ⌥ Option
          拖动可复制。跨区域拖动保留原记录。自动金额按目标账号月费重算，目标未设月费时保留原金额。
        </p>
        <p>
          <HardDriveDownload />
          <b>本机保存</b>账本在本机保存。可以从「数据与备份」导出，请妥善保管备份文件。
        </p>
      </div>
    </Modal>
  )
}
function Backup({
  book,
  close,
  done,
  restore,
}: {
  book: Book
  close: () => void
  done: () => void
  restore: (b: Book) => void
}) {
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  async function run(load: boolean) {
    setError('')
    setBusy(true)
    try {
      if (load) {
        const b = await importBook()
        if (b) restore(b)
      } else if (await exportBook(book)) done()
    } catch (e) {
      setError((load ? '导入' : '导出') + '失败，' + errorText(e))
    } finally {
      setBusy(false)
    }
  }
  return (
    <Modal title="数据与备份" close={close}>
      <div>
        <p className="hint">
          {book.accounts.length} 个账号 · {book.people.length} 位人员
        </p>
      </div>
      <p>备份包含账号、月费、人员、拼车和报销记录。文件为明文 JSON，请保存在可信的位置。</p>
      <div className="actions">
        <button type="button" disabled={busy} onClick={() => run(false)}>
          <Download />
          导出当前账本
        </button>
        <button type="button" disabled={busy} onClick={() => run(true)}>
          <Upload />
          从备份导入
        </button>
      </div>
      {error && (
        <p role="alert" className="red">
          {error}
        </p>
      )}
    </Modal>
  )
}
function Empty({
  title,
  text,
  action,
  run,
}: {
  title: string
  text: string
  action: string
  run: () => void
}) {
  return (
    <div className="empty">
      <Spot index={0} />
      <h2>{title}</h2>
      <p>{text}</p>
      <button className="text" onClick={run}>
        {action}
        <ChevronRight />
      </button>
    </div>
  )
}
const root = createRoot(document.getElementById('root')!)
function start() {
  loadDB()
    .then((initial) => root.render(<App initial={initial} />))
    .catch((e) => {
      root.render(
        <div className="empty">
          <h2>暂时无法读取账本</h2>
          <p>{errorText(e)}</p>
          <p>原文件没有被覆盖，请检查文件及读写权限后重试。</p>
          <button className="filled" onClick={start}>
            重新读取
          </button>
        </div>,
      )
    })
}
start()
