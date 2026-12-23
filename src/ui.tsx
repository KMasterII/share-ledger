import React, { useEffect, useRef, useState, useLayoutEffect } from 'react'
import { createPortal } from 'react-dom'
import { X } from 'lucide-react'

export function IconButton({
  label,
  children,
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & { label: string }) {
  return (
    <button type="button" className="icon-button" title={label} aria-label={label} {...props}>
      {children}
    </button>
  )
}
export function Modal({
  title,
  children,
  close,
  onSave,
  submit = '保存',
  danger = false,
  wide = false,
}: {
  title: string
  children: React.ReactNode
  close: () => void
  onSave?: () => void
  submit?: string
  danger?: boolean
  wide?: boolean
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const [error, setError] = useState('')
  useLayoutEffect(() => {
    const dialog = ref.current!
    const before = document.activeElement as HTMLElement
    dialog.showModal()
    dialog.querySelector<HTMLElement>('[data-first]')?.focus()
    return () => {
      dialog.close()
      before?.focus({ preventScroll: true })
    }
  }, [])
  return (
    <dialog
      ref={ref}
      className={wide ? 'wide' : ''}
      onCancel={(e) => {
        e.preventDefault()
        close()
      }}
      aria-label={title}
      onPointerDown={(e) => {
        if (e.target === ref.current) {
          const r = ref.current!.getBoundingClientRect()
          if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) close()
        }
      }}
    >
      <form
        onSubmit={(e) => {
          e.preventDefault()
          try {
            onSave?.()
          } catch (e) {
            setError((e as Error).message)
          }
        }}
        onChange={() => setError('')}
        onClick={(e) => {
          if (error && (e.target as Element).closest('button[type="button"]')) setError('')
        }}
      >
        <div className="modal-head">
          <h2>{title}</h2>
          <IconButton label="关闭" onClick={close}>
            <X />
          </IconButton>
        </div>
        <div className="modal-body">{children}</div>
        {error && (
          <div role="alert" className="error">
            {error}
          </div>
        )}
        {onSave && (
          <div className="modal-actions">
            <button className="text" type="button" onClick={close}>
              取消
            </button>
            <button className={'filled ' + (danger ? 'danger' : '')} type="submit">
              {submit}
            </button>
          </div>
        )}
      </form>
    </dialog>
  )
}

export function Pop({
  button,
  label,
  styleName = 'icon-button',
  children,
  align = 'right',
}: {
  button: React.ReactNode
  label: string
  styleName?: string
  children: React.ReactNode
  align?: 'right' | 'left'
}) {
  const [open, setOpen] = useState(false)
  const anchor = useRef<HTMLButtonElement>(null),
    menu = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    if (!open) return
    const r = anchor.current!.getBoundingClientRect(),
      m = menu.current!
    m.style.left =
      Math.max(
        8,
        Math.min(innerWidth - m.offsetWidth - 8, align === 'right' ? r.right - m.offsetWidth : r.left),
      ) + 'px'
    m.style.top =
      Math.max(8, r.bottom + 8 + m.offsetHeight <= innerHeight ? r.bottom + 6 : r.top - 6 - m.offsetHeight) +
      'px'
    m.querySelector<HTMLElement>('button:not(:disabled)')?.focus({ preventScroll: true })
  }, [open])
  useEffect(() => {
    if (!open) return
    const outside = (e: Event) => {
      if (!menu.current?.contains(e.target as Node) && !anchor.current?.contains(e.target as Node))
        setOpen(false)
    }
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        setOpen(false)
        anchor.current?.focus()
      }
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault()
        const list = Array.from(
          menu.current!.querySelectorAll('button:not(:disabled)'),
        ) as HTMLButtonElement[]
        list[
          (list.indexOf(document.activeElement as HTMLButtonElement) +
            (e.key === 'ArrowDown' ? 1 : -1) +
            list.length) %
            list.length
        ]?.focus()
      }
    }
    window.addEventListener('pointerdown', outside, true)
    document.addEventListener('focusin', outside)
    window.addEventListener('resize', outside)
    document.addEventListener('scroll', outside, true)
    window.addEventListener('keydown', key)
    return () => {
      window.removeEventListener('pointerdown', outside, true)
      document.removeEventListener('focusin', outside)
      window.removeEventListener('resize', outside)
      document.removeEventListener('scroll', outside, true)
      window.removeEventListener('keydown', key)
    }
  }, [open])
  return (
    <>
      <button
        type="button"
        aria-label={label}
        title={label}
        aria-expanded={open}
        ref={anchor}
        className={styleName}
        onClick={() => setOpen(!open)}
      >
        {button}
      </button>
      {open &&
        createPortal(
          <div
            ref={menu}
            role="group"
            aria-label={label}
            className="menu"
            onClick={(e) => {
              if ((e.target as HTMLElement).closest('button:not([data-keep])')) {
                setOpen(false)
                anchor.current?.focus({ preventScroll: true })
              }
            }}
          >
            {children}
          </div>,
          document.body,
        )}
    </>
  )
}
