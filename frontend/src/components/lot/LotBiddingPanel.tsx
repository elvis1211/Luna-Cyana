import { useState, type ReactNode } from 'react'
import { useCountdown } from '../../hooks/useCountdown'
import { getErrorMessage } from '../../services/apiError'
import { autoBidService } from '../../services/autoBidService'
import { depositService } from '../../services/depositService'
import { formatOpenDate } from '../../utils/auctionTime'
import { formatUsd, formatUsd2, pad2 } from '../../utils/format'
import { ConfirmBidModal, type BidLot } from '../live-auction/ConfirmBidModal'
import { Alert } from '../common/Alert'
import { Icon } from '../common/Icon'
import type { AuctionDetail } from '../../types/auction'
import type { AutoBidDetail } from '../../types/autoBid'
import type { AuctionBidsResponse, NextMinimumBid } from '../../types/bid'
import type { DepositRequirement } from '../../types/deposit'

/** Dữ liệu "sống" của lot — làm mới định kỳ và sau mỗi thao tác */
export interface LotLiveData {
  bids: AuctionBidsResponse | null
  next: NextMinimumBid | null
  deposit: DepositRequirement | null
  autoBid: AutoBidDetail | null
}

const usd2 = formatUsd2
const plain = new Intl.NumberFormat('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
/** 10_000 -> "$10k", 1_500_000 -> "$1.5M" */
const shortUsd = (n: number) =>
  n >= 1_000_000 ? `$${+(n / 1_000_000).toFixed(2)}M` : n >= 1_000 ? `$${+(n / 1_000).toFixed(1)}k` : `$${n}`

const newKey = () =>
  typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2)}`

const tile = 'rounded-[2px] border border-white/5 bg-[#1c1c1c]'
const eyebrow = 'text-[11.5px] uppercase tracking-[0.02em] text-(--nx-text-subtle)'
const goldBtn =
  'flex h-9 w-full items-center justify-center gap-2 rounded-[2px] bg-(--nx-secondary) text-[13px] font-semibold uppercase tracking-[0.08em] text-(--nx-on-primary) transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:brightness-100'

/**
 * Cột "Saleroom Bidding" của trang chi tiết lot.
 * Đặt giá tay: mở modal Confirm Your Bid (khóa cọc nếu cần -> POST /bids/place-bid).
 * Auto bid: PUT / DELETE /auto-bids/{auction_id} (khóa cọc trước nếu chưa đăng ký).
 */
export function LotBiddingPanel({
  auction,
  live,
  lot,
  onChanged,
}: {
  auction: AuctionDetail
  live: LotLiveData
  lot: BidLot
  onChanged: () => Promise<void>
}) {
  const countdown = useCountdown(auction.status === 'ACTIVE' ? auction.end_time : undefined)
  const isOpen = auction.status === 'ACTIVE' && !!countdown && !countdown.done
  const isClosed = auction.status === 'ENDED' || auction.status === 'CANCELLED' || (auction.status === 'ACTIVE' && !!countdown?.done)

  const log = live.bids?.data ?? []
  const leader = log[0]
  const mine = log.find((b) => b.is_mine)
  const iLead = leader?.is_mine === true
  const currentPrice = live.next?.current_price ?? auction.current_price
  const [confirmAmount, setConfirmAmount] = useState<number | null>(null)

  const headlineLabel = isClosed ? 'Hammer price' : auction.status === 'SCHEDULED' ? 'Starting reserve' : 'Current highest bid'
  const headline = auction.status === 'SCHEDULED' ? auction.starting_price : currentPrice

  let status: { text: string; tone: string }
  if (isClosed) {
    status = iLead
      ? { text: `Lot won (${mine?.bidder_alias.replace('Paddle ', '')})`, tone: 'text-(--nx-secondary)' }
      : { text: mine ? 'Not successful' : 'Saleroom closed', tone: 'text-(--nx-text-muted)' }
  } else if (iLead) {
    status = { text: `Leading bidder (${leader.bidder_alias.replace('Paddle ', '')})`, tone: 'text-(--nx-secondary)' }
  } else if (mine) {
    status = { text: 'Outbid — action required', tone: 'text-(--nx-error)' }
  } else if (live.deposit?.is_registered) {
    status = { text: 'Registered · no bids yet', tone: 'text-white' }
  } else {
    status = { text: 'Not yet registered', tone: 'text-(--nx-text-muted)' }
  }

  return (
    <aside aria-label="Saleroom bidding" className="relative overflow-hidden rounded-[5px] border border-(--nx-primary)/45 bg-[#161616] lg:sticky lg:top-6">
      <div className="absolute inset-x-0 top-0 h-1 bg-(--nx-secondary)" />
      <div className="flex flex-col gap-4 px-4 pb-4 pt-6">
        {/* ── Tiêu đề + đồng hồ ── */}
        <div className="flex items-center justify-between gap-3">
          <h2 className="flex items-center gap-2 font-display text-[26px] leading-8 text-(--nx-text)">
            <Icon name="gavel" className="text-[22px]! text-(--nx-secondary)" /> Saleroom Bidding
          </h2>
          <span className="flex h-[26px] shrink-0 items-center gap-1.5 rounded-[2px] border border-white/10 bg-[#1c1c1c] px-2 text-xs tabular-nums text-(--nx-secondary)">
            <span className={`size-2 rounded-full ${isOpen ? 'animate-pulse bg-(--nx-secondary)' : 'bg-(--nx-text-faint)'}`} />
            {isOpen && countdown
              ? `${pad2(countdown.h)}h ${pad2(countdown.m)}m ${pad2(countdown.s)}s`
              : auction.status === 'SCHEDULED'
                ? `Opens ${formatOpenDate(auction.start_time)}`
                : auction.status === 'CANCELLED'
                  ? 'Cancelled'
                  : 'Closed'}
          </span>
        </div>

        {/* ── Giá cao nhất ── */}
        <div className={`${tile} flex flex-col p-3`}>
          <div className="flex items-center justify-between pt-1">
            <span className="text-xs font-medium uppercase tracking-[0.02em] text-(--nx-text-muted)">{headlineLabel}</span>
            {live.bids && <span className="text-[11px] uppercase text-(--nx-text-subtle)">Total bids: {live.bids.total_bids}</span>}
          </div>
          <div className="mt-3 flex items-end justify-between gap-2">
            <span className="font-display text-[36px] font-semibold leading-10 text-(--nx-secondary) tabular-nums">{usd2(headline)}</span>
            <span className="pb-1 text-[13px] text-(--nx-text-subtle)">USD</span>
          </div>
          {leader && auction.status !== 'SCHEDULED' && (
            <div className={`mt-3 flex h-9 items-center justify-between gap-2 rounded-[2px] border px-2.5 ${iLead ? 'border-(--nx-primary)/60 bg-(--nx-primary)/5' : 'border-white/10 bg-black/30'}`}>
              <span className="flex items-center gap-2 text-[13px] font-medium uppercase tracking-[0.02em] text-(--nx-text)">
                <Icon name={iLead ? 'check_circle' : 'person'} className="text-base! text-(--nx-secondary)" />
                {isClosed ? 'Won by' : 'Leading'}: {leader.bidder_alias}
              </span>
              {iLead ? (
                <span className="text-[11px] font-bold uppercase text-(--nx-secondary)">You are highest</span>
              ) : mine && !isClosed ? (
                <span className="text-[11px] font-bold uppercase text-(--nx-error)">You were outbid</span>
              ) : null}
            </div>
          )}
        </div>

        {/* ── Đăng ký / cọc ── */}
        <div className="grid grid-cols-2 gap-4 border-b border-white/10 pb-4">
          <div className={`${tile} flex flex-col gap-1.5 px-3 py-3`}>
            <span className={eyebrow}>Bidding eligibility</span>
            <span className="flex items-center gap-1 text-sm text-(--nx-text)">
              <Icon name={live.deposit?.is_registered ? 'verified_user' : 'shield'} className="text-[15px]! text-(--nx-secondary)" />
              {live.deposit ? (live.deposit.is_registered ? 'Registered' : live.deposit.is_sufficient ? 'Eligible' : 'Top-up needed') : '—'}
            </span>
          </div>
          <div className={`${tile} flex flex-col gap-1.5 px-3 py-3`}>
            <span className={eyebrow}>Escrow deposit</span>
            <span className="text-sm text-(--nx-text) tabular-nums">
              {live.deposit ? `${usd2(live.deposit.required_amount)} ${live.deposit.currency}` : '—'}
            </span>
          </div>
        </div>

        {isOpen && live.next ? (
          <>
            {/* key: giá đổi (bid mới) -> mức chọn quay về mức tối thiểu mới */}
            <ManualBid key={live.next.current_price} next={live.next} leading={iLead} onPlace={setConfirmAmount} />
            <div className="border-t border-white/10 pt-3 text-center text-[11px] uppercase tracking-[0.06em] text-(--nx-text-subtle)">
              Or automate
            </div>
            <AutoBid
              auctionId={auction.auction_id}
              autoBid={live.autoBid}
              next={live.next}
              deposit={live.deposit}
              onChanged={onChanged}
            />
          </>
        ) : (
          <div className={`${tile} p-4 text-sm leading-6 text-(--nx-text-muted)`}>
            {auction.status === 'SCHEDULED'
              ? `Bidding opens ${formatOpenDate(auction.start_time)}. Register your escrow deposit once the saleroom is live.`
              : auction.status === 'CANCELLED'
                ? 'This lot has been withdrawn from sale. Any locked deposits are refunded to your wallet.'
                : 'Bidding for this lot has closed. The hammer price above is final and subject to settlement.'}
          </div>
        )}

        {/* ── Trạng thái của bạn ── */}
        <div className="mt-1 flex min-h-[38px] items-center gap-3 rounded-[2px] bg-[#0e0e0e] px-2.5 py-2 text-[13px]">
          <span className="size-2.5 shrink-0 rounded-full bg-(--nx-secondary)" />
          <span className="text-(--nx-text)">Your Saleroom Status:</span>
          <span className={`ml-auto text-right text-xs font-bold uppercase tracking-[0.02em] ${status.tone}`}>{status.text}</span>
        </div>
      </div>

      {confirmAmount !== null && (
        <ConfirmBidModal
          item={lot}
          bidAmount={confirmAmount}
          onClose={() => setConfirmAmount(null)}
          onPlaced={() => void onChanged()}
        />
      )}
    </aside>
  )
}

/** Khối "Manual Bidding": chọn mức giá (−/+ theo bước giá, +1×/2×/5× bước, MIN) rồi mở modal xác nhận */
function ManualBid({ next, leading, onPlace }: { next: NextMinimumBid; leading: boolean; onPlace: (amount: number) => void }) {
  const min = next.next_minimum_bid
  const inc = next.bid_increment
  // null = theo mức tối thiểu hiện tại (tự tăng khi có bid mới)
  const [draft, setDraft] = useState<number | null>(null)
  const amount = draft ?? min
  const tooLow = amount < min

  const quick = [inc, 2 * inc, 5 * inc]
  const stepBtn =
    'grid h-[34px] w-[49px] shrink-0 place-items-center rounded-[2px] border bg-[#1c1c1c] text-(--nx-text) transition hover:border-white/30 disabled:cursor-not-allowed disabled:text-(--nx-text-faint) disabled:hover:border-white/5'

  return (
    <section aria-label="Manual bidding" className="flex flex-col">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="flex items-center gap-1.5 text-[15px] font-semibold text-(--nx-text)">
            <Icon name="touch_app" className="text-lg! text-(--nx-secondary)" /> Manual Bidding
          </h3>
          <p className="mt-1 max-w-[245px] text-xs leading-[17px] text-(--nx-text-subtle)">Personally select and submit each saleroom bid.</p>
        </div>
        <div className="shrink-0 text-right text-xs leading-[22px]">
          <div className="text-(--nx-text-subtle)">Next valid:</div>
          <div className="font-semibold text-(--nx-secondary) tabular-nums">{usd2(min)}</div>
        </div>
      </div>

      <div className="mt-3 flex items-center gap-2">
        <button type="button" aria-label="Decrease bid" className={`${stepBtn} border-white/5`} disabled={amount <= min} onClick={() => setDraft(Math.max(min, amount - inc))}>
          <Icon name="remove" className="text-xl!" />
        </button>
        <label className={`flex h-[46px] min-w-0 flex-1 items-center gap-2 rounded-[2px] border bg-[#0e0e0e] px-3 ${tooLow ? 'border-(--nx-error)/70' : 'border-white/10 focus-within:border-(--nx-primary)/70'}`}>
          <span className="text-lg text-(--nx-text-subtle)">$</span>
          <input
            inputMode="numeric"
            aria-label="Bid amount in USD"
            value={plain.format(amount)}
            onChange={(e) => {
              const digits = e.target.value.split('.')[0].replace(/\D/g, '')
              setDraft(digits ? Number(digits) : 0)
            }}
            className="min-w-0 flex-1 bg-transparent text-[21px] font-medium text-(--nx-text) tabular-nums outline-none"
          />
          <span className="text-[11px] text-(--nx-text-subtle)">USD</span>
        </label>
        <button type="button" aria-label="Increase bid" className={`${stepBtn} border-white/15`} onClick={() => setDraft(amount + inc)}>
          <Icon name="add" className="text-xl!" />
        </button>
      </div>

      <div className="mt-2.5 grid grid-cols-[1fr_1fr_1fr_42px] gap-2">
        {quick.map((q) => (
          <button key={q} type="button" onClick={() => setDraft(amount + q)} className="h-9 rounded-[2px] border border-white/10 bg-[#1c1c1c] text-sm text-(--nx-text) transition hover:border-(--nx-primary)/60">
            +{shortUsd(q)}
          </button>
        ))}
        <button type="button" onClick={() => setDraft(null)} className="h-9 rounded-[2px] border border-white/10 bg-[#1c1c1c] text-[11px] uppercase text-(--nx-text-subtle) transition hover:border-white/30 hover:text-white">
          Min
        </button>
      </div>

      <p className={`mt-3 text-xs leading-[22px] ${tooLow ? 'text-(--nx-error)' : 'text-(--nx-text-subtle)'}`}>
        Minimum permitted bid: <span className="text-(--nx-text)">{usd2(min)} USD</span> (Increment: {usd2(inc)}).
      </p>

      <button type="button" className={`mt-3 ${goldBtn}`} disabled={leading || tooLow} onClick={() => onPlace(amount)}>
        <Icon name="gavel" className="text-[17px]!" />
        {leading ? 'You are the highest bidder' : `Place bid of ${usd2(amount)}`}
      </button>
      <p className="mt-3 px-2 text-center text-[11.5px] leading-[22px] text-(--nx-text-subtle)">
        Bids placed are legally binding saleroom contracts subject to NEXUS Conditions of Sale.
      </p>
    </section>
  )
}

