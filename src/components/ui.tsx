/** 共用介面元件：提示訊息、確認對話框、彈出表單。 */

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import { createPortal } from 'react-dom'
import { uid } from '../lib/uid'

const FOCUSABLE =
  'button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [href], [tabindex]:not([tabindex="-1"])'

function keepFocusInside(container: HTMLElement | null, event: KeyboardEvent) {
  if (event.key !== 'Tab' || !container) return
  const items = Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE)).filter(
    (item) => item.offsetParent !== null,
  )
  if (items.length === 0) {
    event.preventDefault()
    container.focus()
    return
  }
  const first = items[0]
  const last = items[items.length - 1]
  if (event.shiftKey && document.activeElement === first) {
    event.preventDefault()
    last.focus()
  } else if (!event.shiftKey && document.activeElement === last) {
    event.preventDefault()
    first.focus()
  }
}

// ─────────────────────────── 儲存成功提示 ───────────────────────────

type ToastKind = 'ok' | 'error' | 'info'
interface ToastItem {
  id: string
  kind: ToastKind
  message: string
}

interface ToastApi {
  toast: (message: string, kind?: ToastKind) => void
}

const ToastContext = createContext<ToastApi | null>(null)

export function ToastProvider({ children }: { children: ReactNode }) {
  const [item, setItem] = useState<ToastItem | null>(null)
  const toast = useCallback((message: string, kind: ToastKind = 'ok') => {
    setItem({ id: uid('toast'), kind, message })
  }, [])

  useEffect(() => {
    if (!item) return
    const timer = window.setTimeout(() => setItem(null), item.kind === 'error' ? 5000 : 2800)
    return () => window.clearTimeout(timer)
  }, [item])

  const value = useMemo(() => ({ toast }), [toast])

  return (
    <ToastContext.Provider value={value}>
      {children}
      {createPortal(
        <div className="toast-wrap" role="status" aria-live="polite">
          {item && (
            <div key={item.id} className={`toast toast-${item.kind}`}>{item.message}</div>
          )}
        </div>,
        document.body,
      )}
    </ToastContext.Provider>
  )
}

export function useToast(): ToastApi {
  const ctx = useContext(ToastContext)
  if (!ctx) throw new Error('useToast 必須在 ToastProvider 內使用')
  return ctx
}

// ─────────────────────────── 確認對話框 ───────────────────────────

export interface ConfirmOptions {
  title: string
  message?: string
  confirmText?: string
  cancelText?: string
  danger?: boolean
}

type ConfirmApi = (options: ConfirmOptions) => Promise<boolean>

const ConfirmContext = createContext<ConfirmApi | null>(null)

export function ConfirmProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<{ options: ConfirmOptions; resolve: (v: boolean) => void } | null>(null)
  const dialogRef = useRef<HTMLDivElement>(null)
  const confirmPending = useRef(false)

  const confirm = useCallback<ConfirmApi>((options) => {
    return new Promise<boolean>((resolve) => {
      if (confirmPending.current) {
        resolve(false)
        return
      }
      confirmPending.current = true
      setState({ options, resolve })
    })
  }, [])

  const close = useCallback(
    (value: boolean) => {
      state?.resolve(value)
      confirmPending.current = false
      setState(null)
    },
    [state],
  )

  useEffect(() => {
    if (!state) return
    const previousFocus = document.activeElement as HTMLElement | null
    const backgrounds = [document.getElementById('root'), document.querySelector<HTMLElement>('.sheet-backdrop')].filter(
      (item): item is HTMLElement => Boolean(item),
    )
    const backgroundStates = backgrounds.map((item) => ({
      item,
      inert: item.inert,
      ariaHidden: item.getAttribute('aria-hidden'),
    }))
    for (const item of backgrounds) {
      item.inert = true
      item.setAttribute('aria-hidden', 'true')
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close(false)
      else keepFocusInside(dialogRef.current, e)
    }
    window.addEventListener('keydown', onKey)
    window.requestAnimationFrame(() => dialogRef.current?.querySelector<HTMLElement>(state.options.danger ? 'button:last-child' : 'button')?.focus())
    return () => {
      window.removeEventListener('keydown', onKey)
      for (const previous of backgroundStates) {
        previous.item.inert = previous.inert
        if (previous.ariaHidden === null) previous.item.removeAttribute('aria-hidden')
        else previous.item.setAttribute('aria-hidden', previous.ariaHidden)
      }
      previousFocus?.focus()
    }
  }, [state, close])

  return (
    <ConfirmContext.Provider value={confirm}>
      {children}
      {state &&
        createPortal(
        <div className="dialog-backdrop" onClick={() => close(false)}>
          <div
            ref={dialogRef}
            className="dialog"
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="dialog-title"
            tabIndex={-1}
            onClick={(e) => e.stopPropagation()}
          >
            <h2 id="dialog-title">
              {state.options.title}
            </h2>
            {state.options.message && <p>{state.options.message}</p>}
            <div className="dialog-actions">
              <button
                type="button"
                className={`btn ${state.options.danger ? 'btn-danger' : 'btn-primary'}`}
                onClick={() => close(true)}
              >
                {state.options.confirmText ?? '確定'}
              </button>
              <button type="button" className="btn btn-secondary" onClick={() => close(false)}>
                {state.options.cancelText ?? '取消'}
              </button>
            </div>
          </div>
        </div>,
        document.body,
      )}
    </ConfirmContext.Provider>
  )
}

