import { useCallback, useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { BuyerLayout } from '../../components/buyer/BuyerLayout'
import { useBuyerShell } from '../../components/buyer/buyerShell'
import { useNow } from '../../hooks/useNow'
import { Chip, PageHeader, Pager, Pill, Select, StatTile } from '../../components/buyer/BuyerUi'
import type { PillTone } from '../../components/buyer/BuyerUi'
import { btnGhost, btnPrimary, inputCls, relativeDay } from '../../components/buyer/buyerStyles'
import { FallbackImg } from '../../components/guest/LunaCards'
import { EmptyBlock } from '../../components/guest/LunaUi'
import { hmsLeft, money } from '../../components/guest/lunaFormat'
import { Icon } from '../../components/common/Icon'
import { bidService } from '../../services/bidService'
import { getErrorMessage } from '../../services/apiError'
import { useBalanceHidden, MASKED_AMOUNT } from '../../hooks/useBalanceHidden'
import { pad2 } from '../../utils/format'
import type { BidStatus, DepositStatus, MyBid, MyBidsResponse } from '../../types/bid'

const PAGE_SIZE = 6
// Hết giờ mà server chưa chốt (scheduler chạy vài giây một lần): hỏi lại mỗi POLL_MS, tối đa MAX_POLLS lần
const POLL_MS = 3000
const MAX_POLLS = 40

const STATUS_OPTIONS: { value: BidStatus | ''; label: string }[] = [
  { value: '', label: 'Mọi trạng thái' },
  { value: 'LEADING', label: 'Đang dẫn đầu' },
  { value: 'OUTBID', label: 'Bị vượt giá' },
  { value: 'WON', label: 'Đã thắng' },
  { value: 'LOST', label: 'Không trúng' },
  { value: 'CANCELLED', label: 'Phiên đã huỷ' },
]
const isStatus = (v: string | null): v is BidStatus => STATUS_OPTIONS.some((o) => o.value && o.value === v)

const STATUS_VIEW: Record<BidStatus, { label: string; tone: PillTone; icon?: string; dot?: boolean }> = {
  LEADING: { label: 'Đang dẫn đầu', tone: 'cyan', dot: true },
  OUTBID: { label: 'Bị vượt giá', tone: 'alert', dot: true },
  WON: { label: 'Đã thắng', tone: 'ok', icon: 'emoji_events' },
  LOST: { label: 'Không trúng', tone: 'mute', icon: 'undo' },
  CANCELLED: { label: 'Phiên đã huỷ', tone: 'mute', icon: 'block' },
}

/** Trạng thái tiền cọc theo deposit.status của backend */
type DepositView = { label: string; icon: string; cls: string; sign?: string }

const DEPOSIT_VIEW: Record<DepositStatus, DepositView> = {
  PENDING: { label: 'Chưa có cọc', icon: 'pending', cls: 'text-luna-body' },
  LOCKED: { label: 'Cọc đang khoá', icon: 'lock', cls: 'text-luna-primary' },
  HELD: { label: 'Cọc đang giữ chờ thanh toán', icon: 'lock_clock', cls: 'text-luna-primary-soft' },
  CLEARED: { label: 'Cọc đã cấn trừ', icon: 'price_check', cls: 'text-luna-success', sign: '−' },
  REFUNDED: { label: 'Đã hoàn về ví', icon: 'replay', cls: 'text-luna-body', sign: '+' },
  FORFEITED: { label: 'Cọc bị giữ lại', icon: 'money_off', cls: 'text-luna-danger' },
}

const isLive = (s: BidStatus) => s === 'LEADING' || s === 'OUTBID'

type Result = { key: string; data?: MyBidsResponse; error?: string }

/**
 * Lịch sử đặt giá (Lịch_sử_buyer.html): GET /bids/me (lọc trạng thái + từ khoá, phân trang), /bids/me/summary, /wallet.
 * Thiết kế có sắp xếp, số lượt bid, paddle, tên phiên… backend chưa có nên không hiển thị (xem docs/BUYER_BACKEND_GAPS.md).
 */
export function BuyerBidHistoryPage() {
  return (
    <BuyerLayout title="Lịch sử đặt giá">
      <History />
    </BuyerLayout>
  )
}

function History() {
  const { wallet, summary, refresh: refreshShell } = useBuyerShell()
  const { hidden } = useBalanceHidden()
  const [params, setParams] = useSearchParams()
  const status = isStatus(params.get('status')) ? (params.get('status') as BidStatus) : ''
  const page = Math.max(1, Number(params.get('page')) || 1)
  const keyword = params.get('q') ?? ''
  const [searchInput, setSearchInput] = useState(keyword)
  const [result, setResult] = useState<Result | null>(null)
  const [reloadKey, setReloadKey] = useState(0)
  const listRef = useRef<HTMLDivElement>(null)
  const now = useNow()

  /** Đổi bộ lọc trên URL (giữ được khi tải lại trang / bấm quay lại) */
  const update = useCallback(
    (next: { status?: string; q?: string; page?: number }) => {
      setParams((prev) => {
        const p = new URLSearchParams(prev)
        const set = (k: string, v: string | undefined) => (v ? p.set(k, v) : p.delete(k))
        if ('status' in next) set('status', next.status)
        if ('q' in next) set('q', next.q)
        set('page', next.page && next.page > 1 ? String(next.page) : undefined)
        return p
      }, { replace: true })
    },
    [setParams],
  )

  // Debounce ô tìm kiếm 350ms
  useEffect(() => {
    const t = setTimeout(() => {
      const k = searchInput.trim()
      if (k !== keyword) update({ q: k })
    }, 350)
    return () => clearTimeout(t)
  }, [searchInput, keyword, update])

  const key = `${status}|${keyword}|${page}`
  useEffect(() => {
    let alive = true
    bidService
      .myBids({ page, size: PAGE_SIZE, status: status || undefined, keyword: keyword || undefined })
      .then((data) => alive && setResult({ key, data }))
      // Tải lại ngầm bị lỗi thì giữ danh sách đang có
      .catch((err) => alive && setResult((prev) => (prev?.data && prev.key === key ? prev : { key, error: getErrorMessage(err) })))
    return () => { alive = false }
  }, [key, page, status, keyword, reloadKey])

  const reload = useCallback(() => {
    setReloadKey((k) => k + 1)
    refreshShell()
  }, [refreshShell])

  const loading = !result || result.key !== key
  const bids = result?.data?.data ?? []
  const pg = result?.data?.pagination

  // Có phiên đã hết giờ nhưng server chưa chốt → hỏi lại định kỳ cho tới khi có WON/LOST
  const waiting = bids.some((b) => isLive(b.status) && new Date(b.end_time).getTime() <= now)
  useEffect(() => {
    if (!waiting) return
    let tries = 0
    const id = setInterval(() => (++tries > MAX_POLLS ? clearInterval(id) : reload()), POLL_MS)
    return () => clearInterval(id)
  }, [waiting, reload])

  const filtered = Boolean(status || keyword)
  const clearAll = () => { setSearchInput(''); update({ status: '', q: '' }) }
  const goPage = (p: number) => { update({ page: p }); listRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }) }

  return (
    <div className="flex flex-col gap-8">
      <PageHeader
        trail={['Tài khoản người mua', 'Quản lý đấu giá']}
        title="Lịch sử đặt giá"
        text="Theo dõi các lượt đặt giá, kết quả chốt phiên và trạng thái tiền đặt cọc của bạn."
      />

      <section aria-label="Tổng quan đặt giá" className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatTile
          label="Phiên đang tham gia"
          icon="gavel"
          value={<>{summary?.active ?? '—'} <span className="text-sm font-medium text-luna-body">phiên</span></>}
          sub={summary ? <>Đã tham gia tổng <span className="luna-num font-semibold text-luna-text">{summary.all}</span> phiên</> : 'Đang tải…'}
        />
        <StatTile
          label="Đang dẫn đầu"
          icon="trending_up"
          value={<span className="text-luna-primary">{summary?.leading ?? '—'}</span>}
          sub={summary ? <>Bị vượt giá <span className="luna-num font-semibold text-luna-danger">{summary.outbid}</span> phiên</> : 'Đang tải…'}
          action={summary && summary.outbid > 0 ? <button type="button" onClick={() => update({ status: 'OUTBID' })} className="font-semibold text-luna-primary hover:underline">Xem</button> : undefined}
        />
        <StatTile
          label="Chờ thanh toán"
          icon="timer"
          tone={summary && summary.won_awaiting_payment > 0 ? 'alert' : 'cyan'}
          value={<>{summary?.won_awaiting_payment ?? '—'} <span className="text-sm font-medium opacity-80">phiên thắng</span></>}
          sub={
            !summary || summary.won_awaiting_payment === 0
              ? 'Không có phiên nào cần thanh toán'
              : summary.won_awaiting_payment > (summary.won_awaiting_seller ?? 0)
                ? 'Thanh toán trước hạn để không mất cọc'
                : 'Chờ người bán bổ sung thông tin, chưa tính giờ'
          }
          action={summary && summary.won_awaiting_payment > 0 ? <button type="button" onClick={() => update({ status: 'WON' })} className="font-semibold text-luna-danger hover:underline">Xem</button> : undefined}
        />
        <StatTile
          label="Tiền cọc đang khoá"
          icon="lock"
          value={hidden ? MASKED_AMOUNT : money(wallet?.heldBalance)}
          sub="Tự hoàn khi phiên kết thúc mà bạn không thắng"
        />
      </section>

      {/* Bộ lọc */}
      <section aria-label="Bộ lọc" className="flex flex-col gap-3 rounded-luna border border-luna-line bg-luna-card/70 p-4">
        <div className="flex flex-col gap-3 md:flex-row md:items-center">
          <div className="relative flex-1">
            <Icon name="search" className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-lg text-luna-input-ink/60" />
            <input
              type="search"
              aria-label="Tìm theo tên sản phẩm"
              placeholder="Tìm theo tên sản phẩm…"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              className={`${inputCls} pl-10`}
            />
          </div>
          <Select label="Lọc theo trạng thái" value={status} onChange={(v) => update({ status: v })} className="md:w-56">
            {STATUS_OPTIONS.map((o) => <option key={o.label} value={o.value}>{o.label}</option>)}
          </Select>
        </div>
        {filtered && (
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="text-luna-body">Đang áp dụng:</span>
            {status && <Chip onClear={() => update({ status: '' })}>Trạng thái: {STATUS_VIEW[status].label}</Chip>}
            {keyword && <Chip onClear={() => { setSearchInput(''); update({ q: '' }) }}>Từ khoá: “{keyword}”</Chip>}
            <button type="button" onClick={clearAll} className="ml-1 font-semibold text-luna-primary hover:underline">Xoá bộ lọc</button>
          </div>
        )}
      </section>

      {/* Danh sách */}
      <div ref={listRef} aria-busy={loading} className="scroll-mt-24">
        {result?.error ? (
          <EmptyBlock icon="cloud_off" title="Chưa tải được lịch sử đặt giá" text={result.error}>
            <button type="button" onClick={() => { setResult(null); reload() }} className={btnPrimary}>Thử lại</button>
          </EmptyBlock>
        ) : !result ? (
          <RowSkeletons />
        ) : bids.length === 0 && !loading ? (
          filtered ? (
            <EmptyBlock icon="filter_alt_off" title="Không tìm thấy kết quả phù hợp" text="Không có lượt đặt giá nào khớp trạng thái hoặc từ khoá bạn chọn. Hãy thử nới lỏng hoặc xoá bộ lọc.">
              <button type="button" onClick={clearAll} className={btnGhost}><Icon name="restart_alt" className="text-base" />Đặt lại bộ lọc</button>
            </EmptyBlock>
          ) : (
            <EmptyBlock icon="gavel" title="Bạn chưa tham gia phiên đấu giá nào" text="Khám phá các phiên đang diễn ra, đặt cọc và trả giá cho món đồ bạn yêu thích.">
              <Link to="/buyer/auctions" className={btnPrimary}>Khám phá các phiên đang diễn ra<Icon name="arrow_forward" className="text-base" /></Link>
            </EmptyBlock>
          )
        ) : (
          <ul className={`flex flex-col gap-4 transition-opacity ${loading ? 'pointer-events-none opacity-50' : ''}`}>
            {bids.map((b) => <BidCard key={b.bid_id} bid={b} now={now} hidden={hidden} />)}
          </ul>
        )}
      </div>

      {pg && pg.total_items > 0 && !result?.error && <Pager page={pg.page} totalPages={pg.total_pages} total={pg.total_items} shown={bids.length} size={PAGE_SIZE} unit="lượt đặt giá" onChange={goPage} />}

      {/* Quy định tiền cọc */}
      <section className="flex flex-col gap-4 rounded-luna border border-luna-line bg-luna-card/70 p-5 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <span className="grid size-10 shrink-0 place-items-center rounded-full bg-luna-elevated text-luna-primary"><Icon name="policy" className="text-xl" /></span>
          <div>
            <h2 className="text-sm font-semibold text-luna-text">Tiền đặt cọc được xử lý thế nào?</h2>
            <p className="mt-1 text-sm leading-relaxed text-luna-body">
              Phiên không thắng hoặc bị huỷ: tiền cọc được hoàn về ví. Phiên đã thắng: tiền cọc được cấn trừ vào số tiền thanh toán; quá hạn thanh toán có thể bị mất cọc.
            </p>
          </div>
        </div>
        <Link to="/huong-dan" className="flex shrink-0 items-center gap-1 text-sm font-semibold text-luna-primary hover:underline">
          Đọc hướng dẫn đấu giá <Icon name="arrow_outward" className="text-base" />
        </Link>
      </section>
    </div>
  )
}

