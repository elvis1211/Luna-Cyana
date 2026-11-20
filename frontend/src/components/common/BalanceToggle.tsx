import { useBalanceHidden } from '../../hooks/useBalanceHidden'
import { Icon } from './Icon'

export function BalanceToggle({ className = '' }: { className?: string }) {
  const { hidden, toggle } = useBalanceHidden()
  const label = hidden ? 'Hiện số dư' : 'Ẩn số dư'
  return (
    <button
      type="button"
      onClick={toggle}
      aria-pressed={hidden}
      aria-label={label}
      title={label}
      className={`grid size-8 shrink-0 place-items-center rounded-full text-luna-muted transition hover:bg-white/5 hover:text-luna-primary focus-visible:outline focus-visible:outline-2 focus-visible:outline-luna-primary/60 ${className}`}
    >
      <Icon name={hidden ? 'visibility_off' : 'visibility'} className="text-lg" />
    </button>
  )
}
