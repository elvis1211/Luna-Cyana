import { useEffect, useState } from 'react'
import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { ApiError, getErrorMessage } from '../../../services/apiError'
import { bidService } from '../../../services/bidService'
import { depositService } from '../../../services/depositService'
import { money } from '../../guest/lunaFormat'
import { FallbackImg } from '../../guest/LunaCards'
import { Icon } from '../../common/Icon'
import { btnGhost, btnPrimary } from '../buyerStyles'
import { notifyWalletChanged } from '../buyerShell'
import { newKey } from './roomUtils'
import type { AuctionStatus } from '../../../types/auction'
import type { BuyNowResponse } from '../../../types/bid'
import type { DepositRequirement, RegisterDepositResponse } from '../../../types/deposit'

/** Khung hộp thoại chung: nền mờ, Esc / bấm nền để đóng (trừ khi đang xử lý) */
export function Dialog({ onClose, busy, labelledBy, tone = 'cyan', children }: { onClose: () => void; busy?: boolean; labelledBy: string; tone?: 'cyan' | 'alert' | 'warn'; children: ReactNode }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && !busy && onClose()
    document.addEventListener('keydown', onKey)
    const overflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = overflow
    }
  }, [onClose, busy])
  const border = tone === 'alert' ? 'border-luna-danger/40' : tone === 'warn' ? 'border-luna-primary/40' : 'border-luna-primary/30'
  return (
    <div className="luna fixed inset-0 z-[60] grid grid-cols-[minmax(0,1fr)] place-items-center overflow-y-auto bg-luna-bg/80 p-4 backdrop-blur-md transition-opacity duration-200 ease-luna-out starting:opacity-0" onMouseDown={() => !busy && onClose()}>
      <div className="pointer-events-none fixed left-1/2 top-1/2 size-[480px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-luna-primary/10 blur-3xl" aria-hidden="true" />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={labelledBy}
        onMouseDown={(e) => e.stopPropagation()}
        className={`relative my-auto w-full max-w-[480px] rounded-luna border bg-luna-card p-6 shadow-[0_24px_60px_rgb(1_10_17/0.7)] transition-[opacity,scale] duration-200 ease-luna-out starting:opacity-0 motion-safe:starting:scale-96 sm:p-7 ${border}`}
      >
        {children}
      </div>
    </div>
  )
}

function DialogHead({ id, icon, title, sub, tone = 'cyan', onClose }: { id: string; icon: string; title: string; sub?: string; tone?: 'cyan' | 'alert' | 'warn'; onClose?: () => void }) {
  const iconCls = tone === 'alert' ? 'bg-luna-danger/15 text-luna-danger' : tone === 'warn' ? 'bg-luna-primary/15 text-luna-primary-soft' : 'bg-luna-primary/15 text-luna-primary'
  return (
    <div className="flex items-start justify-between gap-3">
      <div className="flex min-w-0 items-start gap-3">
        <span className={`grid size-11 shrink-0 place-items-center rounded-full ${iconCls}`}><Icon name={icon} className="text-2xl" /></span>
        <div className="min-w-0">
          <h2 id={id} className="text-lg font-semibold text-luna-text">{title}</h2>
          {sub && <p className="mt-0.5 text-sm text-luna-body">{sub}</p>}
        </div>
      </div>
      {onClose && (
        <button type="button" onClick={onClose} aria-label="Đóng" className="-mr-1 grid size-8 shrink-0 place-items-center rounded-full text-luna-body transition-colors hover:bg-luna-elevated hover:text-luna-text">
          <Icon name="close" className="text-xl" />
        </button>
      )}
    </div>
  )
}

/** Bảng dòng "nhãn — số tiền" */
export function Ledger({ rows }: { rows: { label: ReactNode; value: ReactNode; tone?: string; strong?: boolean }[] }) {
  return (
    <dl className="flex flex-col divide-y divide-luna-line/60 rounded-luna-sm border border-luna-line bg-luna-surface/60 text-sm">
      {rows.map((r, i) => (
        <div key={i} className={`flex items-center justify-between gap-4 px-4 py-3 ${r.strong ? 'bg-luna-elevated/40' : ''}`}>
          {/* Nhãn giữ một dòng; giá trị dài (tên sản phẩm) cắt bằng "…" thay vì tràn ra ngoài khung */}
          <dt className={`shrink-0 whitespace-nowrap ${r.strong ? 'font-semibold text-luna-text' : 'text-luna-body'}`}>{r.label}</dt>
          <dd className={`luna-num min-w-0 truncate text-right font-semibold ${r.tone ?? 'text-luna-text'}`}>{r.value}</dd>
        </div>
      ))}
    </dl>
  )
}