function PriceCell({ label, value, note, accent }: { label: string; value: ReactNode; note: ReactNode; accent?: string }) {
  return (
    <div className="min-w-0">
      <p className="text-[11px] font-medium uppercase tracking-wider text-luna-body">{label}</p>
      <p className={`luna-num mt-1 truncate text-lg font-bold ${accent ?? 'text-luna-text'}`}>{value}</p>
      <p className="mt-0.5 truncate text-xs text-luna-body">{note}</p>
    </div>
  )
}

function BidCard({ bid, now, hidden }: { bid: MyBid; now: number; hidden: boolean }) {
  // Lô thắng nhưng kết quả đã huỷ (cọc đã hoàn): không còn là "Đã thắng"
  const st = bid.status === 'WON' && bid.result_voided ? { label: 'Đã huỷ kết quả', tone: 'mute' as const, icon: 'block' } : STATUS_VIEW[bid.status]
  const live = isLive(bid.status)
  const left = hmsLeft(bid.end_time, now)
  // Trạng thái lạ từ backend không được làm sập cả trang
  const dep = DEPOSIT_VIEW[bid.deposit?.status] ?? DEPOSIT_VIEW.PENDING
  const noDeposit = !bid.deposit || bid.deposit.status === 'PENDING' || !bid.deposit.required_amount
  const href = `/auction/${encodeURIComponent(bid.auction_id)}`
  const hammer = bid.hammer_price ?? bid.current_price

  const other = (() => {
    switch (bid.status) {
      case 'LEADING': return { label: 'Giá hiện tại', note: 'Giá của bạn cao nhất', accent: 'text-luna-primary' }
      case 'OUTBID': return { label: 'Giá cao nhất', note: `Cần ít nhất ${money(bid.current_price + bid.bid_increment)}`, accent: 'text-luna-danger' }
      case 'WON': return bid.result_voided
        ? { label: 'Giá gõ búa', note: 'Kết quả đã huỷ, cọc đã hoàn' }
        : { label: 'Giá gõ búa', note: 'Bạn thắng phiên này', accent: 'text-luna-success' }
      case 'LOST': return { label: 'Giá kết thúc', note: 'Bạn không thắng phiên này' }
      case 'CANCELLED': return { label: 'Giá trước khi huỷ', note: 'Phiên đã bị huỷ' }
    }
  })()

  return (
    <li className="rounded-luna border border-luna-line bg-luna-elevated/50 p-4 shadow-[0_12px_32px_-8px_rgb(1_10_17/0.65)] transition-colors hover:border-luna-primary/30 sm:p-5">
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)_minmax(0,1fr)] lg:items-center">
        {/* Ảnh + tên */}
        <div className="flex min-w-0 items-start gap-4">
          <Link to={href} className="relative size-20 shrink-0 overflow-hidden rounded-luna-sm bg-luna-card sm:size-24">
            <FallbackImg src={bid.image_url} categoryName="" alt="" />
            <span className="luna-num absolute inset-x-0 bottom-0 truncate bg-luna-bg/80 px-1.5 py-0.5 text-center text-[10px] font-semibold text-luna-primary">#{bid.auction_id}</span>
          </Link>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2 text-[11px] text-luna-body">
              {bid.auto_bid?.is_active && <Pill tone="cyan" icon="smart_toy">Tự động tối đa {hidden ? MASKED_AMOUNT : money(bid.auto_bid.max_bid_amount)}</Pill>}
              {bid.extended_bidding && live && <span className="flex items-center gap-1"><Icon name="more_time" className="text-sm" />Tự gia hạn</span>}
            </div>
            <Link to={href} className="mt-1 line-clamp-2 text-base font-semibold leading-snug text-luna-text transition-colors hover:text-luna-primary sm:text-lg">{bid.product_name}</Link>
            <p className="mt-1 text-xs text-luna-body">Bước giá <span className="luna-num font-semibold text-luna-text">+{money(bid.bid_increment)}</span> · Khởi điểm <span className="luna-num">{money(bid.start_price)}</span></p>
          </div>
        </div>

        {/* Giá của bạn / giá hiện tại */}
        <div className="grid grid-cols-2 gap-4 border-t border-luna-line/60 pt-4 lg:border-l lg:border-t-0 lg:pl-5 lg:pt-0">
          <PriceCell label="Giá của bạn" value={money(bid.my_bid_amount)} note={bid.auto_bid?.is_active ? 'Có đặt giá tự động' : 'Lượt đặt gần nhất'} />
          <PriceCell label={other.label} value={money(hammer)} note={other.note} accent={other.accent} />
        </div>

        {/* Trạng thái + cọc + hành động */}
        <div className="flex flex-col gap-3 border-t border-luna-line/60 pt-4 lg:border-l lg:border-t-0 lg:pl-5 lg:pt-0">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Pill tone={st.tone} icon={st.icon} dot={st.dot}>{st.label}</Pill>
            <span className="luna-num text-xs text-luna-body">
              {live ? (left.done ? 'Đang chốt kết quả…' : <span className="flex items-center gap-1 text-luna-text"><Icon name="hourglass_top" className="text-sm text-luna-primary" />còn {left.h > 0 && `${pad2(left.h)}:`}{pad2(left.m)}:{pad2(left.s)}</span>) : relativeDay(bid.end_time, true)}
            </span>
          </div>
          <p className={`flex items-center gap-1.5 text-xs ${dep.cls}`}>
            <Icon name={dep.icon} className="text-base" />
            {noDeposit ? dep.label : <>{dep.label}: <strong className="luna-num">{dep.sign}{hidden ? MASKED_AMOUNT : money(bid.deposit.required_amount)}</strong></>}
          </p>
          <BidAction bid={bid} href={href} />
        </div>
      </div>
    </li>
  )
}

