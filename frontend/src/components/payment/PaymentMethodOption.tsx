import { Icon } from '../common/Icon'

interface Props {
  id: string
  name: string
  icon: string
  description: string
  enabled: boolean
  selected: boolean
  busy?: boolean
  group: string
  onSelect: () => void
}

export function PaymentMethodOption({ id, name, icon, description, enabled, selected, busy, group, onSelect }: Props) {
  return (
    <label className={`flex items-start gap-3 rounded-xl border p-4 transition ${!enabled ? 'cursor-not-allowed border-white/5 bg-white/[0.02]' : selected ? 'cursor-pointer border-luna-primary-hover bg-luna-primary-hover/5' : 'cursor-pointer border-white/10 hover:border-white/25'} ${busy ? 'opacity-60' : ''}`}>
      <input type="radio" name={group} value={id} disabled={busy || !enabled} checked={enabled && selected} onChange={onSelect} className="mt-1 accent-luna-primary-hover" />
      <Icon name={icon} className={enabled ? 'text-luna-primary-soft' : 'text-luna-muted'} />
      <span className="min-w-0 flex-1">
        <span className="flex flex-wrap items-center justify-between gap-2">
          <span className={`text-sm font-semibold ${enabled ? 'text-luna-text' : 'text-luna-muted'}`}>{name}</span>
          {!enabled && <span className="rounded-full border border-white/10 px-2 py-0.5 text-xs font-medium text-luna-muted">Coming soon</span>}
        </span>
        <span className="mt-1 block text-xs leading-relaxed text-luna-muted">{description}</span>
      </span>
    </label>
  )
}
