import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { BuyerLayout } from '../../components/buyer/BuyerLayout'
import { Banner, PageHeader, Pill } from '../../components/buyer/BuyerUi'
import { btnGhost, btnPrimary, relativeDay } from '../../components/buyer/buyerStyles'
import { loadCart, notifyCartChanged, payable, syncWonLots } from '../../components/buyer/cart/cartData'
import { Dialog, Ledger } from '../../components/buyer/room/RoomDialogs'
import { FallbackImg } from '../../components/guest/LunaCards'
import { EmptyBlock } from '../../components/guest/LunaUi'
import { money } from '../../components/guest/lunaFormat'
import { Icon } from '../../components/common/Icon'
import { useCountdown } from '../../hooks/useCountdown'
import { useNow } from '../../hooks/useNow'
import { cartService } from '../../services/cartService'
import { getErrorMessage } from '../../services/apiError'
import { startCheckout } from '../../services/paymentService'
import { pad2 } from '../../utils/format'
import type { Cart, CartItem } from '../../types/cart'

type Removal = { kind: 'one'; item: CartItem } | { kind: 'selected' }

/**
 * Giỏ lô đấu giá: các lô đấu giá đã thắng đang chờ thanh toán. Chọn nhiều lô rồi thanh toán một lần
 * (một phí giao, một lần trả qua ví / VNPAY). Bỏ một lô còn hạn khỏi giỏ = từ chối thanh toán, mất cọc.
 */
export function BuyerCartPage() {
  return (
    <BuyerLayout title="Giỏ lô đấu giá">
      <CartView />
    </BuyerLayout>
  )
}

