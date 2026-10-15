import { Icon } from '../common/Icon'
import { useCountdown } from '../../hooks/useCountdown'
import type { CartItem } from '../../types/cart'

export function CartItemRow({ item, busy, onSelect, onRemove, onNotify }: {
  item: CartItem; busy: boolean; onSelect: () => void; onRemove: () => void; onNotify: () => void
}) {
  const time = useCountdown(item.deadline?.expires_at)
  const unavailable = item.item_status !== 'AVAILABLE' || time?.done
  const money = (n: number) => `${n.toLocaleString('en-US')} ₫`
  return <article className={`cart-item ${unavailable ? 'cart-item-unavailable' : ''}`}>
    <div className="cart-item-main">
      <input aria-label={`Select ${item.product_name}`} type="checkbox" checked={item.is_selected} disabled={busy} onChange={onSelect} />
      <img className="cart-product-image" src={item.image_url} alt={item.product_name} />
      <div className="cart-item-info">
        <h2>{item.product_name}</h2>
        <p className="cart-mono cart-muted">PRODUCT_ID: <span>#{item.product_id}</span></p>
        <p className="cart-muted">{item.warehouse_name} · {item.product_condition}</p>
        <div className="cart-unit-price">{money(item.unit_price)}</div>
        <div className="cart-item-controls"><span className="cart-lot">{unavailable ? 'DEPLETED / EXPIRED' : `LOT ${item.lot_number}`}</span>
        </div>
      </div>
      <div className="cart-line-total"><button className="cart-icon-button" aria-label={`Remove ${item.product_name}`} disabled={busy} onClick={onRemove}><Icon name="delete" /></button><strong>{money(item.line_total)}</strong><span className="cart-mono cart-muted">SUBTOTAL</span></div>
    </div>
    <div className={`cart-deadline ${unavailable ? 'expired' : ''}`}>
      <span><Icon name="schedule" /> {item.deadline?.type === 'ESCROW_DEPOSIT_LOCK' ? 'Escrow Deposit Lock Deadline:' : 'Payment Clearance Deadline:'} <strong>{time && !time.done ? `${String(time.h).padStart(2, '0')}h : ${String(time.m).padStart(2, '0')}m : ${String(time.s).padStart(2, '0')}s remaining` : '00:00:00 — Session Expired'}</strong></span>
      {unavailable ? <button disabled={busy} onClick={onNotify}>NOTIFY NEXT ALLOCATION</button> : <small className="cart-mono">ERD Lot Ref #{item.lot_number}</small>}
    </div>
  </article>
}