function Note({ tone, icon, title, children }: { tone: 'cyan' | 'alert' | 'warn'; icon: string; title?: string; children: ReactNode }) {
  const cls = tone === 'alert' ? 'border-luna-danger/40 bg-luna-danger-fill/40 text-luna-danger' : tone === 'warn' ? 'border-luna-primary/40 bg-luna-primary/10 text-luna-primary-soft' : 'border-luna-primary/30 bg-luna-primary/5 text-luna-primary'
  return (
    <div className={`flex items-start gap-3 rounded-luna-sm border p-3.5 text-xs leading-relaxed ${cls}`}>
      <Icon name={icon} className="shrink-0 text-lg" />
      <div className="text-luna-body">{title && <p className="mb-0.5 text-sm font-semibold text-luna-text">{title}</p>}{children}</div>
    </div>
  )
}

/** Thông tin phiên cần cho hộp thoại đặt cọc */
export interface DepositLot {
  auction_id: string
  product_name: string
  image_url?: string | null
  category_name?: string
  lot_code: string
  starting_price: number
  current_price: number
  status: AuctionStatus
  end_time: string
}

const isEnded = (lot: DepositLot) => lot.status === 'ENDED' || lot.status === 'CANCELLED' || Date.parse(lot.end_time) <= Date.now()

/**
 * Đặt cọc phiên (Model_đặt_cọc_buyer.html): GET /deposits/requirement → POST /deposits/register.
 * 4 trạng thái: đủ số dư, thiếu số dư (dẫn đi nạp tiền), đặt cọc thành công, phiên đã kết thúc.
 */