function CartView() {
  const navigate = useNavigate()
  const [cart, setCart] = useState<Cart | null>(null)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [removal, setRemoval] = useState<Removal | null>(null)
  const lock = useRef(false)
  const now = useNow(5000)

  const reload = useCallback(async () => {
    const next = await loadCart()
    setCart(next)
    notifyCartChanged(next.total_items)
    return next
  }, [])

  // Lần đầu: tải giỏ, bổ sung lô thắng còn thiếu rồi tải lại
  useEffect(() => {
    let alive = true
    ;(async () => {
      const first = await loadCart()
      if (!alive) return
      setCart(first)
      if (await syncWonLots(first).catch(() => false)) {
        const next = await loadCart()
        if (alive) setCart(next)
        notifyCartChanged(next.total_items)
      } else notifyCartChanged(first.total_items)
    })()
      .catch((e) => alive && setError(getErrorMessage(e)))
      .finally(() => alive && setLoading(false))
    return () => { alive = false }
  }, [])

  async function run(action: () => Promise<void>) {
    if (lock.current) return
    lock.current = true
    setBusy(true)
    setError('')
    try { await action() } catch (e) {
      setError(getErrorMessage(e))
      void reload().catch(() => undefined) // giỏ có thể đã đổi, đồng bộ lại lặng lẽ
    } finally {
      lock.current = false
      setBusy(false)
    }
  }

  const select = (selected: boolean, ids?: string[]) => run(async () => { await cartService.select(selected, ids); await reload() })

  const remove = (r: Removal) => run(async () => {
    setNotice('')
    const result = r.kind === 'one' ? await cartService.remove(r.item.cart_product_id) : await cartService.removeSelected()
    await reload()
    setNotice(result.forfeited_amount > 0 ? `Đã bỏ ${result.removed_count} lô khỏi giỏ. Tiền cọc ${money(result.forfeited_amount)} bị giữ lại theo quy định.` : `Đã bỏ ${result.removed_count} lô khỏi giỏ.`)
  }).finally(() => setRemoval(null))

  const checkout = () => run(async () => {
    const s = await startCheckout()
    navigate(s.status === 'pending' || s.status === 'paid' ? '/buyer/payment' : '/buyer/cart/thanh-toan')
  })

  if (loading) return <div className="h-96 rounded-luna bg-luna-elevated/50 motion-safe:animate-pulse" aria-busy="true" />

  const header = (
    <PageHeader
      trail={['Tài khoản người mua', 'Giỏ lô đấu giá']}
      title="Giỏ lô đấu giá"
      text="Các lô bạn đã thắng đang chờ thanh toán. Chọn nhiều lô để thanh toán và giao hàng một lần."
      aside={<Link to="/buyer/orders" className={btnGhost}><Icon name="local_mall" className="text-base" />Đơn đấu giá</Link>}
    />
  )

  if (!cart) {
    return (
      <div className="flex flex-col gap-6">
        {header}
        <EmptyBlock icon="cloud_off" title="Chưa tải được giỏ lô đấu giá" text={error || 'Vui lòng thử lại sau.'}>
          <button type="button" onClick={() => window.location.reload()} className={btnPrimary}>Tải lại</button>
        </EmptyBlock>
      </div>
    )
  }

  const items = cart.items
  const hours = cart.payment_window_hours ?? 24
  const selectable = items.filter((i) => payable(i, now))
  const selected = selectable.filter((i) => i.is_selected)
  const allSelected = selectable.length > 0 && selected.length === selectable.length
  const wonRemoval = removal?.kind === 'selected' || (removal?.kind === 'one' && payable(removal.item, now))
  const removeCount = removal?.kind === 'selected' ? selected.length : 1

  return (
    <div className="flex flex-col gap-6 pb-24 lg:pb-0">
      {header}
      {error && <Banner tone="alert" icon="error">{error}</Banner>}
      {notice && <Banner tone="ok" icon="check_circle" action={<button type="button" onClick={() => setNotice('')} className={btnGhost}>Đóng</button>}>{notice}</Banner>}

      {!items.length ? (
        <EmptyBlock icon="shopping_bag" title="Giỏ lô đấu giá đang trống" text={`Lô bạn thắng đấu giá sẽ tự vào giỏ để thanh toán trong ${hours} giờ.`}>
          <Link to="/buyer/auctions" className={btnPrimary}>Xem phiên đấu giá</Link>
        </EmptyBlock>
      ) : (
        <div className="grid items-start gap-6 lg:grid-cols-12">
          <section aria-label="Lô trong giỏ" className="flex min-w-0 flex-col gap-3 lg:col-span-8">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-luna-sm border border-luna-line bg-luna-card/80 px-4 py-3">
              <label className="flex cursor-pointer items-center gap-3 text-sm text-luna-text">
                <input type="checkbox" checked={allSelected} disabled={busy || !selectable.length} onChange={() => void select(!allSelected)} className="size-4 accent-luna-primary" />
                Chọn tất cả lô còn hạn ({selectable.length})
              </label>
              <button type="button" disabled={busy || !selected.length} onClick={() => setRemoval({ kind: 'selected' })} className="flex items-center gap-1 text-sm text-luna-danger hover:underline disabled:opacity-40">
                <Icon name="delete" className="text-base" />Bỏ lô đã chọn ({selected.length})
              </button>
            </div>
            {items.map((item) => (
              <CartRow key={item.cart_product_id} item={item} busy={busy} onSelect={() => void select(!item.is_selected, [item.cart_product_id])} onRemove={() => setRemoval({ kind: 'one', item })} />
            ))}
          </section>

          <aside className="flex flex-col gap-5 lg:sticky lg:top-24 lg:col-span-4">
            <section className="rounded-luna border border-luna-line bg-luna-elevated/50 p-5 shadow-[0_12px_32px_-8px_rgb(1_10_17/0.65)]">
              <div className="mb-4 flex items-center justify-between">
                <h2 className="text-base font-semibold text-luna-text">Tóm tắt</h2>
                <span className="text-xs text-luna-body"><span className="luna-num text-luna-text">{selected.length}</span> lô đã chọn</span>
              </div>
              <Ledger
                rows={[
                  { label: 'Tổng giá gõ búa', value: money(cart.summary.subtotal) },
                  { label: 'Thuế VAT', value: money(cart.summary.tax_amount) },
                  { label: 'Tạm tính', value: money(cart.summary.total_amount), tone: 'text-luna-primary', strong: true },
                ]}
              />
              <p className="mt-3 text-xs leading-relaxed text-luna-body">Tiền cọc đã khoá được cấn trừ và phí giao GHN được tính ở bước thanh toán.</p>
              <button type="button" onClick={() => void checkout()} disabled={busy || !selected.length} className={`${btnPrimary} mt-4 w-full !py-3`}>
                {busy ? <Icon name="progress_activity" className="animate-spin text-lg" /> : <Icon name="lock" className="text-lg" />}
                {selected.length ? `Thanh toán ${selected.length} lô` : 'Chọn lô để thanh toán'}
              </button>
            </section>
            <section className="rounded-luna border border-luna-primary/30 bg-luna-primary/10 p-5 text-sm leading-relaxed text-luna-body">
              <h3 className="mb-1 flex items-center gap-2 font-semibold text-luna-primary-soft"><Icon name="schedule" className="text-lg" />Hạn thanh toán {hours} giờ</h3>
              Mỗi lô phải thanh toán trong {hours} giờ kể từ lúc phiên kết thúc (lô chờ người bán bổ sung thông tin thì tính từ lúc thông tin đầy đủ). Quá hạn hoặc bỏ lô khỏi giỏ, tiền cọc bị giữ lại và tài khoản bị trừ điểm uy tín.
            </section>
          </aside>

          {/* Thanh thanh toán dính đáy (mobile) */}
          <div className="fixed inset-x-0 bottom-0 z-30 flex items-center justify-between gap-3 border-t border-luna-line bg-luna-card/95 px-4 py-3 backdrop-blur lg:hidden">
            <div>
              <p className="text-[11px] text-luna-body"><span className="luna-num">{selected.length}</span> lô · tạm tính</p>
              <p className="luna-num text-lg font-bold text-luna-primary">{money(cart.summary.total_amount)}</p>
            </div>
            <button type="button" onClick={() => void checkout()} disabled={busy || !selected.length} className={btnPrimary}>Thanh toán<Icon name="arrow_forward" className="text-base" /></button>
          </div>
        </div>
      )}

      {removal && (
        <Dialog onClose={() => setRemoval(null)} busy={busy} labelledBy="cart-remove-title" tone={wonRemoval ? 'alert' : 'cyan'}>
          <div className="flex items-start gap-3">
            <span className={`grid size-11 shrink-0 place-items-center rounded-full ${wonRemoval ? 'bg-luna-danger/15 text-luna-danger' : 'bg-luna-primary/15 text-luna-primary'}`}><Icon name={wonRemoval ? 'warning' : 'delete'} className="text-2xl" /></span>
            <div>
              <h2 id="cart-remove-title" className="text-lg font-semibold text-luna-text">{wonRemoval ? 'Từ chối thanh toán?' : 'Bỏ lô khỏi giỏ?'}</h2>
              <p className="mt-2 text-sm leading-relaxed text-luna-body">
                {wonRemoval
                  ? <>Đây là {removeCount > 1 ? <><span className="luna-num">{removeCount}</span> lô</> : 'lô'} bạn đã thắng. Bỏ khỏi giỏ nghĩa là bạn <strong className="text-luna-text">không thanh toán</strong>: tiền cọc bị giữ lại, tài khoản bị trừ điểm uy tín và lô không thể thêm lại.</>
                  : 'Lô này đã hết hạn hoặc không còn khả dụng, bỏ khỏi giỏ không mất thêm tiền.'}
              </p>
            </div>
          </div>
          <div className="mt-6 flex justify-end gap-2">
            <button type="button" onClick={() => setRemoval(null)} disabled={busy} className={btnGhost}>Giữ lại</button>
            <button type="button" onClick={() => void remove(removal)} disabled={busy}
              className={wonRemoval ? 'inline-flex items-center gap-2 rounded-luna-sm bg-luna-danger px-5 py-2.5 text-sm font-semibold text-luna-on-primary transition hover:brightness-110 disabled:opacity-50' : btnPrimary}>
              {busy ? 'Đang xử lý…' : wonRemoval ? 'Bỏ và mất cọc' : 'Bỏ khỏi giỏ'}
            </button>
          </div>
        </Dialog>
      )}
    </div>
  )
}

