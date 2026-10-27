import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { Alert } from '../components/common/Alert'
import { Eyebrow } from '../components/common/Eyebrow'
import { Icon } from '../components/common/Icon'
import { Pagination } from '../components/common/Pagination'
import { ProductImage } from '../components/common/ProductImage'
import { Navbar } from '../components/layout/Navbar'
import { Footer } from '../components/layout/Footer'
import { productService } from '../services/productService'
import { getErrorMessage } from '../services/apiError'
import { formatAddedDate } from '../utils/format'
import type { MyProduct, MyProductsResponse, ProductStatus } from '../types/product'

const PAGE_SIZES = [20, 40, 60]
const SEARCH_DEBOUNCE_MS = 400

type Order = 'asc' | 'desc'
type Result = { key: string; data?: MyProductsResponse; error?: string }

const SORTS: { value: Order; label: string }[] = [
  { value: 'desc', label: 'Newest Added' },
  { value: 'asc', label: 'Oldest Added' },
]

const STATUS_STYLE: Record<ProductStatus, string> = {
  ACTIVE: 'bg-amber-400/20 text-amber-300',
  DRAFT: 'bg-neutral-700 text-stone-300',
  INACTIVE: 'bg-red-400/15 text-red-300',
}

const selectCls =
  'appearance-none rounded-xs border border-zinc-800/60 bg-stone-900 py-2.5 pl-4 pr-9 text-sm text-stone-200 ' +
  'transition hover:border-amber-300/60 focus:border-amber-300 focus:outline-none cursor-pointer'