function BidAction({ bid, href }: { bid: MyBid; href: string }) {
  const full = 'w-full !py-2'
  switch (bid.status) {
    case 'LEADING':
      return <Link to={href} className={`${btnPrimary} ${full}`}>Vào phòng đấu giá<Icon name="arrow_forward" className="text-base" /></Link>
    case 'OUTBID':
      return <Link to={href} className={`${full} inline-flex items-center justify-center gap-2 rounded-full bg-luna-danger px-5 text-xs font-bold uppercase tracking-wider text-luna-on-primary transition-colors hover:bg-luna-danger/90`}>Đặt giá lại<Icon name="open_in_full" className="text-base" /></Link>
    case 'WON':
      // Kết quả lô bị huỷ (cọc đã hoàn): chỉ xem lại phòng, không thanh toán
      if (bid.result_voided) return <Link to={href} className={`${btnGhost} ${full}`}>Xem kết quả phiên<Icon name="visibility" className="text-base" /></Link>
      // Đã thanh toán xong: chỉ còn xem đơn đấu giá
      if (bid.paid) return <Link to={`/buyer/orders/${encodeURIComponent(bid.auction_id)}`} className={`${btnGhost} ${full}`}>Xem đơn hàng<Icon name="receipt_long" className="text-base" /></Link>
      return <Link to={`${href}/pay`} className={`${btnPrimary} ${full}`}>Thanh toán<Icon name="payments" className="text-base" /></Link>
    default:
      return <Link to={href} className={`${btnGhost} ${full}`}>Xem kết quả phiên<Icon name="visibility" className="text-base" /></Link>
  }
}

function RowSkeletons() {
  return (
    <div className="flex flex-col gap-4" aria-hidden="true">
      {Array.from({ length: 3 }, (_, i) => (
        <div key={i} className="flex items-center gap-4 rounded-luna border border-luna-line bg-luna-elevated/40 p-5">
          <div className="size-24 rounded-luna-sm bg-luna-elevated motion-safe:animate-pulse" />
          <div className="flex flex-1 flex-col gap-2">
            <div className="h-4 w-1/2 rounded bg-luna-elevated motion-safe:animate-pulse" />
            <div className="h-3 w-1/3 rounded bg-luna-elevated motion-safe:animate-pulse" />
          </div>
        </div>
      ))}
    </div>
  )
}
