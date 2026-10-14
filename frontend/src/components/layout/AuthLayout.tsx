import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { BRAND } from '../../utils/constants'
import { Icon } from '../common/Icon'

/** Khung 2 cột dùng cho Login / Register / OTP / Forgot password. */
export function AuthLayout({
  badge,
  title,
  body,
  footnote,
  children,
}: {
  badge: string
  title: ReactNode
  body: string
  footnote: string
  children: ReactNode
}) {
  return (
    <div className="min-h-screen bg-neutral-900 lg:flex lg:items-center lg:justify-center lg:p-10">
      <div className="grid w-full max-w-6xl overflow-hidden bg-stone-950 shadow-2xl lg:grid-cols-2 lg:rounded-lg">
        <aside className="relative hidden flex-col justify-between overflow-hidden p-10 lg:flex">
          <div className="absolute inset-0 bg-linear-to-br from-amber-300/15 via-stone-950 to-stone-950" />
          <div className="absolute -left-24 -top-24 size-96 rounded-full bg-amber-300/10 blur-3xl" />
          <div className="relative">
            <Link to="/" className="font-display text-xl font-medium uppercase tracking-widest text-amber-300">
              {BRAND}
            </Link>
            <div className="mt-2 h-0.5 w-10 bg-amber-300" />
          </div>
          <div className="relative flex flex-col gap-4 py-16">
            <span className="w-fit rounded-xs bg-amber-300/10 px-2.5 py-1 text-xs font-semibold uppercase tracking-wide text-amber-300">
              {badge}
            </span>
            <h2 className="font-display text-4xl font-normal leading-[1.25] text-stone-200">{title}</h2>
            <p className="max-w-sm text-base leading-6 text-stone-300">{body}</p>
          </div>
          <div className="relative flex items-center gap-2 border-t border-neutral-700/50 pt-6 text-xs font-semibold tracking-wider text-stone-300">
            <Icon name="shield" className="text-sm text-amber-300" />
            {footnote}
          </div>
        </aside>
        <main className="flex flex-col justify-center bg-stone-900 p-6 sm:p-12">
          <div className="mx-auto flex w-full max-w-md flex-col gap-6">{children}</div>
        </main>
      </div>
    </div>
  )
}
