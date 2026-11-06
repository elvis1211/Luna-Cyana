import { cartClass } from '../../utils/cartStyles'
import { Icon } from '../common/Icon'
import { useCountdown } from '../../hooks/useCountdown'
import type { CartItem } from '../../types/cart'

export function CartItemRow({ item, busy, onSelect, onRemove }: {
  item: CartItem; busy: boolean; onSelect: () => void; onRemove: () => void;
}) {
  const time = useCountdown(item.deadline?.expires_at)
  const unavailable = item.item_status !== 'AVAILABLE' || time?.done
  const money = (n: number) => `${n.toLocaleString('en-US')} ₫`
  return <article className={cartClass(`cart-item ${unavailable ? 'cart-item-unavailable' : ''}`)}>
    <div className={cartClass('cart-item-main')}>
      <input aria-label={`Select ${item.product_name}`} type="checkbox" checked={!unavailable && item.is_selected} disabled={busy || !!unavailable} onChange={onSelect} />
      <img className={cartClass('cart-product-image')} src={item.image_url} alt={item.product_name} />
      <div className={cartClass('cart-item-info')}>
        <h2>{item.product_name}</h2>
        <p className={cartClass('cart-mono cart-muted')}>PRODUCT_ID: <span>#{item.product_id}</span></p>
        <p className={cartClass('cart-muted')}>{item.warehouse_name} · {item.product_condition}</p>
        <div className="flex flex-wrap items-center gap-x-1.5 gap-y-1 text-xs text-stone-400">
          <Icon name="schedule" className="text-[15px] text-[var(--cart-secondary)]" />
          <span>{item.deadline?.type === 'ESCROW_DEPOSIT_LOCK' ? 'Escrow Deposit Lock Deadline:' : 'Payment Clearance Deadline:'}</span>
          <strong className={`font-normal ${unavailable ? 'text-stone-400' : 'text-[var(--cart-secondary)]'}`}>
            {time && !time.done ? `${String(time.h).padStart(2, '0')}h : ${String(time.m).padStart(2, '0')}m : ${String(time.s).padStart(2, '0')}s remaining` : '00:00:00 — Session Expired'}
          </strong>
        </div>
        <div className={cartClass('cart-item-controls')}><span className={cartClass('cart-lot')}>{unavailable ? 'DEPLETED / EXPIRED' : `LOT ${item.lot_number}`}</span>
          <button type="button" aria-label={`Remove ${item.product_name} from cart`} disabled={busy} onClick={onRemove}
            className="inline-flex items-center gap-1 text-xs text-red-300 underline-offset-2 hover:underline disabled:opacity-40">
            <Icon name="delete" className="text-[16px]" />Remove</button>
        </div>
        {unavailable && <p className="mt-2 text-xs text-amber-200">{item.item_status === 'EXPIRED' || time?.done ? 'This lot has expired and cannot be selected. It will be removed from your cart 24 hours after its payment deadline.' : 'This lot is unavailable and cannot be selected.'}</p>}
      </div>
      <div className={cartClass('cart-line-total')}><strong>{money(item.line_total)}</strong><span className={cartClass('cart-mono cart-muted')}>SUBTOTAL</span></div>
    </div>
  </article>
}






