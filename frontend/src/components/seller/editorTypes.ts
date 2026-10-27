import type { SellerAuction } from '../../types/sellerAuction'

export interface InventoryItem {
  productId: string
  productName: string
  categoryId: string
  categoryName: string
  description: string
  price: number
  currency: string
  status: string
  imageUrl: string | null
  imageUrls: string[]
  stockQuantity: number
  hasActiveAuction: boolean
}

export type FormState = {
  selectedProductId: string | null
  title: string
  startingPrice: string
  increment: string
  startDate: string
  startClock: string
  endDate: string
  endClock: string
  reserve: string
  buyNow: string
  extended: boolean
  description: string
}

export const inputClass =
  'w-full rounded-md border border-zinc-700 bg-neutral-950 px-3.5 py-3 text-sm text-stone-100 outline-none transition focus:border-[#F2CA50]'

export const sectionClass = 'rounded-xl border border-zinc-800 bg-[#1C1B1B] p-5 sm:p-6'

export function dateTimeInputValue(value: string) {
  const date = new Date(value)
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString()
  return { date: local.slice(0, 10), time: local.slice(11, 16) }
}

export function defaultForm(): FormState {
  const start = new Date(Date.now() + 24 * 60 * 60_000)
  start.setMinutes(0, 0, 0)
  const end = new Date(start.getTime() + 24 * 60 * 60_000)
  const startFields = dateTimeInputValue(start.toISOString())
  const endFields = dateTimeInputValue(end.toISOString())
  return {
    selectedProductId: null, // Bắt buộc chọn đúng 1 sản phẩm khi tạo mới, không auto-select ngầm
    title: '',
    startingPrice: '',
    increment: '',
    startDate: startFields.date,
    startClock: startFields.time,
    endDate: endFields.date,
    endClock: endFields.time,
    reserve: '',
    buyNow: '',
    extended: true,
    description: '',
  }
}

export function auctionForm(products: InventoryItem[], auction: SellerAuction): FormState {
  const base = defaultForm()
  const dateStart = dateTimeInputValue(auction.start_time)
  const dateEnd = dateTimeInputValue(auction.end_time)
  const productId = auction.product_id
  const product = products.find((p) => p.productId === productId)

  return {
    ...base,
    selectedProductId: productId,
    title: auction.title,
    startingPrice: String(auction.starting_price ?? auction.estimate_low ?? ''),
    increment: String(
      auction.bid_increment ??
        (auction.starting_price ? Math.max(1, Math.round(auction.starting_price * 0.05)) : ''),
    ),
    startDate: dateStart.date,
    startClock: dateStart.time,
    endDate: dateEnd.date,
    endClock: dateEnd.time,
    reserve: auction.reserve_price != null && Number(auction.reserve_price) > 0 ? String(auction.reserve_price) : '',
    buyNow: auction.buy_now_price != null && Number(auction.buy_now_price) > 0 ? String(auction.buy_now_price) : '',
    extended: auction.extended_bidding !== undefined ? Boolean(auction.extended_bidding) : true,
    description: auction.description ?? product?.description ?? '',
  }
}

export function amount(value: string) {
  const parsed = Number(value.replace(/[,.\s]/g, ''))
  return Number.isFinite(parsed) ? parsed : 0
}