/** Khối "Auto Bid" (proxy bidding): xem trần / bước giá, bật, sửa, tắt */
function AutoBid({
  auctionId,
  autoBid,
  next,
  deposit,
  onChanged,
}: {
  auctionId: string
  autoBid: AutoBidDetail | null
  next: NextMinimumBid
  deposit: DepositRequirement | null
  onChanged: () => Promise<void>
}) {
  const inc = next.bid_increment
  const active = autoBid?.status === 'ACTIVE'
  const limited = autoBid?.status === 'LIMIT_EXCEEDED'
  const [editing, setEditing] = useState(false)
  const [max, setMax] = useState(0)
  const [step, setStep] = useState(inc)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [depositKey] = useState(newKey)

  const steps = Array.from(new Set([inc, 2 * inc, 5 * inc, ...(autoBid ? [autoBid.bid_increment] : [])])).sort((a, b) => a - b)
  const minCeiling = next.next_minimum_bid
  const needsDeposit = !!deposit && !deposit.is_registered

  const openEditor = () => {
    setMax(autoBid && autoBid.max_bid_amount > minCeiling ? autoBid.max_bid_amount : minCeiling + 5 * inc)
    setStep(autoBid && autoBid.bid_increment >= inc ? autoBid.bid_increment : inc)
    setError('')
    setEditing(true)
  }

  const run = async (action: () => Promise<unknown>) => {
    setBusy(true)
    setError('')
    try {
      await action()
      await onChanged()
      setEditing(false)
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  const save = () =>
    run(async () => {
      if (needsDeposit) await depositService.register(auctionId, depositKey)
      await autoBidService.upsert(auctionId, { max_bid_amount: max, bid_increment: step })
    })
  const deactivate = () => run(() => autoBidService.deactivate(auctionId))

  const chipBase = 'flex h-[26px] shrink-0 items-center gap-1.5 rounded-[2px] border px-2 text-[11px] uppercase'
  const chip: ReactNode = active ? (
    <span className={`${chipBase} border-(--nx-primary)/70 bg-(--nx-primary)/10 text-(--nx-secondary)`}>
      <span className="size-1.5 rounded-full bg-(--nx-secondary)" /> Active
    </span>
  ) : limited ? (
    <span className={`${chipBase} border-(--nx-error)/50 bg-(--nx-error)/10 text-(--nx-error)`}>Limit reached</span>
  ) : (
    <span className={`${chipBase} border-white/15 text-(--nx-text-subtle)`}>Off</span>
  )

  const progress = autoBid ? Math.min(100, Math.round((next.current_price / autoBid.max_bid_amount) * 100)) : 0
  const field = 'h-10 w-full rounded-[2px] border border-white/15 bg-[#0e0e0e] px-3 text-sm text-white tabular-nums outline-none focus:border-(--nx-primary)'

  return (
    <section aria-label="Auto bid" className="flex flex-col gap-3 rounded-[2px] border border-white/10 bg-[#1c1c1c] p-3.5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="flex items-center gap-1.5 text-[15px] font-semibold text-(--nx-text)">
            <Icon name="bolt" className="text-lg! text-(--nx-secondary)" /> Auto Bid
          </h3>
          <p className="mt-1 max-w-[235px] text-xs leading-[17px] text-(--nx-text-subtle)">Automatically place bids on your behalf up to your maximum bid limit.</p>
        </div>
        {chip}
      </div>

      {editing ? (
        <div className="flex flex-col gap-3">
          <label className="flex flex-col gap-1.5">
            <span className={eyebrow}>Maximum ceiling (USD)</span>
            <input
              inputMode="numeric"
              value={plain.format(max)}
              onChange={(e) => {
                const digits = e.target.value.split('.')[0].replace(/\D/g, '')
                setMax(digits ? Number(digits) : 0)
              }}
              className={field}
            />
            <span className={`text-[11px] ${max < minCeiling ? 'text-(--nx-error)' : 'text-(--nx-text-subtle)'}`}>
              Must be at least {usd2(minCeiling)}.
            </span>
          </label>
          <label className="flex flex-col gap-1.5">
            <span className={eyebrow}>Step increment</span>
            <select value={step} onChange={(e) => setStep(Number(e.target.value))} className={field}>
              {steps.map((s) => (
                <option key={s} value={s} className="bg-[#1b1b1b]">
                  {usd2(s)}
                </option>
              ))}
            </select>
          </label>
          {needsDeposit && deposit && (
            <p className="text-[11px] leading-5 text-(--nx-text-muted)">
              Activating locks your {usd2(deposit.required_amount)} escrow deposit for this lot.
            </p>
          )}
          {error && <Alert>{error}</Alert>}
          <div className="grid grid-cols-2 gap-2">
            <button type="button" onClick={() => setEditing(false)} disabled={busy} className="h-10 rounded-xs border border-white/20 text-xs uppercase tracking-[0.08em] text-white transition hover:bg-white/5 disabled:opacity-50">
              Cancel
            </button>
            <button type="button" onClick={() => void save()} disabled={busy || max < minCeiling || (!!deposit && !deposit.is_sufficient)} className={`${goldBtn} h-10! text-xs!`}>
              {busy ? <Icon name="progress_activity" className="animate-spin text-base!" /> : active ? 'Save' : 'Activate'}
            </button>
          </div>
          {active && (
            <button type="button" onClick={() => void deactivate()} disabled={busy} className="text-[11px] uppercase tracking-[0.08em] text-(--nx-error) underline-offset-2 hover:underline disabled:opacity-50">
              Deactivate auto bid
            </button>
          )}
        </div>
      ) : autoBid && (active || limited) ? (
        <div className="flex flex-col rounded-[2px] border border-white/15 bg-[#161616] px-2.5 pt-3">
          <div className="flex items-start justify-between gap-3 text-[13px] leading-[22px]">
            <span className="uppercase text-(--nx-text)">
              Maximum ceiling:{' '}
              <b className="font-semibold text-(--nx-secondary) tabular-nums">
                {usd2(autoBid.max_bid_amount)} USD
              </b>
            </span>
            <span className="shrink-0 text-right text-(--nx-text)">
              Step:
              <br />
              {formatUsd(autoBid.bid_increment)}
            </span>
          </div>
          <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-[#0e0e0e]" role="progressbar" aria-valuenow={progress} aria-valuemin={0} aria-valuemax={100} aria-label="Current price against your ceiling">
            <div className={`h-full rounded-full ${limited ? 'bg-(--nx-error)' : 'bg-(--nx-secondary)'}`} style={{ width: `${progress}%` }} />
          </div>
          <div className="mt-3 flex items-center justify-between gap-2 border-t border-white/10 py-2.5 text-[11px]">
            <span className="text-(--nx-text-subtle)">{limited ? 'Ceiling exceeded — raise it to stay in' : 'System defends lead up to ceiling'}</span>
            <button type="button" onClick={openEditor} className="shrink-0 uppercase text-(--nx-secondary) underline underline-offset-2 hover:text-white">
              Manage auto bid
            </button>
          </div>
        </div>
      ) : (
        <button type="button" onClick={openEditor} className="h-9 rounded-[2px] border border-(--nx-primary)/50 text-xs font-medium uppercase tracking-[0.08em] text-(--nx-secondary) transition hover:bg-(--nx-primary)/10">
          Set up auto bid
        </button>
      )}

      <p className="text-[11px] leading-[14px] text-(--nx-text-subtle)">
        NEXUS will bid on your behalf only when outbid, advancing by your selected increment up to your cap. Bids are never placed in excess of necessity.
      </p>
    </section>
  )
}
