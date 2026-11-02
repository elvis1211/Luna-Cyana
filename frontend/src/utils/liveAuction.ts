// Cấu hình & helper hiển thị cho trang Live Auctions
import type { AuctionSort, AuctionTab, AuctionTabCounts, LotCondition } from '../types/liveAuction'
import { compactMoney } from './auctionTime'
import { pad2 } from './format'

/** `badge`: có hiển thị số lượng trên tab hay không (theo thiết kế) */
export const TABS: { key: AuctionTab; label: string; count: keyof AuctionTabCounts; badge: boolean }[] = [
  { key: 'LIVE_NOW', label: 'Live Now', count: 'live_now', badge: true },
  { key: 'ENDING_SOON', label: 'Ending Soon', count: 'ending_soon', badge: true },
  { key: 'UPCOMING', label: 'Upcoming', count: 'upcoming', badge: true },
  { key: 'MOST_POPULAR', label: 'Most Popular', count: 'most_popular', badge: false },
  { key: 'ENDED', label: 'Ended', count: 'ended', badge: false },
]

export type PriceRangeKey = 'ANY' | '50K_PLUS' | 'UNDER_500K' | '500K_2M' | '2M_PLUS' | 'CUSTOM'

export const PRICE_RANGES: { key: Exclude<PriceRangeKey, 'CUSTOM'>; label: string; min?: number; max?: number }[] = [
  { key: 'ANY', label: 'Any Price' },
  { key: '50K_PLUS', label: '≥ 50K ₫', min: 50_000 },
  { key: 'UNDER_500K', label: 'Under 500K ₫', max: 500_000 },
  { key: '500K_2M', label: '500K – 2M ₫', min: 500_000, max: 2_000_000 },
  { key: '2M_PLUS', label: '≥ 2M ₫', min: 2_000_000 },
]

export const CONDITIONS: { key: LotCondition; label: string }[] = [
  { key: 'EXCELLENT', label: 'Excellent' },
  { key: 'VERY_GOOD', label: 'Very Good' },
  { key: 'GOOD', label: 'Good' },
]

export const SORTS: { key: AuctionSort; label: string }[] = [
  { key: 'ENDING_SOONEST', label: 'Ending soonest' },
  { key: 'NEWLY_LISTED', label: 'Newly listed' },
  { key: 'PRICE_DESC', label: 'Price: high to low' },
  { key: 'PRICE_ASC', label: 'Price: low to high' },
  { key: 'MOST_BIDS', label: 'Most bids' },
]

export const PAGE_SIZES = [12, 24, 48]

/** Dưới mốc này lot ACTIVE hiển thị nhãn CLOSING (đỏ) */
export const CLOSING_MS = 3_600_000

/** 900_000 -> "900K ₫" */
export const shortUsd = (n: number) => `${compactMoney(n)} ₫`

/** "02h 14m 09s" */
export function hms(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000))
  return `${pad2(Math.floor(s / 3600))}h ${pad2(Math.floor((s % 3600) / 60))}m ${pad2(s % 60)}s`
}

/** "1d 08h" / "05h 12m" */
export function dhm(ms: number): string {
  const m = Math.max(0, Math.floor(ms / 60_000))
  const d = Math.floor(m / 1440)
  const h = Math.floor((m % 1440) / 60)
  return d > 0 ? `${d}d ${pad2(h)}h` : `${pad2(h)}h ${pad2(m % 60)}m`
}
