import type { PointerEvent as ReactPointerEvent } from 'react'
import type { Role, Source } from './model'

export function startDrag(
  e: ReactPointerEvent<HTMLButtonElement>,
  source: Source,
  onDrop: (account: string, role: Role, copy: boolean) => void,
) {
  if (!e.isPrimary || e.button !== 0 || document.body.classList.contains('dragging')) return
  const el = e.currentTarget
  const x = e.clientX,
    y = e.clientY
  const point = { x, y }
  const area = document.querySelector('main')!
  let ghost: HTMLElement | undefined,
    active: HTMLElement | null = null,
    frame = 0,
    alt = e.altKey
  function indicate() {
    const hit = document.elementFromPoint(point.x, point.y)
    const account = hit?.closest<HTMLElement>('[data-account]')
    const zone =
      hit?.closest<HTMLElement>('[data-drop]') ||
      account?.querySelector<HTMLElement>('[data-drop="' + (source.role || 'ride') + '"]') ||
      null
    if (active !== zone) {
      active?.classList.remove('landing')
      active = zone
      active?.classList.add('landing')
    }
    const role = active?.dataset.drop
    const move = source.role && role === source.role && !alt
    if (ghost)
      ghost.dataset.action = !role
        ? '拖到拼车或报销区域'
        : (move ? '移动到' : source.from ? '复制到' : '添加到') + (role === 'pay' ? '报销' : '拼车')
  }
  function autoScroll() {
    const box = area.getBoundingClientRect()
    if (point.x > box.left && point.x < box.right) {
      const d = point.y > box.bottom - 48 ? 12 : point.y < box.top + 48 ? -12 : 0
      if (d) {
        area.scrollTop += d
        indicate()
      }
    }
    frame = requestAnimationFrame(autoScroll)
  }
  function move(e: PointerEvent) {
    if (!ghost && Math.hypot(e.clientX - x, e.clientY - y) < 5) return
    if (!ghost) {
      el.setPointerCapture(e.pointerId)
      ghost = el.cloneNode(true) as HTMLElement
      ghost.className = 'ghost'
      ghost.setAttribute('aria-hidden', 'true')
      ghost.tabIndex = -1
      document.body.append(ghost)
      el.classList.add('origin')
      document.body.classList.add('dragging')
      frame = requestAnimationFrame(autoScroll)
    }
    point.x = e.clientX
    point.y = e.clientY
    alt = e.altKey
    ghost.style.transform =
      'translate3d(' +
      Math.min(point.x + 14, window.innerWidth - ghost.offsetWidth - 12) +
      'px,' +
      Math.max(point.y - 48, 6) +
      'px,0) rotate(-3deg)'
    indicate()
  }
  function end() {
    window.removeEventListener('pointermove', move)
    window.removeEventListener('pointerup', release)
    window.removeEventListener('blur', end)
    window.removeEventListener('pointercancel', end)
    window.removeEventListener('keydown', key)
    window.removeEventListener('keyup', key)
    if (ghost) {
      cancelAnimationFrame(frame)
      ghost.remove()
      el.classList.remove('origin')
      document.body.classList.remove('dragging')
      active?.classList.remove('landing')
      const block = (ev: MouseEvent) => {
        ev.preventDefault()
        ev.stopImmediatePropagation()
      }
      window.addEventListener('click', block, true)
      setTimeout(() => window.removeEventListener('click', block, true), 0)
    }
  }
  function release(e: PointerEvent) {
    if (ghost) move(e)
    const account = active?.closest<HTMLElement>('[data-account]')?.dataset.account
    const role = active?.dataset.drop as Role
    end()
    if (account && role && (account !== source.from || role !== source.role)) onDrop(account, role, alt)
  }
  function key(e: KeyboardEvent) {
    if (e.key === 'Escape') end()
    else if (ghost) {
      alt = e.altKey
      indicate()
    }
  }
  window.addEventListener('pointermove', move)
  window.addEventListener('pointerup', release)
  window.addEventListener('pointercancel', end)
  window.addEventListener('blur', end)
  window.addEventListener('keydown', key)
  window.addEventListener('keyup', key)
}