export function DepositDialog({ lot, onClose, onDeposited }: { lot: DepositLot; onClose: () => void; onDeposited: () => void }) {
  const [req, setReq] = useState<DepositRequirement | null>(null)
  const [loadError, setLoadError] = useState('')
  const [ended, setEnded] = useState(() => isEnded(lot))
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [paid, setPaid] = useState<{ res: RegisterDepositResponse; at: Date } | null>(null)
  // Giữ nguyên key khi bấm lại sau lỗi mạng để backend không khoá cọc 2 lần
  const [key] = useState(newKey)

  useEffect(() => {
    let alive = true
    depositService
      .requirement(lot.auction_id)
      .then((r) => alive && setReq(r))
      .catch((err: unknown) => alive && setLoadError(getErrorMessage(err)))
    return () => { alive = false }
  }, [lot.auction_id])

  const insufficient = !!req && !req.is_sufficient && !req.is_registered
  const shortfall = req ? Math.max(0, req.required_amount - req.wallet_available_balance) : 0

  const submit = async () => {
    if (!req || insufficient || ended || busy) return
    setBusy(true)
    setError('')
    try {
      const res = await depositService.register(lot.auction_id, key)
      setPaid({ res, at: new Date() })
      notifyWalletChanged()
    } catch (err) {
      if (err instanceof ApiError && err.status === 402) setReq((r) => (r ? { ...r, is_sufficient: false } : r))
      else if (err instanceof ApiError && (err.status === 409 || err.status === 410)) setEnded(true)
      else setError(getErrorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  const lotCard = (
    <div className="flex items-center gap-4 rounded-luna-sm border border-luna-line bg-luna-surface/60 p-3">
      <div className="size-16 shrink-0 overflow-hidden rounded-luna-sm bg-luna-elevated">
        <FallbackImg src={lot.image_url} categoryName={lot.category_name ?? ''} alt="" />
      </div>
      <div className="min-w-0">
        <p className="luna-num text-[11px] font-semibold text-luna-primary">{lot.lot_code}</p>
        <p className="line-clamp-2 text-sm font-semibold text-luna-text">{lot.product_name}</p>
      </div>
    </div>
  )

  // ── Phiên đã kết thúc ──
  if (ended && !paid) {
    return (
      <Dialog onClose={onClose} labelledBy="deposit-title" tone="warn">
        <div className="flex flex-col items-center gap-3 text-center">
          <span className="grid size-16 place-items-center rounded-full bg-luna-primary/15 text-luna-primary-soft"><Icon name="hourglass_disabled" className="text-3xl" /></span>
          <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-luna-primary-soft">Trạng thái phiên: đã đóng</p>
          <h2 id="deposit-title" className="text-xl font-semibold text-luna-text">Phiên đấu giá đã kết thúc</h2>
          <p className="luna-num text-xs text-luna-body">Mã phiên {lot.lot_code}</p>
        </div>
        <div className="mt-5">
          <Note tone="warn" icon="lock_clock" title="Không nhận đặt cọc mới">Phiên đã kết thúc. Tiền cọc của người không thắng được hoàn về ví.</Note>
        </div>
        <div className="mt-6 flex flex-col gap-2">
          <Link to="/buyer/auctions" className={`${btnPrimary} w-full`}><Icon name="explore" className="text-base" />Xem các phiên đang diễn ra</Link>
          <button type="button" onClick={onClose} className={`${btnGhost} w-full`}>Đóng</button>
        </div>
      </Dialog>
    )
  }

  // ── Đặt cọc thành công ──
  if (paid) {
    return (
      <Dialog onClose={onDeposited} labelledBy="deposit-title">
        <div className="flex flex-col items-center gap-3 text-center">
          <span className="grid size-20 place-items-center rounded-full bg-luna-primary text-luna-on-primary shadow-[0_0_40px_rgb(116_220_229/0.45)]"><Icon name="check" className="text-4xl" /></span>
          <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-luna-primary">Đặt cọc hoàn tất</p>
          <h2 id="deposit-title" className="text-2xl font-semibold text-luna-text">Đã đặt cọc thành công</h2>
          <p className="text-sm text-luna-body">Tiền cọc đã được khoá cho phiên này. Bạn có thể đặt giá ngay.</p>
          <p className="luna-num rounded-full border border-luna-line bg-luna-surface/60 px-3 py-1 text-[11px] text-luna-body">
            Mã: <span className="text-luna-text">#{paid.res.deposit_id}</span> · {paid.at.toLocaleTimeString('vi-VN')}
          </p>
        </div>
        <div className="mt-5">
          <Ledger
            rows={[
              { label: 'Sản phẩm', value: <span title={lot.product_name} className="font-medium">{lot.product_name}</span> },
              { label: 'Tiền cọc đang khoá', value: money(paid.res.required_amount), tone: 'text-luna-primary' },
              { label: 'Số dư ví còn lại', value: money(paid.res.wallet.balance) },
            ]}
          />
        </div>
        <div className="mt-6 flex flex-col gap-2">
          <button type="button" autoFocus onClick={onDeposited} className={`${btnPrimary} w-full !py-3`}><Icon name="gavel" className="text-base" />Đặt giá ngay bây giờ</button>
        </div>
      </Dialog>
    )
  }

  // ── Thiếu số dư ──
  if (insufficient && req) {
    return (
      <Dialog onClose={onClose} labelledBy="deposit-title" tone="alert">
        <DialogHead id="deposit-title" icon="warning" tone="alert" title="Xác nhận đặt cọc phiên đấu giá" sub="Số dư ví hiện tại không đủ để đặt cọc" onClose={onClose} />
        <div className="mt-5 flex flex-col gap-4">
          {lotCard}
          <div className="rounded-luna-sm border border-luna-line bg-luna-surface/60 py-4 text-center">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-luna-body">Tiền cọc yêu cầu</p>
            <p className="luna-num mt-1 text-3xl font-bold text-luna-text">{money(req.required_amount)}</p>
          </div>
          <Ledger
            rows={[
              { label: 'Giá khởi điểm', value: money(lot.starting_price) },
              { label: 'Giá cao nhất hiện tại', value: money(lot.current_price) },
              { label: 'Số dư ví khả dụng', value: money(req.wallet_available_balance), tone: 'text-luna-danger' },
              { label: <span className="flex items-center gap-1 text-luna-danger"><Icon name="priority_high" className="text-base" />Số tiền còn thiếu</span>, value: money(shortfall), tone: 'text-luna-danger', strong: true },
            ]}
          />
          <Note tone="alert" icon="error" title="Số dư ví không đủ để đặt cọc">
            Vui lòng nạp thêm tối thiểu <strong className="luna-num text-luna-text">{money(shortfall)}</strong> vào ví để đặt cọc và tham gia đặt giá trong phiên này.
          </Note>
        </div>
        <div className="mt-6 flex flex-col gap-2">
          <Link to={`/buyer/wallet?nap=${Math.max(10_000, Math.ceil(shortfall / 10_000) * 10_000)}`} className={`${btnPrimary} w-full !py-3`}>
            <Icon name="add_card" className="text-base" />Nạp tiền vào ví (+{money(shortfall)})
          </Link>
          <button type="button" onClick={onClose} className={`${btnGhost} w-full`}>Quay lại</button>
        </div>
      </Dialog>
    )
  }

  // ── Đủ số dư (mặc định) ──
  return (
    <Dialog onClose={onClose} busy={busy} labelledBy="deposit-title">
      <DialogHead id="deposit-title" icon="account_balance_wallet" title="Xác nhận đặt cọc phiên đấu giá" sub="Tiền cọc được khoá trong ví tới khi phiên kết thúc" onClose={busy ? undefined : onClose} />
      <div className="mt-5 flex flex-col gap-4">
        {lotCard}
        <div className="relative overflow-hidden rounded-luna-sm border border-luna-primary/40 bg-luna-primary/5 py-5 text-center">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-luna-primary">Tiền cọc (10% giá khởi điểm)</p>
          {req ? (
            <p className="luna-num mt-1 text-4xl font-bold text-luna-text">{money(req.required_amount)}</p>
          ) : loadError ? (
            <p className="mt-1 text-4xl font-bold text-luna-body">—</p>
          ) : (
            <span className="mx-auto mt-2 block h-10 w-40 rounded bg-luna-elevated motion-safe:animate-pulse" />
          )}
          <p className="mt-2 flex items-center justify-center gap-1 text-xs text-luna-body"><Icon name="lock" className="text-sm" />Khoá từ số dư ví khả dụng</p>
        </div>
        <Ledger
          rows={[
            { label: 'Giá khởi điểm phiên', value: money(lot.starting_price) },
            { label: 'Giá cao nhất hiện tại', value: money(lot.current_price) },
            { label: 'Số dư ví khả dụng', value: req ? money(req.wallet_available_balance) : '—' },
            { label: 'Số dư dự kiến sau khi khoá cọc', value: req ? money(req.wallet_available_balance - req.required_amount) : '—', tone: 'text-luna-primary', strong: true },
          ]}
        />
        <Note tone="cyan" icon="verified_user">
          Không thắng hoặc phiên không đạt giá sàn: <span className="text-luna-text">hoàn lại toàn bộ tiền cọc vào ví khi phiên kết thúc.</span> Thắng: cấn trừ vào số tiền thanh toán. Quá hạn thanh toán sẽ mất tiền cọc.
        </Note>
        {(loadError || error) && <Note tone="alert" icon="error">{loadError || error}</Note>}
      </div>
      <div className="mt-6 flex flex-col gap-2">
        <button type="button" onClick={() => void submit()} disabled={!req || busy} className={`${btnPrimary} w-full !py-3`}>
          {busy ? <Icon name="progress_activity" className="animate-spin text-lg" /> : <Icon name="lock" className="text-base" />}
          {req ? `Xác nhận đặt cọc ${money(req.required_amount)}` : 'Xác nhận đặt cọc'}
        </button>
        <button type="button" onClick={onClose} disabled={busy} className={`${btnGhost} w-full`}>Huỷ bỏ</button>
      </div>
    </Dialog>
  )
}

/** Xác nhận Mua ngay: phiên đóng ngay tại giá Mua ngay, cọc được cấn trừ, phần còn lại thanh toán trong 24 giờ */
export function BuyNowDialog({ auctionId, price, deposit, onDone, onCancel }: { auctionId: string; price: number; deposit: number; onDone: (r: BuyNowResponse) => void; onCancel: () => void }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  // Giữ nguyên key khi thử lại sau lỗi mạng để backend không tạo giao dịch trùng
  const [key] = useState(newKey)

  const confirm = async () => {
    setBusy(true)
    setError('')
    try {
      onDone(await bidService.buyNow(auctionId, key))
      notifyWalletChanged()
    } catch (err) {
      setError(getErrorMessage(err))
      setBusy(false)
      // Phiên đã đóng / giá đã đổi: đóng hộp thoại để trang tải lại trạng thái
      if (err instanceof ApiError && (err.status === 409 || err.status === 410)) window.setTimeout(onCancel, 2500)
    }
  }

  return (
    <Dialog onClose={onCancel} busy={busy} labelledBy="buy-now-title">
      <DialogHead id="buy-now-title" icon="flash_on" title="Xác nhận Mua ngay" onClose={busy ? undefined : onCancel} />
      <p className="mt-4 text-sm leading-relaxed text-luna-body">
        Mua ngay <strong className="luna-num text-luna-text">{money(price)}</strong>. Phiên đấu giá kết thúc ngay lập tức và bạn là người thắng.
      </p>
      <div className="mt-4">
        <Ledger
          rows={[
            { label: 'Giá Mua ngay', value: money(price), tone: 'text-luna-primary' },
            { label: 'Tiền cọc đã khoá (cấn trừ)', value: `− ${money(deposit)}` },
            { label: 'Còn phải thanh toán', value: money(Math.max(0, price - deposit)), strong: true },
          ]}
        />
      </div>
      <p className="mt-4 flex items-start gap-2 text-xs leading-relaxed text-luna-body">
        <Icon name="schedule" className="shrink-0 text-base text-luna-primary-soft" />
        Bạn có 24 giờ để thanh toán phần còn lại. Quá hạn sẽ mất toàn bộ tiền cọc và bị trừ điểm uy tín.
      </p>
      {error && <div className="mt-4"><Note tone="alert" icon="error">{error}</Note></div>}
      <div className="mt-6 grid grid-cols-2 gap-2">
        <button type="button" onClick={onCancel} disabled={busy} className={btnGhost}>Huỷ</button>
        <button type="button" autoFocus onClick={() => void confirm()} disabled={busy} className={btnPrimary}>{busy ? 'Đang xử lý…' : 'Xác nhận Mua ngay'}</button>
      </div>
    </Dialog>
  )
}

/** Hỏi lại khi số tiền đặt cao bất thường so với giá hiện tại (tránh gõ nhầm) */
export function HighAmountDialog({ amount, currentPrice, busy, onConfirm, onCancel }: { amount: number; currentPrice: number; busy: boolean; onConfirm: () => void; onCancel: () => void }) {
  return (
    <Dialog onClose={onCancel} busy={busy} labelledBy="high-title" tone="warn">
      <DialogHead id="high-title" icon="crisis_alert" tone="warn" title="Xác nhận đặt giá cao bất thường" />
      <p className="mt-4 text-sm leading-relaxed text-luna-body">
        Bạn sắp đặt <strong className="luna-num text-luna-text">{money(amount)}</strong>, cao hơn nhiều so với giá hiện tại (<span className="luna-num">{money(currentPrice)}</span>). Xác nhận tiếp tục?
      </p>
      <div className="mt-4"><Note tone="warn" icon="gavel">Lượt đặt giá đã xác nhận không thể rút lại và có giá trị ràng buộc.</Note></div>
      <div className="mt-6 grid grid-cols-2 gap-2">
        <button type="button" onClick={onCancel} disabled={busy} className={btnGhost}>Sửa số tiền</button>
        <button type="button" autoFocus onClick={onConfirm} disabled={busy} className={btnPrimary}>{busy ? 'Đang đặt giá…' : 'Xác nhận'}</button>
      </div>
    </Dialog>
  )
}

/** Giá nhập ≥ giá Mua ngay: đề xuất chuyển sang Mua ngay (backend không nhận lượt đặt giá từ mức này) */
export function BuyNowSuggestDialog({ amount, buyNowPrice, onBuyNow, onCancel }: { amount: number; buyNowPrice: number; onBuyNow: () => void; onCancel: () => void }) {
  const save = amount - buyNowPrice
  return (
    <Dialog onClose={onCancel} labelledBy="suggest-title">
      <DialogHead id="suggest-title" icon="recommend" title="Đề xuất chuyển sang Mua ngay" />
      <p className="mt-4 text-sm leading-relaxed text-luna-body">
        Mức giá bạn nhập (<strong className="luna-num text-luna-text">{money(amount)}</strong>) bằng hoặc cao hơn giá Mua ngay (<span className="luna-num">{money(buyNowPrice)}</span>).
      </p>
      <div className="mt-4">
        <Note tone="cyan" icon="savings" title="Lợi ích">
          Mua ngay chốt giá ở <span className="luna-num text-luna-text">{money(buyNowPrice)}</span>{save > 0 && <>, tiết kiệm <span className="luna-num text-luna-text">{money(save)}</span></>} và kết thúc phiên ngay với bạn là người thắng.
        </Note>
      </div>
      <div className="mt-6 grid grid-cols-2 gap-2">
        <button type="button" onClick={onCancel} className={btnGhost}>Sửa giá</button>
        <button type="button" autoFocus onClick={onBuyNow} className={btnPrimary}>Sang Mua ngay</button>
      </div>
    </Dialog>
  )
}
