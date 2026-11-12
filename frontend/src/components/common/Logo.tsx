import { Link } from 'react-router-dom'
import { BRAND } from '../../utils/constants'

/** Logo BLUEMOON: chấm sáng cyan + chữ Playfair Display. */
export function Logo({ className = '', subtitleClassName = 'text-stone-400' }: { className?: string; subtitleClassName?: string }) {
  return (
    <Link to="/" className={`group flex items-center gap-2.5 ${className}`}>
      <span
        aria-hidden="true"
        className="nx-lantern-glow size-2.5 shrink-0 rounded-full bg-amber-300 shadow-[0_0_12px_2px_rgb(116_220_229/0.55)]"
      />
      <span className="flex flex-col">
        <span className="font-display text-[1.375rem] font-bold uppercase leading-none tracking-[0.04em] text-white transition-colors group-hover:text-amber-200">
          {BRAND}
        </span>
        <span className={`hidden text-[0.6875rem] leading-tight lg:block ${subtitleClassName}`}>
          Đấu giá xa xỉ • Est. 2026
        </span>
      </span>
    </Link>
  )
}
