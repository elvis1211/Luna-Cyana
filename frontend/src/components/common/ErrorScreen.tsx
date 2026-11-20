// Khung dùng chung cho các trang lỗi (403, 404, 503): huy hiệu mã lỗi, biểu tượng, tiêu đề, mô tả và nút hành động.
import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { Icon } from './Icon'
import { LunaMark } from '../guest/LunaUi'

export interface ErrorAction {
  label: string
  icon?: string
  to?: string
  onClick?: () => void
  primary?: boolean
}

function ActionButton({ a }: { a: ErrorAction }) {
  const cls = a.primary
    ? 'nx-gold inline-flex min-h-12 items-center justify-center gap-2 px-6'
    : 'inline-flex min-h-12 items-center justify-center gap-2 rounded-lg border border-white/10 bg-luna-card px-6 text-sm font-semibold text-luna-text transition hover:border-luna-primary/40 hover:text-luna-primary'
  const body = (
    <>
      {a.icon && <Icon name={a.icon} className="text-lg" />}
      {a.label}
    </>
  )
  return a.to ? (
    <Link to={a.to} className={cls}>
      {body}
    </Link>
  ) : (
    <button type="button" onClick={a.onClick} className={cls}>
      {body}
    </button>
  )
}

export function ErrorScreen({
  code,
  label,
  icon,
  title,
  children,
  actions,
  extra,
}: {
  code: string
  label: string
  icon: string
  title: string
  children: ReactNode
  actions: ErrorAction[]
  extra?: ReactNode
}) {
  return (
    <section aria-labelledby="error-title" className="mx-auto flex w-full max-w-2xl flex-col items-center gap-6 px-4 py-16 text-center">
      <span aria-hidden className="grid size-14 place-items-center rounded-full border border-white/10 bg-luna-card text-luna-primary">
        <Icon name={icon} className="text-3xl" />
      </span>
      <p className="inline-flex items-center gap-2 rounded-md border border-white/10 bg-luna-surface px-3 py-1 font-mono text-xs uppercase tracking-[0.14em] text-luna-body">
        Mã lỗi {code} · {label}
      </p>
      <h1 id="error-title" className="font-serif text-4xl font-bold leading-tight text-luna-text sm:text-5xl">
        {title}
      </h1>
      <div className="max-w-xl text-base leading-7 text-luna-body">{children}</div>
      {extra}
      <div className="flex w-full flex-col justify-center gap-3 sm:w-auto sm:flex-row">
        {actions.map((a) => (
          <ActionButton key={a.label} a={a} />
        ))}
      </div>
    </section>
  )
}

/** Trang lỗi đứng riêng (ngoài layout chính): logo trên cùng, nội dung căn giữa màn hình */
export function ErrorShell({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col">
      <header className="flex h-20 items-center border-b border-white/5 px-6 lg:px-12">
        {/* Thẻ a thường: trang bảo trì được vẽ ngoài RouterProvider nên không dùng Link */}
        <a href="/" aria-label="Về trang chủ" className="flex items-center">
          <LunaMark />
        </a>
      </header>
      <main className="grid flex-1 place-items-center">{children}</main>
      <footer className="border-t border-white/5 px-6 py-5 text-center text-xs text-luna-muted">Cần hỗ trợ? Liên hệ bộ phận Chăm sóc khách hàng qua hotline +84 1800 8899.</footer>
    </div>
  )
}
