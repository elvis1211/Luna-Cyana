import { Icon } from '../common/Icon'

const KINDS: { key: string; label: string; icon: string; hint: string }[] = [
  { key: '', label: 'Tất cả', icon: 'apps', hint: 'Mọi phiên' },
  { key: 'premium', label: 'Premium', icon: 'workspace_premium', hint: 'Hàng lưu kho Luna Cyana, đã kiểm tra' },
  { key: 'online', label: 'Online', icon: 'storefront', hint: 'Người bán tự giữ hàng' },
]

/** Bộ chọn loại phiên trên trang Đấu giá (khách và Buyer) */
export function AuctionKindToggle({ value, onChange }: { value: string; onChange: (key: string) => void }) {
  return (
    <div role="group" aria-label="Loại phiên" className="flex flex-wrap gap-2">
      {KINDS.map((k) => {
        const on = value === k.key
        const premium = k.key === 'premium'
        return (
          <button key={k.key || 'all'} type="button" aria-pressed={on} onClick={() => onChange(k.key)} title={k.hint}
            className={`inline-flex items-center gap-1.5 rounded-full border px-4 py-1.5 text-xs font-semibold transition-colors ${
              on
                ? premium ? 'border-luna-warning bg-luna-warning text-luna-on-primary' : 'border-luna-primary bg-luna-primary text-luna-on-primary'
                : premium ? 'border-luna-warning/50 bg-luna-warning/10 text-luna-warning hover:bg-luna-warning/20' : 'border-luna-line bg-luna-card text-luna-body hover:text-luna-primary'
            }`}>
            <Icon name={k.icon} className="text-base" />{k.label}
            <span className={`hidden font-normal sm:inline ${on ? '' : 'text-luna-body'}`}>· {k.hint}</span>
          </button>
        )
      })}
    </div>
  )
}

/** Nhãn Premium dùng trên thẻ phiên, trang chi tiết và phòng đấu giá */
export function PremiumBadge({ size = 'sm' }: { size?: 'sm' | 'md' }) {
  return (
    <span className={`inline-flex items-center gap-1 rounded-full border border-luna-warning/60 bg-luna-surface/90 font-bold uppercase tracking-wider text-luna-warning ${
      size === 'md' ? 'px-3 py-1 text-[11px]' : 'px-2.5 py-0.5 text-[10px]'}`}>
      <Icon name="workspace_premium" className={size === 'md' ? 'text-sm!' : 'text-xs!'} />Premium · Lưu kho Luna Cyana
    </span>
  )
}
