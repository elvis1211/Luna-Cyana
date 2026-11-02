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
    <label className={`flex items-start gap-3 rounded-xl border p-4 transition ${!enabled ? 'cursor-not-allowed border-white/5 bg-white/[0.02]' : selected ? 'cursor-pointer border-[#cf8f1f] bg-[#cf8f1f]/5' : 'cursor-pointer border-white/10 hover:border-white/25'} ${busy ? 'opacity-60' : ''}`}>
      <input type="radio" name={group} value={id} disabled={busy || !enabled} checked={enabled && selected} onChange={onSelect} className="mt-1 accent-[#cf8f1f]" />
      <Icon name={icon} className={enabled ? 'text-[#f6cf78]' : 'text-stone-500'} />
      <span className="min-w-0 flex-1">
        <span className="flex flex-wrap items-center justify-between gap-2">
          <span className={`text-sm font-semibold ${enabled ? 'text-stone-100' : 'text-stone-400'}`}>{name}</span>
          {!enabled && <span className="rounded-full border border-white/10 px-2 py-0.5 text-xs font-medium text-stone-400">Coming soon</span>}
        </span>
        <span className="mt-1 block text-xs leading-relaxed text-stone-400">{description}</span>
      </span>
    </label>
  )
}
