import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { Alert } from '../components/common/Alert'
import { Icon } from '../components/common/Icon'
import { Navbar } from '../components/layout/Navbar'
import { Footer } from '../components/layout/Footer'
import { ProductSelectorStep } from '../components/seller/ProductSelectorStep'
import { AuctionDetailsStep } from '../components/seller/AuctionDetailsStep'
import { OptionalSettingsStep } from '../components/seller/OptionalSettingsStep'
import { SaleroomPreviewAside } from '../components/seller/SaleroomPreviewAside'
import {
  amount,
  auctionForm,
  defaultForm,
  type FormState,
  type InventoryItem,
} from '../components/seller/editorTypes'
import { productService } from '../services/productService'
import { sellerAuctionService } from '../services/sellerAuctionService'
import { getErrorMessage } from '../services/apiError'
import type { SellerAuctionUpsertPayload } from '../types/sellerAuction'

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
              <ProductSelectorStep
                products={products}
                selectedProductId={form.selectedProductId}
                onSelectProduct={handleSelectProduct}
                search={search}
                onSearchChange={setSearch}
              />

              {/* Bước 2: Auction Details */}
              <AuctionDetailsStep
                form={form}
                setField={setField}
                onStartDateChange={handleStartDateChange}
                todayStr={todayStr}
                isStartTimePast={isStartTimePast}
                isEndTimeInvalid={isEndTimeInvalid}
              />

              {/* Bước 3: Optional Settings */}
              <OptionalSettingsStep form={form} setField={setField} />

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
            <SaleroomPreviewAside
              selectedProduct={selectedProduct}
              productImages={currentProductImages}
              activeImageIndex={activeImageIndex}
              onSelectImageIndex={setActiveImageIndex}
              form={form}
              editing={editing}
            />
          </div>
        )}
      </main>

      <Footer />
    </div>
  )
}
