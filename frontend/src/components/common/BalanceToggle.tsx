import { useBalanceHidden } from '../../hooks/useBalanceHidden'
import { Icon } from './Icon'

export function BalanceToggle({ className = '' }: { className?: string }) {
  const { hidden, toggle } = useBalanceHidden()
  const label = hidden ? 'Show balance' : 'Hide balance'
  return (
    <button
      type="button"
      onClick={toggle}
      aria-pressed={hidden}
      aria-label={label}
      title={label}
      className={`grid size-8 shrink-0 place-items-center rounded-full text-stone-400 transition hover:bg-white/5 hover:text-amber-300 focus-visible:outline focus-visible:outline-2 focus-visible:outline-amber-300/60 ${className}`}
    >
      <Icon name={hidden ? 'visibility_off' : 'visibility'} className="text-lg" />
    </button>
  )
}
