import { Icon } from '../common/Icon'
import { useCountdown } from '../../hooks/useCountdown'
import type { CartItem } from '../../types/cart'

import { paymentMoney } from '../../utils/paymentFormat'

export function PaymentLot({ item }: { item: CartItem }) {
  const countdown = useCountdown(item.deadline?.expires_at)
  const urgent = countdown && (countdown.done || countdown.h < 1)
  return <article className="rounded-xl border border-white/10 bg-neutral-950/40 p-4">
    <div className="flex flex-wrap items-start gap-4">
      <img src={item.image_url} alt={item.product_name} className="h-16 w-16 shrink-0 rounded-lg sm:h-20 sm:w-20 bg-neutral-950 object-cover" />
      <div className="min-w-0 flex-1">
        <p className="text-[10px] font-semibold uppercase tracking-widest text-[#E5C365]">{item.warehouse_name} · Lot {item.lot_number}</p>
        <h3 className="mt-1 font-display text-lg leading-snug text-stone-100">{item.product_name}</h3>
        <p className="mt-2 text-xs text-stone-400">{item.product_condition} · Quantity 1</p>
      </div>
      <div className={`flex basis-full items-center justify-center gap-1.5 rounded-full sm:basis-auto px-3 py-1.5 text-xs tabular-nums ${urgent ? 'bg-red-400/10 text-red-300' : 'bg-[#D4AF37]/10 text-[#E5C365]'}`}>
        <Icon name="schedule" className="text-base" />
        {countdown ? countdown.done ? 'Expired' : `${String(countdown.h).padStart(2, '0')}:${String(countdown.m).padStart(2, '0')}:${String(countdown.s).padStart(2, '0')}` : 'No deadline'}
      </div>
    </div>
    <div className="mt-4 flex items-center justify-between border-t border-white/5 pt-3 text-xs"><span className="text-stone-400">Winning lot price</span><strong className="text-sm text-[#E5C365]">{paymentMoney(item.line_total)}</strong></div>
  </article>
}