export function MyInventoryPage() {
  const listRef = useRef<HTMLElement>(null)
  const [input, setInput] = useState('')
  const [keyword, setKeyword] = useState('')
  const [order, setOrder] = useState<Order>('desc')
  const [size, setSize] = useState(PAGE_SIZES[0])
  const [page, setPage] = useState(1)
  const [result, setResult] = useState<Result | null>(null)
  const [refresh, setRefresh] = useState(0) // tăng lên để tải lại danh sách (vd: sau khi xoá)
  const [toDelete, setToDelete] = useState<MyProduct | null>(null)
  const [deleting, setDeleting] = useState(false)
  const [deleteError, setDeleteError] = useState<string | null>(null)

  // Ô tìm kiếm: chờ người dùng ngừng gõ rồi mới gọi API, và quay về trang 1
  useEffect(() => {
    const id = setTimeout(() => {
      setKeyword(input.trim())
      setPage(1)
    }, SEARCH_DEBOUNCE_MS)
    return () => clearTimeout(id)
  }, [input])

  const key = `${keyword}|${order}|${size}|${page}|${refresh}`

  useEffect(() => {
    let alive = true
    productService
      .myProducts({ keyword, sortBy: 'createdAt', order, page, size })
      .then((data) => alive && setResult({ key, data }))
      .catch((err) => alive && setResult({ key, error: getErrorMessage(err) }))
    return () => {
      alive = false
    }
  }, [key, keyword, order, page, size])

  const loading = !result || result.key !== key
  const data = result?.data
  const items = data?.items ?? []
  const total = data?.total ?? 0
  const totalPages = Math.max(1, Math.ceil(total / size))
  const from = total === 0 ? 0 : (page - 1) * size + 1
  const to = Math.min(page * size, total)

  const openDelete = (product: MyProduct) => {
    setDeleteError(null)
    setToDelete(product)
  }

  const closeDelete = () => {
    if (!deleting) setToDelete(null)
  }

  const confirmDelete = async () => {
    if (!toDelete) return
    setDeleting(true)
    setDeleteError(null)
    try {
      await productService.deleteMyProduct(toDelete.product_id)
      setToDelete(null)
      // Xoá món cuối của trang > 1 thì lùi 1 trang để không rơi vào trang trống
      if (items.length === 1 && page > 1) setPage(page - 1)
      else setRefresh((n) => n + 1)
    } catch (err) {
      setDeleteError(getErrorMessage(err))
    } finally {
      setDeleting(false)
    }
  }

  const goPage = (p: number) => {
    setPage(p)
    listRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  return (
    <div className="min-h-screen bg-neutral-900">
      <Navbar />

      <main className="mx-auto w-full max-w-[1280px] px-4 py-10 sm:px-8 lg:px-16">
        {/* Tiêu đề */}
        <header className="flex flex-col gap-1">
          <Eyebrow>SELLER • CATALOGUE</Eyebrow>
          <h1 className="font-display text-4xl font-normal leading-tight text-stone-200">My Inventory</h1>
          <p className="mt-1 text-sm text-stone-400">Manage your auction items in one place.</p>
        </header>

        {/* Toolbar */}
        <div className="mt-8 flex flex-col gap-4 md:flex-row md:items-center">
          <div className="relative max-w-md flex-1">
            <Icon
              name="search"
              className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-lg text-neutral-500"
            />
            <input
              type="search"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Search inventory..."
              aria-label="Search inventory"
              className="w-full rounded-xs border border-zinc-800/60 bg-stone-900 py-2.5 pl-11 pr-4 text-sm text-stone-200 placeholder:text-neutral-500 focus:border-amber-300 focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap items-center gap-3 md:ml-auto">
            <div className="relative">
              <select
                aria-label="Sort by"
                value={order}
                onChange={(e) => {
                  setOrder(e.target.value as Order)
                  setPage(1)
                }}
                className={selectCls}
              >
                {SORTS.map((s) => (
                  <option key={s.value} value={s.value}>
                    {s.label}
                  </option>
                ))}
              </select>
              <Icon
                name="expand_more"
                className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-lg text-stone-400"
              />
            </div>

            <Link
              to="/seller/inventory/new"
              className="inline-flex items-center gap-2 rounded-xs bg-amber-300 px-5 py-2.5 text-xs font-semibold uppercase tracking-wide text-yellow-950 transition hover:bg-amber-200"
            >
              <Icon name="add" className="text-base" />
              Add Item
            </Link>
          </div>
        </div>

        {/* Lưới sản phẩm */}
        <section ref={listRef} aria-busy={loading} className="mt-8 scroll-mt-28">
          {result?.error ? (
            <Alert>Could not load your inventory. {result.error}</Alert>
          ) : !result ? (
            <GridSkeleton count={size} />
          ) : items.length === 0 && !loading ? (
            <EmptyState searching={keyword !== ''} />
          ) : (
            <div
              className={`grid grid-cols-1 gap-6 transition-opacity sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 ${
                loading ? 'opacity-50' : 'opacity-100'
              }`}
            >
              {items.map((p) => (
                <InventoryCard key={p.product_id} product={p} onDelete={openDelete} />
              ))}
            </div>
          )}
        </section>

        {/* Footer: tổng số + phân trang + số mục mỗi trang */}
        {!result?.error && result && (
          <footer className="mt-12 flex flex-col gap-6 md:flex-row md:items-center">
            <p className="text-sm text-stone-400">
              Showing {from}-{to} of <span className="font-semibold text-stone-200">{total}</span> items
              <span className="mx-2">•</span>
              Page <span className="font-semibold text-stone-200">{page}</span> of {totalPages}
            </p>

            <div className="md:mx-auto">
              <Pagination page={page} totalPages={totalPages} onChange={goPage} />
            </div>

            <label className="flex items-center gap-3 text-sm text-stone-400">
              Items per page:
              <span className="relative">
                <select
                  value={size}
                  onChange={(e) => {
                    setSize(Number(e.target.value))
                    setPage(1)
                  }}
                  className={`${selectCls} py-2`}
                >
                  {PAGE_SIZES.map((n) => (
                    <option key={n} value={n}>
                      {n}
                    </option>
                  ))}
                </select>
                <Icon
                  name="expand_more"
                  className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-lg text-stone-400"
                />
              </span>
            </label>
          </footer>
        )}
      </main>

      <Footer />

      {toDelete && (
        <DeleteDialog
          product={toDelete}
          busy={deleting}
          error={deleteError}
          onCancel={closeDelete}
          onConfirm={confirmDelete}
        />
      )}
    </div>
  )
}

function InventoryCard({ product, onDelete }: { product: MyProduct; onDelete: (p: MyProduct) => void }) {
  return (
    <article className="group relative overflow-hidden rounded-xl border border-zinc-800/60 bg-stone-900 transition hover:border-neutral-600">
      <div className="relative aspect-[4/3] overflow-hidden bg-gradient-to-br from-stone-800 to-stone-950">
        <div className="absolute inset-0 transition-transform duration-300 group-hover:scale-105">
          <ProductImage src={product.primary_image_url} alt={product.product_name} />
        </div>
        <div className="absolute left-3 top-3 flex items-center gap-2">
          <span
            className={`rounded-xs px-2 py-0.5 text-[10px] font-semibold uppercase leading-5 tracking-wide backdrop-blur-[6px] ${STATUS_STYLE[product.status]}`}
          >
            {product.status}
          </span>
          {product.has_active_auction && (
            <span className="flex items-center gap-1.5 rounded-xs bg-stone-950/90 px-2 py-0.5 text-[10px] font-semibold uppercase leading-5 tracking-wide text-amber-300 backdrop-blur-[6px]">
              <span className="size-1.5 animate-pulse rounded-full bg-amber-300" />
              In auction
            </span>
          )}
        </div>
        <button
          type="button"
          onClick={() => onDelete(product)}
          aria-label={`Delete ${product.product_name}`}
          title="Delete item"
          className="absolute right-3 top-3 z-10 grid size-8 place-items-center rounded-full bg-stone-950/80 text-stone-300 backdrop-blur-[6px] transition hover:bg-red-400/20 hover:text-red-300 focus-visible:opacity-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-amber-300 lg:opacity-0 lg:group-hover:opacity-100"
        >
          <Icon name="delete" className="text-lg" />
        </button>
      </div>
      <div className="p-5">
        <p className="mb-2 text-xs font-semibold uppercase tracking-widest text-amber-300">
          {product.category_name}
        </p>
        <h3 className="mb-3 line-clamp-2 font-semibold leading-snug text-stone-100">
          {/* Stretched link: cả thẻ bấm được để mở Item Details; nút xoá (z-10) vẫn bấm riêng */}
          <Link
            to={`/seller/inventory/${encodeURIComponent(product.product_id)}`}
            className="after:absolute after:inset-0 after:rounded-xl focus-visible:outline-none focus-visible:after:ring-2 focus-visible:after:ring-amber-300"
          >
            {product.product_name}
          </Link>
        </h3>
        <p className="text-sm text-neutral-500">Added {formatAddedDate(product.created_at)}</p>
      </div>
    </article>
  )
}

function DeleteDialog({
  product,
  busy,
  error,
  onCancel,
  onConfirm,
}: {
  product: MyProduct
  busy: boolean
  error: string | null
  onCancel: () => void
  onConfirm: () => void
}) {
  // Esc để đóng (trừ khi đang xoá)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !busy) onCancel()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [busy, onCancel])

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 px-4"
      onClick={onCancel}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="delete-title"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded-xl border border-zinc-800/60 bg-stone-900 p-6 shadow-xl"
      >
        <h2 id="delete-title" className="text-lg font-semibold text-stone-100">
          Delete this item?
        </h2>
        <p className="mt-2 text-sm text-stone-400">
          <span className="font-semibold text-stone-200">{product.product_name}</span> will be removed from your
          inventory. This action cannot be undone.
        </p>
        {error && (
          <div className="mt-4">
            <Alert>{error}</Alert>
          </div>
        )}
        <div className="mt-6 flex justify-end gap-3">
          <button
            type="button"
            onClick={onCancel}
            disabled={busy}
            className="rounded-xs border border-zinc-800/60 px-4 py-2 text-xs font-semibold uppercase tracking-wide text-stone-300 transition hover:border-amber-300/60 disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={busy}
            className="rounded-xs bg-red-400 px-4 py-2 text-xs font-semibold uppercase tracking-wide text-red-950 transition hover:bg-red-300 disabled:opacity-60"
          >
            {busy ? 'Deleting…' : 'Delete'}
          </button>
        </div>
      </div>
    </div>
  )
}