function CartRow({ item, busy, onSelect, onRemove }: { item: CartItem; busy: boolean; onSelect: () => void; onRemove: () => void }) {
  const left = useCountdown(item.deadline?.expires_at ?? undefined)
  const ok = item.item_status === 'AVAILABLE' && !left?.done
  const urgent = ok && !!left && left.h < 2
  // Đang chờ kết quả VNPay: hiện trong giỏ, không chọn hay bỏ được cho tới khi giao dịch thành công/thất bại
  const pending = item.item_status === 'PAYMENT_PENDING'
  const awaitingSeller = item.item_status === 'AWAITING_SELLER'
  // Bấm ảnh hoặc tên để xem chi tiết lô (ảnh, mô tả, lịch sử đặt giá, kết quả phiên); lot_number là mã số phiên
  const detailHref = item.lot_number ? `/auction/${encodeURIComponent(`AUC-${item.lot_number.padStart(3, '0')}`)}` : null
  return (
    <article className={`flex gap-4 rounded-luna border p-4 transition-colors ${ok ? (item.is_selected ? 'border-luna-primary/40 bg-luna-elevated/60' : 'border-luna-line bg-luna-elevated/40') : 'border-luna-line bg-luna-card/60 opacity-75'}`}>
      <input type="checkbox" aria-label={`Chọn ${item.product_name}`} checked={ok && item.is_selected} disabled={busy || !ok} onChange={onSelect} className="mt-9 size-4 shrink-0 accent-luna-primary" />
      {detailHref ? (
        <Link to={detailHref} aria-label={`Xem chi tiết ${item.product_name}`} className="group size-20 shrink-0 overflow-hidden rounded-luna-sm bg-luna-elevated sm:size-24">
          <FallbackImg src={item.image_url} categoryName="" alt="" className="transition-transform duration-300 group-hover:scale-105" />
        </Link>
      ) : (
        <div className="size-20 shrink-0 overflow-hidden rounded-luna-sm bg-luna-elevated sm:size-24">
          <FallbackImg src={item.image_url} categoryName="" alt="" />
        </div>
      )}
      <div className="flex min-w-0 flex-1 flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <p className="luna-num text-xs text-luna-body">Lô #{item.lot_number || item.product_id}{item.warehouse_name ? ` • ${item.warehouse_name}` : ''}</p>
          <h3 className="mt-0.5 line-clamp-2 font-semibold text-luna-text">
            {detailHref ? <Link to={detailHref} className="hover:text-luna-primary hover:underline">{item.product_name}</Link> : item.product_name}
          </h3>
          <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
            {ok ? (
              <span className={`flex items-center gap-1 ${urgent ? 'text-luna-danger' : 'text-luna-primary-soft'}`}>
                <Icon name="hourglass_top" className="text-sm" />
                Còn <span className="luna-num font-semibold">{left ? `${pad2(left.h)}:${pad2(left.m)}:${pad2(left.s)}` : '—'}</span>
                {item.deadline?.expires_at && <span className="text-luna-body">· hạn {relativeDay(item.deadline.expires_at, true)}</span>}
              </span>
            ) : awaitingSeller ? (
              <Pill tone="warn" icon="pending" dot>Chờ người bán bổ sung thông tin · chưa tính giờ thanh toán</Pill>
            ) : pending ? (
              <Pill tone="warn" icon="hourglass_top" dot>Đang chờ thanh toán VNPay</Pill>
            ) : (
              <Pill tone={item.item_status === 'EXPIRED' || left?.done ? 'alert' : 'mute'}>{item.item_status === 'EXPIRED' || left?.done ? 'Quá hạn thanh toán' : 'Không còn khả dụng'}</Pill>
            )}
          </div>
        </div>
        <div className="flex shrink-0 items-center justify-between gap-4 sm:flex-col sm:items-end">
          <p className="luna-num text-lg font-bold text-luna-text">{money(item.line_total)}</p>
          <button type="button" onClick={onRemove} disabled={busy || pending} title={pending ? 'Lô đang được thanh toán, không thể bỏ khỏi giỏ' : undefined} aria-label={`Bỏ ${item.product_name} khỏi giỏ`} className="flex items-center gap-1 text-xs text-luna-body hover:text-luna-danger disabled:opacity-40">
            <Icon name="delete" className="text-base" /><span className="hidden whitespace-nowrap sm:inline">Bỏ khỏi giỏ</span>
          </button>
        </div>
      </div>
    </article>
  )
}
