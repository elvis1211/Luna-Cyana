import { useEffect, useState } from 'react'
import { ApiError, getErrorMessage } from '../../../services/apiError'
import { autoBidService } from '../../../services/autoBidService'
import { money } from '../../guest/lunaFormat'
import { Icon } from '../../common/Icon'
import { btnPrimary } from '../buyerStyles'
import { HIGH_BID_CONFIRM_STATUS, needsHighBidConfirm } from '../../../utils/highBid'
import { HighAmountDialog } from './RoomDialogs'
import { groupDigits, parseAmount } from './roomUtils'
import type { AutoBidDetail } from '../../../types/autoBid'
import type { NextMinimumBid } from '../../../types/bid'

/**
 * Đặt giá tự động (Auto-bid, v0.8 mục 6.5, BR-BID-05): Buyer đặt mức trần, hệ thống tự trả thêm một bước giá mỗi khi bị vượt,
 * tối đa tới trần. Trần chỉ được nâng, không hạ; phải thấp hơn giá Mua ngay. Hai trần bằng nhau thì người đặt trước dẫn đầu.
 * API: GET / PUT / DELETE /auto-bids/{auction_id}.
 */
export function AutoBidBox({ auctionId, next, buyNowPrice, onChanged }: {
  auctionId: string
  next: NextMinimumBid
  /** Giá Mua ngay của phiên (null nếu không có) — trần phải thấp hơn */
  buyNowPrice: number | null
  onChanged: () => Promise<void>
}) {
  const [detail, setDetail] = useState<AutoBidDetail | null>(null)
  const [loaded, setLoaded] = useState(false)
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState<number | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [confirm, setConfirm] = useState(false)

  // Tải lại mỗi khi giá đổi: auto-bid của mình có thể vừa trả giá hoặc vừa bị vượt trần (LIMIT_EXCEEDED)
  useEffect(() => {
    let alive = true
    autoBidService.get(auctionId)
      .then((d) => { if (alive) setDetail(d) })
      .catch((err) => { if (alive && err instanceof ApiError && err.status === 404) setDetail(null) })
      .finally(() => { if (alive) setLoaded(true) })
    return () => { alive = false }
  }, [auctionId, next.current_price])

  const active = detail?.status === 'ACTIVE'
  const exceeded = detail?.status === 'LIMIT_EXCEEDED'
  const currentCap = active || exceeded ? detail!.max_bid_amount : null
  // Trần tối thiểu: mức đặt giá tiếp theo; đang có trần thì phải cao hơn trần cũ (gợi ý sẵn trần cũ + một bước giá)
  const floor = Math.max(next.next_minimum_bid, currentCap != null ? currentCap + 1 : 0)
  const suggested = Math.max(next.next_minimum_bid, currentCap != null ? currentCap + next.bid_increment : 0)
  const amount = draft ?? suggested
  const tooLow = amount < floor
  const overBuyNow = buyNowPrice != null && amount >= buyNowPrice

  const save = async (confirmed = false) => {
    if (busy || tooLow || overBuyNow) return
    if (!confirmed && needsHighBidConfirm(amount, next.current_price)) return setConfirm(true)
    setBusy(true)
    setError('')
    setNotice('')
    try {
      const res = await autoBidService.upsert(auctionId, { max_bid_amount: amount, confirm_high_amount: confirmed || undefined })
      setConfirm(false)
      setEditing(false)
      setDraft(null)
      setNotice(res.status === 'LIMIT_EXCEEDED'
        ? `Đã lưu trần ${money(res.max_bid_amount)}, nhưng người khác đang có trần cao hơn.`
        : `Đã bật đặt giá tự động tới ${money(res.max_bid_amount)}.`)
      setDetail(await autoBidService.get(auctionId).catch(() => null))
      await onChanged()
    } catch (err) {
      setConfirm(false)
      if (err instanceof ApiError && err.status === HIGH_BID_CONFIRM_STATUS) { setConfirm(true); return }
      setError(getErrorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  const turnOff = async () => {
    if (busy) return
    setBusy(true)
    setError('')
    setNotice('')
    try {
      await autoBidService.deactivate(auctionId)
      setDetail(await autoBidService.get(auctionId).catch(() => null))
      setNotice('Đã tắt đặt giá tự động. Các lượt đã đặt vẫn giữ hiệu lực.')
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  if (!loaded) return null

  const showForm = editing || !(active || exceeded)

  return (
    <section aria-label="Đặt giá tự động" className="flex flex-col gap-3 rounded-luna-sm border border-luna-line bg-luna-surface/60 p-4">
      <div className="flex items-center justify-between gap-2">
        <span className="flex items-center gap-2 text-sm font-semibold text-luna-text"><Icon name="smart_toy" className="text-lg text-luna-primary" />Đặt giá tự động</span>
        {active && <span className="rounded-full border border-luna-success/40 bg-luna-success/10 px-2 py-0.5 text-[10px] font-bold tracking-wider text-luna-success">ĐANG BẬT</span>}
        {exceeded && <span className="rounded-full border border-luna-danger/40 bg-luna-danger-fill/50 px-2 py-0.5 text-[10px] font-bold tracking-wider text-luna-danger">ĐÃ BỊ VƯỢT TRẦN</span>}
      </div>

      {(active || exceeded) && detail && (
        <div className="flex flex-col gap-1.5 text-sm">
          <div className="flex items-baseline justify-between gap-3"><span className="text-luna-body">Trần của bạn</span><span className="luna-num font-semibold text-luna-text">{money(detail.max_bid_amount)}</span></div>
          <div className="flex items-baseline justify-between gap-3"><span className="text-luna-body">Lượt cao nhất của bạn</span><span className="luna-num font-semibold text-luna-text">{money(detail.current_auto_bid_amount)}</span></div>
          {exceeded && <p className="text-xs text-luna-danger">Người khác đang có trần cao hơn. Nâng trần để tiếp tục tự động đặt giá.</p>}
        </div>
      )}

      {showForm ? (
        <form className="flex flex-col gap-2" onSubmit={(e) => { e.preventDefault(); void save() }}>
          <label htmlFor="auto-bid-max" className="text-xs text-luna-body">
            {currentCap != null ? 'Trần mới (chỉ được nâng)' : 'Mức trần tối đa bạn sẵn sàng trả'}
          </label>
          <div className={`flex items-center gap-2 rounded-luna-sm border bg-luna-input px-3 transition focus-within:ring-2 ${tooLow || overBuyNow ? 'border-luna-danger/60 focus-within:ring-luna-danger/20' : 'border-luna-line focus-within:border-luna-primary focus-within:ring-luna-primary/20'}`}>
            <input
              id="auto-bid-max"
              inputMode="numeric"
              autoComplete="off"
              value={groupDigits(amount)}
              onChange={(e) => setDraft(parseAmount(e.target.value) ?? 0)}
              aria-invalid={tooLow || overBuyNow}
              className="luna-num min-w-0 flex-1 bg-transparent py-2.5 text-lg font-bold text-luna-input-ink outline-none"
            />
            <span className="font-semibold text-luna-input-ink/60">₫</span>
          </div>
          {tooLow && <p className="text-xs text-luna-danger">Trần phải từ {money(floor)} trở lên.</p>}
          {overBuyNow && buyNowPrice != null && <p className="text-xs text-luna-danger">Trần phải thấp hơn giá Mua ngay {money(buyNowPrice)}. Muốn trả mức này, hãy bấm Mua ngay.</p>}
          <div className="flex gap-2">
            {editing && <button type="button" onClick={() => { setEditing(false); setDraft(null) }} className="flex-1 rounded-full border border-luna-line px-4 py-2 text-xs font-semibold text-luna-body hover:text-luna-text">Huỷ</button>}
            <button type="submit" disabled={busy || tooLow || overBuyNow} className={`${btnPrimary} flex-1 !py-2.5 !text-xs`}>
              {busy ? <Icon name="progress_activity" className="animate-spin text-base" /> : <Icon name="smart_toy" className="text-base" />}
              {currentCap != null ? 'Nâng trần' : 'Bật đặt giá tự động'}
            </button>
          </div>
        </form>
      ) : (
        <div className="flex gap-2">
          <button type="button" onClick={() => setEditing(true)} disabled={busy} className={`${btnPrimary} flex-1 !py-2.5 !text-xs`}><Icon name="trending_up" className="text-base" />Nâng trần</button>
          <button type="button" onClick={() => void turnOff()} disabled={busy} className="flex-1 rounded-full border border-luna-line px-4 py-2 text-xs font-semibold text-luna-body hover:border-luna-danger/50 hover:text-luna-danger">Tắt</button>
        </div>
      )}

      <p className="text-[11px] leading-relaxed text-luna-body">
        Mỗi khi bị vượt giá, hệ thống tự trả thêm một bước giá cho bạn, không vượt quá trần. Trần chỉ nâng được, không hạ; hai trần bằng nhau thì người đặt trước dẫn đầu. Lượt đặt tự động có giá trị ràng buộc như đặt tay.
      </p>
      {notice && <p role="status" className="rounded-luna-sm border border-luna-success/40 bg-luna-success/10 p-2.5 text-xs text-luna-success">{notice}</p>}
      {error && <p role="alert" className="rounded-luna-sm border border-luna-danger/40 bg-luna-danger-fill/50 p-2.5 text-xs text-luna-danger">{error}</p>}
      {confirm && <HighAmountDialog amount={amount} currentPrice={next.current_price} busy={busy} onConfirm={() => void save(true)} onCancel={() => setConfirm(false)} />}
    </section>
  )
}