function EmptyState({ searching }: { searching: boolean }) {
  return (
    <div className="flex flex-col items-center gap-3 rounded-xl border border-zinc-800/60 bg-stone-950 px-6 py-16 text-center">
      <p className="text-sm text-stone-300">
        {searching ? 'No items match your search.' : "You haven't added any items yet."}
      </p>
      {!searching && (
        <Link
          to="/seller/inventory/new"
          className="text-xs font-semibold uppercase tracking-wide text-amber-300 underline"
        >
          Add your first item
        </Link>
      )}
    </div>
  )
}

function GridSkeleton({ count }: { count: number }) {
  return (
    <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4" aria-hidden>
      {Array.from({ length: Math.min(count, 8) }, (_, i) => (
        <div key={i} className="overflow-hidden rounded-xl border border-zinc-800/60 bg-stone-900">
          <div className="aspect-[4/3] animate-pulse bg-stone-800" />
          <div className="flex flex-col gap-3 p-5">
            <div className="h-3 w-1/3 animate-pulse rounded bg-stone-800" />
            <div className="h-4 w-4/5 animate-pulse rounded bg-stone-800" />
            <div className="h-3 w-1/4 animate-pulse rounded bg-stone-800" />
          </div>
        </div>
      ))}
    </div>
  )
}
