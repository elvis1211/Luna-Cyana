import { useEffect, useMemo, useState } from 'react'
import type { ReactNode } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { Alert } from '../components/common/Alert'
import { Icon } from '../components/common/Icon'
import { Navbar } from '../components/layout/Navbar'
import { Footer } from '../components/layout/Footer'
import { ProductImage } from '../components/common/ProductImage'
import { productService } from '../services/productService'
import { sellerAuctionService } from '../services/sellerAuctionService'
import { getErrorMessage } from '../services/apiError'
import { formatVnd } from '../utils/format'
import type { SellerAuction, SellerAuctionUpsertPayload } from '../types/sellerAuction'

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

type FormState = {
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

const inputClass =
  'w-full rounded-md border border-zinc-700 bg-neutral-950 px-3.5 py-3 text-sm text-stone-100 outline-none transition focus:border-[#F2CA50]'
const sectionClass = 'rounded-xl border border-zinc-800 bg-[#1C1B1B] p-5 sm:p-6'

function dateTimeInputValue(value: string) {
  const date = new Date(value)
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString()
  return { date: local.slice(0, 10), time: local.slice(11, 16) }
}

function defaultForm(): FormState {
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

function auctionForm(products: InventoryItem[], auction: SellerAuction): FormState {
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

function amount(value: string) {
  const parsed = Number(value.replace(/[,.\s]/g, ''))
  return Number.isFinite(parsed) ? parsed : 0
}

export function SellerAuctionEditorPage() {
  const { auctionId } = useParams()
  const navigate = useNavigate()
  const editing = Boolean(auctionId)

  const [products, setProducts] = useState<InventoryItem[]>([])
  const [form, setForm] = useState<FormState | null>(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [search, setSearch] = useState('')
  const [activeImageIndex, setActiveImageIndex] = useState(0)
  const [imagesCache, setImagesCache] = useState<Record<string, string[]>>({})

  useEffect(() => {
    let alive = true
    Promise.all([
      productService.myProducts({ size: 100 }).catch(() => productService.list()),
      auctionId ? sellerAuctionService.getAuctionDetail(auctionId) : Promise.resolve(null),
    ])
      .then(([inventory, auction]) => {
        if (!alive) return
        const rawItems = (inventory?.items ?? []) as unknown as Array<Record<string, unknown>>
        const items: InventoryItem[] = rawItems
          .map((item) => {
            const rawImg = (item.imageUrl as string | null) ?? (item.primary_image_url as string | null) ?? null
            const rawUrls = Array.isArray(item.image_urls)
              ? (item.image_urls as string[])
              : Array.isArray(item.imageUrls)
                ? (item.imageUrls as string[])
                : rawImg
                  ? [rawImg]
                  : []

            return {
              productId: String(item.productId ?? item.product_id ?? ''),
              productName: String(item.productName ?? item.product_name ?? ''),
              categoryId: String(item.categoryId ?? item.category_name ?? ''),
              categoryName: String(item.category_name ?? item.categoryName ?? item.categoryId ?? ''),
              description: String(item.description ?? ''),
              price: typeof item.price === 'number' ? item.price : 0,
              currency: String(item.currency ?? 'VND'),
              status: String(item.status ?? 'ACTIVE'),
              imageUrl: rawImg,
              imageUrls: rawUrls,
              stockQuantity: typeof item.stockQuantity === 'number' ? item.stockQuantity : 1,
              hasActiveAuction: Boolean(item.has_active_auction ?? item.hasActiveAuction ?? false),
            }
          })
          .filter((item) => item.status === 'ACTIVE')

        if (editing && (!auction || (auction.status !== 'DRAFT' && auction.status !== 'SCHEDULED'))) {
          setError('This auction can no longer be edited.')
          return
        }

        // Đảm bảo sản phẩm của auction luôn có trong danh sách lựa chọn khi edit
        let finalItems = items
        if (auction && !items.some((p) => p.productId === auction.product_id)) {
          const fallbackProduct: InventoryItem = {
            productId: auction.product_id,
            productName: auction.title,
            categoryId: auction.category ?? '',
            categoryName: auction.category ?? '',
            description: auction.description ?? '',
            price: auction.starting_price ?? 0,
            currency: 'VND',
            status: 'ACTIVE',
            imageUrl: auction.image_url ?? null,
            imageUrls: auction.image_urls ?? (auction.image_url ? [auction.image_url] : []),
            stockQuantity: 1,
            hasActiveAuction: false,
          }
          finalItems = [fallbackProduct, ...items]
        }

        setProducts(finalItems)
        setForm(auction ? auctionForm(finalItems, auction) : defaultForm())

        // Nếu đang edit và auction có sẵn image_urls, lưu vào cache ảnh
        if (auction?.product_id && auction.image_urls && auction.image_urls.length > 0) {
          setImagesCache((prev) => ({ ...prev, [auction.product_id]: auction.image_urls! }))
        }
      })
      .catch((cause) => alive && setError(getErrorMessage(cause)))
      .finally(() => alive && setLoading(false))

    return () => {
      alive = false
    }
  }, [auctionId, editing])

  // Lấy sản phẩm đang được chọn (DUY NHẤT 1 SẢN PHẨM)
  const selectedProduct = useMemo(
    () => products.find((p) => p.productId === form?.selectedProductId) ?? null,
    [products, form?.selectedProductId],
  )

  // Danh sách ảnh của sản phẩm được chọn (gồm ảnh chính và các ảnh phụ)
  const currentProductImages = useMemo(() => {
    if (!selectedProduct) return []
    const cached = imagesCache[selectedProduct.productId]
    if (cached && cached.length > 0) return cached
    if (selectedProduct.imageUrls && selectedProduct.imageUrls.length > 0) return selectedProduct.imageUrls
    if (selectedProduct.imageUrl) return [selectedProduct.imageUrl]
    return []
  }, [selectedProduct, imagesCache])

  // Nếu sản phẩm được chọn chưa có trong cache, thử nạp chi tiết từ API để lấy đủ ảnh phụ
  useEffect(() => {
    if (!selectedProduct || imagesCache[selectedProduct.productId]) return

    let alive = true
    fetch(`/api/v1/product/${encodeURIComponent(selectedProduct.productId)}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!alive || !data?.images || !Array.isArray(data.images)) return
        const urls = data.images.map((img: { url: string }) => img.url).filter(Boolean)
        if (urls.length > 0) {
          setImagesCache((prev) => ({ ...prev, [selectedProduct.productId]: urls }))
        }
      })
      .catch(() => {
        // Fallback dùng ảnh sẵn có
      })

    return () => {
      alive = false
    }
  }, [selectedProduct, imagesCache])

  const visibleProducts = useMemo(() => {
    const q = search.trim().toLowerCase()
    const matching = products.filter((p) =>
      `${p.productName} ${p.productId} ${p.categoryName} ${p.categoryId}`.toLowerCase().includes(q),
    )
    return matching.sort((a, b) => {
      const aSel = a.productId === form?.selectedProductId ? 1 : 0
      const bSel = b.productId === form?.selectedProductId ? 1 : 0
      return bSel - aSel
    })
  }, [form?.selectedProductId, products, search])

  const setField = <K extends keyof FormState>(key: K, value: FormState[K]) =>
    setForm((current) => (current ? { ...current, [key]: value } : current))

  // Ngày hiện tại theo giờ local
  const todayStr = useMemo(() => {
    const now = new Date()
    const local = new Date(now.getTime() - now.getTimezoneOffset() * 60_000)
    return local.toISOString().slice(0, 10)
  }, [])

  // Giờ hiện tại theo giờ local (HH:mm)
  const currentClockStr = useMemo(() => {
    const now = new Date()
    const local = new Date(now.getTime() - now.getTimezoneOffset() * 60_000)
    return local.toISOString().slice(11, 16)
  }, [])

  const isStartTimePast = useMemo(() => {
    if (!form?.startDate || !form?.startClock) return false
    if (form.startDate < todayStr) return true
    if (form.startDate === todayStr && form.startClock < currentClockStr) return true
    return false
  }, [form?.startDate, form?.startClock, todayStr, currentClockStr])

  const isEndTimeInvalid = useMemo(() => {
    if (!form?.startDate || !form?.startClock || !form?.endDate || !form?.endClock) return false
    if (form.endDate < form.startDate) return true
    if (form.endDate === form.startDate && form.endClock <= form.startClock) return true
    return false
  }, [form?.startDate, form?.startClock, form?.endDate, form?.endClock])

  function handleStartDateChange(newDate: string) {
    setForm((current) => {
      if (!current) return current
      let updatedEnd = current.endDate
      if (newDate && (!current.endDate || current.endDate < newDate)) {
        updatedEnd = newDate
      }
      return {
        ...current,
        startDate: newDate,
        endDate: updatedEnd,
      }
    })
  }

  // Hành vi chọn DUY NHẤT 1 sản phẩm: click sản phẩm mới thì thay thế ngay sản phẩm cũ
  function handleSelectProduct(product: InventoryItem) {
    if (product.hasActiveAuction) return // Không cho phép chọn sản phẩm đang trong phiên đấu giá khác

    setForm((current) => {
      if (!current) return current
      const isNew = current.selectedProductId !== product.productId
      return {
        ...current,
        selectedProductId: product.productId,
        // Tự động điền tiêu đề nếu chưa nhập hoặc đang mang tên sản phẩm cũ
        title:
          isNew && (!current.title || products.some((p) => p.productName === current.title))
            ? product.productName
            : current.title,
        // Tự động điền mô tả nếu chưa có
        description:
          isNew && (!current.description || products.some((p) => p.description === current.description))
            ? product.description
            : current.description,
        // Tự động điền giá khởi điểm nếu chưa nhập
        startingPrice:
          isNew && !current.startingPrice && product.price > 0 ? String(product.price) : current.startingPrice,
        // Tự động gợi ý bước giá nếu chưa nhập
        increment:
          isNew && !current.increment && product.price > 0
            ? String(Math.max(10_000, Math.round(product.price * 0.05)))
            : current.increment,
      }
    })
    setActiveImageIndex(0) // Đặt lại ảnh xem trước về ảnh chính (vị trí đầu)
  }

  async function submit(status: 'DRAFT' | 'SCHEDULED') {
    if (!form) return
    if (!form.selectedProductId || !selectedProduct) {
      setError('Please select exactly 1 product from your inventory before proceeding.')
      return
    }

    const start = new Date(`${form.startDate}T${form.startClock}`)
    const end = new Date(`${form.endDate}T${form.endClock}`)

    if (
      !form.title.trim() ||
      amount(form.startingPrice) <= 0 ||
      amount(form.increment) <= 0 ||
      Number.isNaN(start.getTime()) ||
      Number.isNaN(end.getTime()) ||
      end <= start
    ) {
      setError('Please enter a title, positive starting price and bid increment, and an end time after the start time.')
      return
    }

    if (status === 'SCHEDULED' && start <= new Date()) {
      setError('Choose a future start date and time before publishing.')
      return
    }

    if (form.buyNow && amount(form.buyNow) <= amount(form.startingPrice)) {
      setError('Buy now price must be higher than the starting price.')
      return
    }

    setSaving(true)
    setError(null)

    const payload: SellerAuctionUpsertPayload = {
      // Chỉ gắn duy nhất 1 sản phẩm
      items: [{ product_id: selectedProduct.productId, quantity: 1 }],
      product_id: selectedProduct.productId,
      title: form.title.trim(),
      category: selectedProduct.categoryName || selectedProduct.categoryId,
      brand: selectedProduct.productName.split(' ').slice(0, 2).join(' '),
      location: 'Consigned to Nexus',
      lot_count: 1,
      format: 'TIMED',
      image_url: currentProductImages[0] ?? selectedProduct.imageUrl ?? null,
      image_urls: currentProductImages,
      starting_price: amount(form.startingPrice),
      bid_increment: amount(form.increment),
      start_time: start.toISOString(),
      end_time: end.toISOString(),
      reserve_price: form.reserve ? amount(form.reserve) : null,
      buy_now_price: form.buyNow ? amount(form.buyNow) : null,
      extended_bidding: form.extended,
      description: form.description,
    }

    try {
      const auction = editing
        ? await sellerAuctionService.updateAuction(auctionId!, payload, status)
        : await sellerAuctionService.createAuction(payload, status)
      navigate(`/seller/auction/${encodeURIComponent(auction.auction_id)}`)
    } catch (cause) {
      setError(getErrorMessage(cause))
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="min-h-screen bg-neutral-950 text-stone-200">
      <Navbar />

      <main className="mx-auto w-full max-w-[1280px] px-4 py-7 sm:px-8 lg:px-16">
        <Link
          to="/seller/auctions"
          className="inline-flex items-center gap-2 text-xs text-stone-400 transition hover:text-[#F2CA50]"
        >
          <Icon name="arrow_back" /> Back to My Auctions
        </Link>

        <header className="mb-8 mt-5">
          <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-[#F2CA50]">
            Seller Console · {editing ? 'Edit Auction' : 'Create Auction'}
          </p>
          <h1 className="mt-2 font-display text-4xl text-stone-100">{editing ? 'Edit Auction' : 'Create Auction'}</h1>
          <p className="mt-2 text-sm text-stone-400">
            Select an item from your inventory, configure auction terms, and preview your listing before saving.
          </p>
        </header>

        {error && (
          <div className="mb-5">
            <Alert>{error}</Alert>
          </div>
        )}

        {loading ? (
          <div className="animate-pulse rounded-xl bg-[#1C1B1B] p-10 text-sm text-stone-500">Loading inventory…</div>
        ) : !form ? (
          <div className="rounded-xl border border-zinc-800 bg-[#1C1B1B] p-6 text-sm text-stone-400">
            Unable to open auction editor.
          </div>
        ) : (
          <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_380px]">
            {/* Cột trái: Form nhập liệu 3 bước */}
            <div className="space-y-6">
              {/* Bước 1: Chọn ĐÚNG 1 sản phẩm từ kho */}
              <section className={sectionClass}>
                <SectionHeading
                  step="1"
                  title="Select 1 Item from Inventory"
                  subtitle="Choose the specific product from your inventory to put up for auction."
                />

                <label className="mt-5 flex items-center gap-2 rounded-md border border-zinc-800 bg-neutral-950 px-3.5 py-3 text-stone-500">
                  <Icon name="search" />
                  <input
                    value={search}
                    onChange={(event) => setSearch(event.target.value)}
                    placeholder="Search by product name or ID…"
                    className="min-w-0 flex-1 bg-transparent text-sm text-stone-100 outline-none"
                  />
                  {search && (
                    <button
                      type="button"
                      onClick={() => setSearch('')}
                      className="text-stone-500 hover:text-stone-300"
                      title="Clear search"
                    >
                      <Icon name="close" className="text-sm" />
                    </button>
                  )}
                </label>

                <div className="mt-4 max-h-[380px] space-y-2.5 overflow-y-auto pr-1">
                  {visibleProducts.map((product) => {
                    const isSelected = form.selectedProductId === product.productId
                    const isDisabled = product.hasActiveAuction

                    return (
                      <div
                        key={product.productId}
                        className={`rounded-lg border transition ${
                          isSelected
                            ? 'border-[#F2CA50] bg-[#F2CA50]/5 shadow-[0_0_15px_-3px_rgba(242,202,80,0.15)]'
                            : isDisabled
                              ? 'border-zinc-800/40 bg-neutral-900/40 opacity-60'
                              : 'border-zinc-800 hover:border-zinc-600 bg-neutral-950/60'
                        }`}
                      >
                        <button
                          type="button"
                          disabled={isDisabled}
                          onClick={() => handleSelectProduct(product)}
                          aria-pressed={isSelected}
                          className="flex w-full items-center gap-4 p-3.5 text-left transition disabled:cursor-not-allowed"
                        >
                          {/* Thumbnail ảnh chính */}
                          <div className="relative size-16 shrink-0 overflow-hidden rounded-md bg-neutral-900 border border-zinc-800">
                            <ProductImage src={product.imageUrl} alt={product.productName} />
                            {product.imageUrls.length > 1 && (
                              <span className="absolute bottom-1 right-1 rounded bg-black/80 px-1 py-0.5 text-[8px] font-semibold text-[#F2CA50]">
                                📷 {product.imageUrls.length}
                              </span>
                            )}
                          </div>

                          {/* Thông tin sản phẩm */}
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-sm font-medium text-stone-100">
                              {product.productName}
                            </span>
                            <span className="mt-1 block text-xs text-stone-400">
                              {product.productId} · {product.categoryName || product.categoryId}
                            </span>
                            <span className="mt-1 flex items-center gap-2 text-xs">
                              {product.price > 0 && (
                                <span className="text-[#F2CA50] font-medium">{formatVnd(product.price)}</span>
                              )}
                              {isDisabled && (
                                <span className="rounded bg-amber-500/10 px-1.5 py-0.5 text-[10px] text-amber-300 font-medium">
                                  In active auction
                                </span>
                              )}
                            </span>
                          </span>

                          {/* Icon chọn duy nhất (Radio) */}
                          <Icon
                            name={isSelected ? 'radio_button_checked' : 'radio_button_unchecked'}
                            className={`text-2xl transition ${
                              isSelected ? 'text-[#F2CA50]' : isDisabled ? 'text-zinc-700' : 'text-stone-600'
                            }`}
                          />
                        </button>
                      </div>
                    )
                  })}

                  {!visibleProducts.length && (
                    <p className="py-8 text-center text-sm text-stone-500">No matching inventory items found.</p>
                  )}
                </div>
              </section>

              {/* Bước 2: Auction Details */}
              <section className={sectionClass}>
                <SectionHeading step="2" title="Auction Details" subtitle="Set the opening bid and auction timeframe." />
                <div className="mt-5 grid gap-4 sm:grid-cols-2">
                  <Field label="Auction title" className="sm:col-span-2">
                    <input
                      value={form.title}
                      onChange={(event) => setField('title', event.target.value)}
                      placeholder="e.g., Patek Philippe Grand Complications 5270P"
                      className={inputClass}
                    />
                  </Field>
                  <Field label="Starting price (VND)">
                    <input
                      inputMode="numeric"
                      value={form.startingPrice}
                      onChange={(event) => setField('startingPrice', event.target.value)}
                      placeholder="e.g., 500,000,000"
                      className={inputClass}
                    />
                  </Field>
                  <Field label="Bid increment (VND)">
                    <input
                      inputMode="numeric"
                      value={form.increment}
                      onChange={(event) => setField('increment', event.target.value)}
                      placeholder="e.g., 10,000,000"
                      className={inputClass}
                    />
                  </Field>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Field label="Start date">
                      <div className="relative flex items-center">
                        <input
                          type="date"
                          min={todayStr}
                          value={form.startDate}
                          onChange={(event) => handleStartDateChange(event.target.value)}
                          className={`${inputClass} [color-scheme:dark] pr-10 cursor-pointer [&::-webkit-calendar-picker-indicator]:opacity-0 [&::-webkit-calendar-picker-indicator]:absolute [&::-webkit-calendar-picker-indicator]:inset-0 [&::-webkit-calendar-picker-indicator]:w-full [&::-webkit-calendar-picker-indicator]:h-full [&::-webkit-calendar-picker-indicator]:cursor-pointer`}
                        />
                        <span className="pointer-events-none absolute right-3 flex items-center text-[#F2CA50]">
                          <Icon name="calendar_month" className="text-xl" />
                        </span>
                      </div>
                    </Field>
                    <Field label="Start time">
                      <div className="relative flex items-center">
                        <input
                          type="time"
                          value={form.startClock}
                          onChange={(event) => setField('startClock', event.target.value)}
                          className={`${inputClass} [color-scheme:dark] pr-10 cursor-pointer [&::-webkit-calendar-picker-indicator]:opacity-0 [&::-webkit-calendar-picker-indicator]:absolute [&::-webkit-calendar-picker-indicator]:inset-0 [&::-webkit-calendar-picker-indicator]:w-full [&::-webkit-calendar-picker-indicator]:h-full [&::-webkit-calendar-picker-indicator]:cursor-pointer`}
                        />
                        <span className="pointer-events-none absolute right-3 flex items-center text-[#F2CA50]">
                          <Icon name="schedule" className="text-xl" />
                        </span>
                      </div>
                    </Field>
                  </div>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Field label="End date">
                      <div className="relative flex items-center">
                        <input
                          type="date"
                          min={form.startDate || todayStr}
                          value={form.endDate}
                          onChange={(event) => setField('endDate', event.target.value)}
                          className={`${inputClass} [color-scheme:dark] pr-10 cursor-pointer [&::-webkit-calendar-picker-indicator]:opacity-0 [&::-webkit-calendar-picker-indicator]:absolute [&::-webkit-calendar-picker-indicator]:inset-0 [&::-webkit-calendar-picker-indicator]:w-full [&::-webkit-calendar-picker-indicator]:h-full [&::-webkit-calendar-picker-indicator]:cursor-pointer`}
                        />
                        <span className="pointer-events-none absolute right-3 flex items-center text-[#F2CA50]">
                          <Icon name="calendar_month" className="text-xl" />
                        </span>
                      </div>
                    </Field>
                    <Field label="End time">
                      <div className="relative flex items-center">
                        <input
                          type="time"
                          value={form.endClock}
                          onChange={(event) => setField('endClock', event.target.value)}
                          className={`${inputClass} [color-scheme:dark] pr-10 cursor-pointer [&::-webkit-calendar-picker-indicator]:opacity-0 [&::-webkit-calendar-picker-indicator]:absolute [&::-webkit-calendar-picker-indicator]:inset-0 [&::-webkit-calendar-picker-indicator]:w-full [&::-webkit-calendar-picker-indicator]:h-full [&::-webkit-calendar-picker-indicator]:cursor-pointer`}
                        />
                        <span className="pointer-events-none absolute right-3 flex items-center text-[#F2CA50]">
                          <Icon name="schedule" className="text-xl" />
                        </span>
                      </div>
                    </Field>
                  </div>
                  <div className="sm:col-span-2 space-y-1">
                    {isStartTimePast && (
                      <p className="flex items-center gap-1.5 text-xs text-amber-400">
                        <Icon name="warning" className="text-sm" />
                        Start time is set in the past. Please select a future time before publishing.
                      </p>
                    )}
                    {isEndTimeInvalid && (
                      <p className="flex items-center gap-1.5 text-xs text-rose-400">
                        <Icon name="error" className="text-sm" />
                        End time must follow the start time.
                      </p>
                    )}
                    {!isStartTimePast && !isEndTimeInvalid && (
                      <p className="flex items-center gap-1.5 text-xs text-stone-400">
                        <Icon name="event_available" className="text-sm text-[#F2CA50]" />
                        Click on the date field to open the calendar. Past dates are disabled automatically.
                      </p>
                    )}
                  </div>
                </div>
              </section>

              {/* Bước 3: Optional Settings */}
              <section className={sectionClass}>
                <SectionHeading
                  step="3"
                  title="Optional Settings"
                  subtitle="Configure reserve, buy-now, and bidding preferences."
                />
                <div className="mt-5 grid gap-4 sm:grid-cols-2">
                  <Field label="Reserve price (VND)">
                    <input
                      inputMode="numeric"
                      value={form.reserve}
                      onChange={(event) => setField('reserve', event.target.value)}
                      placeholder="Leave blank if no reserve"
                      className={inputClass}
                    />
                  </Field>
                  <Field label="Buy now price (VND)">
                    <input
                      inputMode="numeric"
                      value={form.buyNow}
                      onChange={(event) => setField('buyNow', event.target.value)}
                      placeholder="Leave blank if auction only"
                      className={inputClass}
                    />
                  </Field>
                </div>
                <div className="mt-4 divide-y divide-white/10">
                  <Toggle
                    label="Extended bidding"
                    description="Automatically extend the auction closing time when bids arrive in the final minutes."
                    checked={form.extended}
                    onChange={(value) => setField('extended', value)}
                  />
                </div>
                <Field label="Seller notes / Item description" className="mt-4">
                  <textarea
                    rows={3}
                    value={form.description}
                    onChange={(event) => setField('description', event.target.value)}
                    placeholder="Enter additional description, provenance, or condition notes..."
                    className={`${inputClass} resize-y`}
                  />
                </Field>
              </section>

              {/* Hàng nút hành động */}
              <div className="flex flex-wrap justify-end gap-3 pt-2">
                <Link
                  to="/seller/auctions"
                  className="rounded-md border border-zinc-700 px-6 py-3 text-xs font-semibold uppercase tracking-wider text-stone-300 transition hover:border-stone-500 hover:text-stone-100"
                >
                  Cancel
                </Link>
                <button
                  type="button"
                  disabled={saving || !selectedProduct}
                  onClick={() => void submit('DRAFT')}
                  className="rounded-md border border-zinc-700 bg-[#1C1B1B] px-6 py-3 text-xs font-semibold uppercase tracking-wider text-stone-200 transition hover:border-[#F2CA50] hover:text-[#F2CA50] disabled:opacity-40"
                >
                  {saving ? 'Saving…' : 'Save Draft'}
                </button>
                <button
                  type="button"
                  disabled={saving || !selectedProduct}
                  onClick={() => void submit('SCHEDULED')}
                  className="rounded-md bg-[#F2CA50] px-6 py-3 text-xs font-semibold uppercase tracking-wider text-neutral-950 transition hover:bg-amber-200 disabled:opacity-40"
                >
                  {saving ? 'Saving…' : 'Publish & Schedule Auction'}
                </button>
              </div>
            </div>

            {/* Cột phải: Xem trước (Saleroom Preview) hiển thị cả ảnh chính và ảnh phụ */}
            <aside className="space-y-4 xl:sticky xl:top-24">
              <section className="overflow-hidden rounded-xl border border-zinc-800 bg-[#1C1B1B]">
                <div className="flex items-center justify-between border-b border-white/10 px-4 py-3 text-[10px] font-semibold uppercase tracking-wider">
                  <span className="inline-flex items-center gap-2 text-stone-300">
                    <Icon name="visibility" className="text-[#F2CA50]" /> Saleroom Preview
                  </span>
                  <span className="text-[#F2CA50]">{editing ? 'Edit Mode' : 'Live Preview'}</span>
                </div>

                <div className="p-4">
                  {selectedProduct ? (
                    <div>
                      {/* Khung ảnh chính lớn */}
                      <div className="relative aspect-[4/3] overflow-hidden rounded-lg bg-neutral-950 border border-zinc-800">
                        <ProductImage
                          src={currentProductImages[activeImageIndex] ?? selectedProduct.imageUrl}
                          alt={selectedProduct.productName}
                        />
                        <span className="absolute left-3 top-3 rounded bg-black/75 px-2 py-1 text-[9px] font-semibold uppercase text-[#F2CA50] backdrop-blur-xs">
                          {activeImageIndex === 0 ? 'Primary Photo' : `Angle ${activeImageIndex + 1} of ${currentProductImages.length}`}
                        </span>
                      </div>

                      {/* Khay hiển thị ảnh phụ (chỉ hiển thị khi có ảnh phụ) */}
                      {currentProductImages.length > 1 && (
                        <div className="mt-3">
                          <div className="flex items-center justify-between text-[11px] text-stone-400 mb-1.5">
                            <span>All Product Photos ({currentProductImages.length})</span>
                            <span className="text-[10px] text-stone-500">Click photo to view angle</span>
                          </div>
                          <div className="flex gap-2 overflow-x-auto pb-1">
                            {currentProductImages.map((imgUrl, idx) => (
                              <button
                                type="button"
                                key={idx}
                                onClick={() => setActiveImageIndex(idx)}
                                className={`relative size-14 shrink-0 overflow-hidden rounded-md border-2 transition ${
                                  idx === activeImageIndex
                                    ? 'border-[#F2CA50] shadow-sm'
                                    : 'border-zinc-800 opacity-60 hover:opacity-100 hover:border-zinc-600'
                                }`}
                              >
                                <ProductImage src={imgUrl} alt={`Photo angle ${idx + 1}`} />
                                {idx === 0 && (
                                  <span className="absolute bottom-0 inset-x-0 bg-neutral-950/80 py-0.5 text-[8px] font-bold text-center text-[#F2CA50] uppercase">
                                    Main
                                  </span>
                                )}
                              </button>
                            ))}
                          </div>
                        </div>
                      )}

                      {/* Chi tiết phiên */}
                      <p className="mt-4 text-[10px] font-semibold uppercase tracking-[0.18em] text-[#F2CA50]">
                        {selectedProduct.categoryName || selectedProduct.categoryId}
                      </p>
                      <h2 className="mt-1 font-display text-2xl leading-tight text-stone-100">
                        {form.title || selectedProduct.productName}
                      </h2>
                      <p className="mt-2 line-clamp-3 text-xs leading-5 text-stone-400">
                        {form.description || selectedProduct.description || 'No item description provided.'}
                      </p>

                      <div className="mt-4 grid grid-cols-2 gap-2">
                        <PreviewValue
                          label="Starting bid"
                          value={form.startingPrice ? formatVnd(amount(form.startingPrice)) : '—'}
                        />
                        <PreviewValue
                          label="Bid increment"
                          value={form.increment ? formatVnd(amount(form.increment)) : '—'}
                        />
                      </div>

                      {form.buyNow && amount(form.buyNow) > 0 && (
                        <div className="mt-2 rounded-md bg-neutral-950 p-2.5 text-xs text-stone-300">
                          <span className="text-stone-500 text-[10px] uppercase block">Buy now price</span>
                          <span className="font-semibold text-[#F2CA50]">{formatVnd(amount(form.buyNow))}</span>
                        </div>
                      )}

                      <div className="mt-3 rounded-md bg-neutral-950 p-3 text-xs text-stone-400">
                        <div className="flex items-start gap-2">
                          <Icon name="schedule" className="mt-0.5 text-[#F2CA50]" />
                          <div>
                            <div>
                              Opens: <span className="text-stone-200">{form.startDate} at {form.startClock}</span>
                            </div>
                            <div className="mt-1">
                              Closes: <span className="text-stone-200">{form.endDate} at {form.endClock}</span>
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>
                  ) : (
                    /* Trạng thái chưa chọn sản phẩm nào */
                    <div className="flex flex-col items-center justify-center py-12 text-center text-stone-500">
                      <div className="grid size-14 place-items-center rounded-full bg-neutral-900 border border-zinc-800 text-[#F2CA50]/70 mb-3">
                        <Icon name="inventory_2" className="text-2xl" />
                      </div>
                      <p className="text-sm font-medium text-stone-300">No Item Selected</p>
                      <p className="mt-1 max-w-[240px] text-xs text-stone-500">
                        Select 1 product from your inventory on the left to preview images and auction details.
                      </p>
                    </div>
                  )}
                </div>
              </section>
            </aside>
          </div>
        )}
      </main>

      <Footer />
    </div>
  )
}

function SectionHeading({ step, title, subtitle }: { step: string; title: string; subtitle: string }) {
  return (
    <div className="flex items-start gap-3">
      <span className="grid size-7 shrink-0 place-items-center rounded-full bg-[#F2CA50] text-xs font-bold text-neutral-950">
        {step}
      </span>
      <div>
        <h2 className="font-display text-xl text-stone-100">{title}</h2>
        <p className="mt-1 text-xs text-stone-500">{subtitle}</p>
      </div>
    </div>
  )
}

function Field({ label, className = '', children }: { label: string; className?: string; children: ReactNode }) {
  return (
    <label className={`block min-w-0 ${className}`}>
      <span className="mb-2 block text-[10px] font-semibold uppercase tracking-wider text-stone-400">{label}</span>
      {children}
    </label>
  )
}

function Toggle({
  label,
  description,
  checked,
  onChange,
}: {
  label: string
  description: string
  checked: boolean
  onChange: (value: boolean) => void
}) {
  return (
    <label className="flex cursor-pointer items-center justify-between gap-4 py-4">
      <span>
        <span className="block text-sm font-medium text-stone-200">{label}</span>
        <span className="mt-1 block text-xs leading-5 text-stone-500">{description}</span>
      </span>
      <input
        type="checkbox"
        checked={checked}
        onChange={(event) => onChange(event.target.checked)}
        className="size-4 accent-[#F2CA50]"
      />
    </label>
  )
}

function PreviewValue({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0 rounded-md bg-neutral-950 p-3">
      <p className="text-[9px] uppercase tracking-wider text-stone-500">{label}</p>
      <p className="mt-1 truncate text-xs font-semibold text-[#F2CA50]">{value}</p>
    </div>
  )
}
