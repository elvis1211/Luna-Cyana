import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { BRAND } from '../../utils/constants'
import { Icon } from '../common/Icon'
import { Lantern } from '../common/Lantern'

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
 <div className="min-h-screen lg:flex lg:items-center lg:justify-center lg:p-10">
      <div className="grid w-full max-w-6xl overflow-hidden border border-amber-300/20 bg-stone-950/90 shadow-2xl lg:grid-cols-2">
        <aside className="relative hidden flex-col justify-between overflow-hidden p-10 lg:flex">
          <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_20%_0%,rgb(116_220_229/0.22),transparent_60%)]" />
          
          <div className="relative">
            <Link to="/" className="flex items-center gap-2.5 text-amber-300">
              <Lantern className="h-12 w-auto" />
              <span className="font-brush text-3xl leading-none">{BRAND}</span>
            </Link>
          </div>
          <div className="relative flex flex-col gap-4 py-16">
            <span className="nx-tag w-fit">
              {badge}
            </span>
            <h2 className="font-display text-5xl text-stone-100">{title}</h2>
            <p className="max-w-sm font-hand text-xl leading-snug text-stone-200">{body}</p>
          </div>
          <div className="relative flex items-center gap-2 border-t border-neutral-700/50 pt-6 text-xs font-semibold tracking-wider text-stone-300">
            <Icon name="shield" className="text-sm text-amber-300" />
            {footnote}
          </div>
        </aside>
        <main className="flex flex-col justify-center bg-stone-900/90 p-6 sm:p-12">
          <div className="mx-auto flex w-full max-w-md flex-col gap-6">{children}</div>
        </main>
      </div>
    </div>
  )
}
