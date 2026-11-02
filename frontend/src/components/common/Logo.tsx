import { Link } from 'react-router-dom'
import { BRAND } from '../../utils/constants'
import { Lantern } from './Lantern'

export function Logo({ className = '', subtitleClassName = 'text-stone-300' }: { className?: string; subtitleClassName?: string }) {
  return (
    <Link to="/" className={`group flex items-center gap-2.5 ${className}`}>
      <Lantern className="h-11 w-auto shrink-0 text-amber-300 transition-colors group-hover:text-amber-200" />
      <span className="flex flex-col">
        <span className="font-brush text-[1.75rem] leading-none text-amber-300 transition-colors group-hover:text-amber-200">
          {BRAND}
        </span>
        <span className={`hidden font-hand text-sm leading-tight lg:block ${subtitleClassName}`}>
          Fine Auctions • Est. 2026
        </span>
      </span>
    </Link>
  )
}
