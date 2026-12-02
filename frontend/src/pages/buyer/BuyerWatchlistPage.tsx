import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { BuyerLayout } from '../../components/buyer/BuyerLayout'
import { PageHeader, Pager } from '../../components/buyer/BuyerUi'
import { btnGhost, btnPrimary } from '../../components/buyer/buyerStyles'
import { AuctionCard, CardSkeletons } from '../../components/guest/LunaCards'
import { EmptyBlock } from '../../components/guest/LunaUi'
import { useAsync } from '../../components/guest/useAsync'
import { Icon } from '../../components/common/Icon'
import { useNow } from '../../hooks/useNow'
import { liveAuctionService } from '../../services/liveAuctionService'
import { getErrorMessage } from '../../services/apiError'
import type { WatchlistParams } from '../../types/liveAuction'

const PAGE_SIZE = 12

const STATES: { key: string; label: string; tab?: WatchlistParams['tab'] }[] = [
  { key: '', label: 'Tất cả' },
  { key: 'dang-dien-ra', label: 'Đang diễn ra', tab: 'LIVE_NOW' },
  { key: 'sap-dien-ra', label: 'Sắp diễn ra', tab: 'UPCOMING' },
  { key: 'da-ket-thuc', label: 'Đã kết thúc', tab: 'ENDED' },
]

/** Phiên đang theo dõi: các phiên Buyer đã bấm trái tim trên thẻ lot (GET /watchlist). */
export function BuyerWatchlistPage() {
  return (
    <BuyerLayout title="Phiên đang theo dõi">
      <Watchlist />
    </BuyerLayout>
  )
}

function Watchlist() {
  const [params, setParams] = useSearchParams()
  const state = STATES.find((s) => s.key === (params.get('trang-thai') ?? '')) ?? STATES[0]
  const page = Math.max(1, Number(params.get('trang')) || 1)
  const now = useNow(1000)
  const [tick, setTick] = useState(0)
  const [removed, setRemoved] = useState<Set<string>>(new Set())
  const [toast, setToast] = useState('')

  const query: WatchlistParams = { tab: state.tab, page, page_size: PAGE_SIZE }
  const list = useAsync(() => liveAuctionService.watchlist(query), `${JSON.stringify(query)}-${tick}`)
  const items = (list.data?.items ?? []).filter((l) => !removed.has(l.auction_id))
  const total = Math.max(0, (list.data?.total ?? 0) - removed.size)

  useEffect(() => {
    if (!toast) return
    const t = window.setTimeout(() => setToast(''), 2500)
    return () => window.clearTimeout(t)
  }, [toast])

  const update = (patch: Record<string, string | null>) => {
    setParams((prev) => {
      const next = new URLSearchParams(prev)
      for (const [k, v] of Object.entries(patch)) {
        if (v) next.set(k, v)
        else next.delete(k)
      }
      return next
    }, { replace: true })
    setRemoved(new Set())
  }

  // Bỏ theo dõi: ẩn thẻ ngay, lỗi thì hiện lại
  const unwatch = async (auctionId: string) => {
    setRemoved((r) => new Set(r).add(auctionId))
    try {
      await liveAuctionService.removeFromWatchlist(auctionId)
      setToast('Đã bỏ khỏi danh sách theo dõi.')
    } catch (err) {
      setRemoved((r) => { const n = new Set(r); n.delete(auctionId); return n })
      setToast(getErrorMessage(err))
    }
  }

  const grid = 'grid grid-cols-1 gap-5 sm:grid-cols-2 2xl:grid-cols-3'

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        trail={['Trang chủ', 'Phiên đang theo dõi']}
        title="Phiên đang theo dõi"
        text="Các phiên bạn đã bấm trái tim. Bấm lại trái tim trên thẻ để bỏ theo dõi."
      />

      <div role="group" aria-label="Trạng thái phiên" className="flex flex-wrap gap-2">
        {STATES.map((s) => (
          <button key={s.key || 'tat-ca'} type="button" aria-pressed={state.key === s.key} onClick={() => update({ 'trang-thai': s.key || null, trang: null })}
            className={`rounded-full border px-4 py-1.5 text-xs font-semibold transition-colors ${state.key === s.key ? 'border-luna-primary bg-luna-primary text-luna-on-primary' : 'border-luna-line bg-luna-card text-luna-body hover:text-luna-primary'}`}>
            {s.label}
          </button>
        ))}
      </div>

      {list.loading && !list.data ? (
        <CardSkeletons count={3} cls="h-[28rem]" grid={grid} />
      ) : list.error ? (
        <EmptyBlock icon="cloud_off" title="Chưa tải được danh sách theo dõi" text={list.error}>
          <button type="button" onClick={() => setTick((n) => n + 1)} className={btnPrimary}>Thử lại</button>
        </EmptyBlock>
      ) : items.length === 0 ? (
        <EmptyBlock icon="favorite" title={state.tab ? `Không có phiên ${state.label.toLowerCase()} đang theo dõi` : 'Bạn chưa theo dõi phiên nào'}
          text="Bấm trái tim trên thẻ phiên ở trang Đấu giá để lưu lại và xem nhanh tại đây.">
          {state.tab
            ? <button type="button" onClick={() => update({ 'trang-thai': null, trang: null })} className={btnGhost}>Xem tất cả</button>
            : <Link to="/buyer/auctions" className={btnPrimary}><Icon name="gavel" className="text-base" />Khám phá đấu giá</Link>}
        </EmptyBlock>
      ) : (
        <div className={`${grid} transition-opacity ${list.loading ? 'pointer-events-none opacity-50' : ''}`}>
          {items.map((lot) => (
            <AuctionCard key={lot.auction_id} lot={lot} now={now} href={`/auction/${encodeURIComponent(lot.auction_id)}`}
              watch={{ active: true, onToggle: () => void unwatch(lot.auction_id) }} />
          ))}
        </div>
      )}

      {total > 0 && !list.error && (
        <Pager page={page} totalPages={Math.max(1, Math.ceil(total / PAGE_SIZE))} total={total} shown={items.length} size={PAGE_SIZE} unit="phiên"
          onChange={(p) => update({ trang: p > 1 ? String(p) : null })} />
      )}

      {toast && (
        <div role="status" className="fixed bottom-6 left-1/2 z-50 flex -translate-x-1/2 items-center gap-2 rounded-full border border-luna-primary/40 bg-luna-card/95 px-5 py-2.5 text-sm text-luna-text shadow-2xl backdrop-blur transition-[opacity,translate] duration-400 ease-[ease] starting:opacity-0 motion-safe:starting:translate-y-full">
          <Icon name="favorite" className="text-base text-luna-danger" />{toast}
        </div>
      )}
    </div>
  )
}
