import { Link } from 'react-router-dom'
import { BRAND } from '../../utils/constants'

export function Logo({ className = '', subtitleClassName = 'text-stone-300' }: { className?: string; subtitleClassName?: string }) {
  return (
    <Link to="/" className={`flex flex-col ${className}`}>
      <span className="font-display text-xl font-medium uppercase leading-8 tracking-wide text-stone-200">
        {BRAND}
      </span>
      <span className={`text-xs font-semibold uppercase tracking-wider ${subtitleClassName}`}>
        FINE AUCTIONS • EST. 2026
      </span>
    </Link>
  )
}