export function useConfirm(): ConfirmApi {
  const ctx = useContext(ConfirmContext)
  if (!ctx) throw new Error('useConfirm 必須在 ConfirmProvider 內使用')
  return ctx
}

// ─────────────────────────── 彈出面板 ───────────────────────────

export interface SheetProps {
  open: boolean
  title: string
  onClose: () => void
  children: ReactNode
  footer?: ReactNode
}

export function Sheet({ open, title, onClose, children, footer }: SheetProps) {
  const bodyRef = useRef<HTMLDivElement>(null)
  const sheetRef = useRef<HTMLDivElement>(null)
  const onCloseRef = useRef(onClose)

  useEffect(() => {
    onCloseRef.current = onClose
  }, [onClose])

  useEffect(() => {
    if (!open) return
    const previousFocus = document.activeElement as HTMLElement | null
    const appRoot = document.getElementById('root')
    const previousRootInert = appRoot?.inert ?? false
    const previousRootAriaHidden = appRoot?.getAttribute('aria-hidden') ?? null
    if (appRoot) {
      appRoot.inert = true
      appRoot.setAttribute('aria-hidden', 'true')
    }
    const onKey = (e: KeyboardEvent) => {
      // 確認對話框位於面板之上時，只讓最上層對話框處理鍵盤。
      if (document.querySelector('.dialog-backdrop')) return
      if (e.key === 'Escape') onCloseRef.current()
      else keepFocusInside(sheetRef.current, e)
    }
    window.addEventListener('keydown', onKey)
    // 開啟時鎖住底層捲動，避免長輩滑到後面的頁面
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    bodyRef.current?.scrollTo(0, 0)
    window.requestAnimationFrame(() => sheetRef.current?.querySelector<HTMLElement>('.sheet-close')?.focus())
    return () => {
      window.removeEventListener('keydown', onKey)
      document.body.style.overflow = prev
      if (appRoot) {
        appRoot.inert = previousRootInert
        if (previousRootAriaHidden === null) appRoot.removeAttribute('aria-hidden')
        else appRoot.setAttribute('aria-hidden', previousRootAriaHidden)
      }
      previousFocus?.focus()
    }
  }, [open])

  if (!open) return null

  return createPortal(
    <div className="sheet-backdrop" onClick={onClose}>
      <div
        ref={sheetRef}
        className="sheet"
        role="dialog"
        aria-modal="true"
        aria-label={title}
        tabIndex={-1}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sheet-header">
          <h2 className="sh-title">{title}</h2>
          <button type="button" className="sheet-close" onClick={onClose} aria-label="關閉">
            關閉
          </button>
        </div>
        <div className="sheet-body" ref={bodyRef}>
          {children}
        </div>
        {footer && <div className="sheet-footer">{footer}</div>}
      </div>
    </div>,
    document.body,
  )
}

// ─────────────────────────── 提示區塊 ───────────────────────────

export function Notice({
  kind = 'info',
  children,
}: {
  kind?: 'warn' | 'info' | 'ok' | 'plain'
  children: ReactNode
}) {
  return (
    <div className={`notice notice-${kind}`}>
      <span>{children}</span>
    </div>
  )
}

// ─────────────────────────── 卡片 ───────────────────────────

export function Card({
  title,
  children,
  action,
}: {
  title?: string
  children: ReactNode
  action?: ReactNode
}) {
  return (
    <section className="card">
      {title && (
        <h2 className="card-title">
          <span style={{ flex: 1 }}>{title}</span>
          {action}
        </h2>
      )}
      {children}
    </section>
  )
}
