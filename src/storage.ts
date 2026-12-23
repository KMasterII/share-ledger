import { type DB, type Book, decode, initial } from './model'

declare global {
  interface Window {
    webkit?: {
      messageHandlers?: {
        ledger?: { postMessage: (message: { action: string; text?: string }) => Promise<string> }
      }
    }
    ledgerFlush: () => Promise<void>
  }
}
const bridge = window.webkit?.messageHandlers?.ledger
const key = 'shareledger.db.v1'
const message = (action: string, text?: string) =>
  bridge!.postMessage(text === undefined ? { action } : { action, text })
let queue = Promise.resolve()
window.ledgerFlush = () => queue
export async function loadDB() {
  if (!bridge && document.querySelector('meta[name="ledger-host"]')) {
    throw new Error('本机存储接口未就绪，请退出应用后重新打开。')
  }
  const text = bridge ? await message('load') : localStorage.getItem(key)
  if (!text) return initial()
  const db = decode(text)
  if (JSON.parse(text).version !== 3) {
    // 桌面端由 LedgerStore 在原子替换前保留旧文件，浏览器版单独备份。
    if (!bridge) localStorage.setItem('shareledger.before-v3', text)
    await persist(db)
  }
  return db
}
export function persist(db: DB) {
  queue = queue
    .catch(() => {})
    .then(async () => {
      const text = JSON.stringify(db)
      if (bridge) await message('save', text)
      else localStorage.setItem(key, text)
    })
  return queue
}
export async function copyText(text: string) {
  if (bridge) await message('copy', text)
  else await navigator.clipboard.writeText(text)
}
export async function exportBook(book: Book) {
  const text = JSON.stringify({ version: 3, book })
  if (bridge) return !!(await message('export', text))
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([text], { type: 'application/json' }))
  a.download = '拼车账本.json'
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 10000)
  return true
}
export async function importBook(): Promise<Book | null> {
  let text: string
  if (bridge) text = await message('import')
  else {
    const file = await new Promise<File | undefined>((resolve) => {
      const input = document.createElement('input')
      input.type = 'file'
      input.accept = '.json,application/json'
      input.onchange = () => resolve(input.files?.[0])
      input.oncancel = () => resolve(undefined)
      input.click()
    })
    if (!file) return null
    if (file.size > 16 * 1024 * 1024) throw new Error('文件超过 16 MB')
    text = await file.text()
    if (!text) throw new Error('该文件为空')
  }
  if (!text) return null
  return decode(text).book
}
