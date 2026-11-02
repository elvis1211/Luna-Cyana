import { useEffect, useState } from 'react'
import type { ReactNode } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { Alert } from '../components/common/Alert'
import { Icon } from '../components/common/Icon'
import { DeleteItemDialog } from '../components/inventory/DeleteItemDialog'
import { ItemPhotoGallery } from '../components/inventory/ItemPhotoGallery'
import { Footer } from '../components/layout/Footer'
import { Navbar } from '../components/layout/Navbar'
import { ApiError, getErrorMessage } from '../services/apiError'
import { productService } from '../services/productService'
import { formatDateTime, formatVnd } from '../utils/format'
import type { ProductDetail, ProductImage, ProductStatus } from '../types/product'

type Result = {
  key: string
  detail?: ProductDetail
  images?: ProductImage[]
  /** Lỗi tải ảnh — không chặn phần thông tin sản phẩm */
  imagesError?: string
  error?: string
  notFound?: boolean
}

/** Huy hiệu trạng thái cạnh tiêu đề "Item Information" */
const STATUS_BADGE: Record<ProductStatus, { icon: string; label: string; cls: string }> = {
  ACTIVE: { icon: 'check_circle', label: 'Intake Verified', cls: 'text-amber-300' },
  DRAFT: { icon: 'draft', label: 'Draft', cls: 'text-stone-400' },
  INACTIVE: { icon: 'pause_circle', label: 'Inactive', cls: 'text-red-300' },
}

const labelCls = 'text-xs font-medium uppercase tracking-[0.14em] text-neutral-500'
const cardCls = 'rounded-xl border border-zinc-800/60 bg-stone-900 shadow-[inset_0_1px_0_rgba(255,255,255,0.03)]'
const boxCls = 'rounded-lg border border-zinc-800/60 bg-stone-950'

/** Trạng thái hiển thị ở ô "Inventory Status" */
function inventoryState(d: ProductDetail): { title: string; note: string } {
  if (d.hasActiveAuction) return { title: 'In Active Auction', note: '(Assigned to Auction)' }
  if (d.status === 'DRAFT') return { title: 'Draft in Inventory', note: '(Not yet listed for sale)' }
  if (d.status === 'INACTIVE') return { title: 'Inactive in Inventory', note: '(Hidden from sale)' }
  return { title: 'Available in Inventory', note: '(Unassigned to Auction)' }
}

export function InventoryItemDetailPage() {
  const { productId = '' } = useParams()
  const navigate = useNavigate()
  const [attempt, setAttempt] = useState(0) // tăng lên để thử tải lại sau khi lỗi
  const [result, setResult] = useState<Result | null>(null)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [deleteError, setDeleteError] = useState<string | null>(null)

  const key = `${productId}|${attempt}`

  useEffect(() => {
    let alive = true
    const detail = productService.getProduct(productId)
    // Ảnh lỗi không được làm hỏng cả trang: vẫn hiện thông tin sản phẩm
    const images = productService
      .getProductImages(productId)
      .then((r) => ({ images: [...r.data].sort((a, b) => a.display_order - b.display_order) }))
      .catch((err: unknown) => ({ images: [] as ProductImage[], imagesError: getErrorMessage(err) }))

    Promise.all([detail, images])
      .then(([d, i]) => alive && setResult({ key, detail: d, ...i }))
      .catch((err: unknown) =>
        alive && setResult({ key, error: getErrorMessage(err), notFound: err instanceof ApiError && err.status === 404 }),
      )
    return () => {
      alive = false
    }
  }, [key, productId])

  const loading = !result || result.key !== key
  const detail = loading ? undefined : result?.detail

  const openDelete = () => {
    setDeleteError(null)
    setConfirmDelete(true)
  }
  const closeDelete = () => {
    if (!deleting) setConfirmDelete(false)
  }
  const doDelete = async () => {
    setDeleting(true)
    setDeleteError(null)
    try {
      await productService.deleteMyProduct(productId)
      navigate('/seller/inventory', { replace: true })
    } catch (err) {
      setDeleteError(getErrorMessage(err))
      setDeleting(false)
    }
  }

  return (
 <div className="min-h-screen">
      <Navbar />

      <main className="mx-auto w-full max-w-[1600px] px-4 py-10 sm:px-8 lg:px-12">
        {/* ===== Breadcrumb ===== */}
        <nav
          aria-label="Breadcrumb"
          className="flex flex-wrap items-center gap-x-3 gap-y-2 text-xs font-medium uppercase tracking-[0.2em]"
        >
          <Link to="/seller/inventory" className="flex items-center gap-2 text-amber-300 transition hover:text-amber-200">
            <Icon name="arrow_back" className="text-sm" /> Back to inventory
          </Link>
          <span aria-hidden className="text-neutral-600">/</span>
          <span className="text-stone-400">Item details</span>
          <span aria-hidden className="text-neutral-600">/</span>
          <span aria-current="page" className="text-amber-300">{productId}</span>
        </nav>

        {/* ===== Header ===== */}
        <header className="mt-7 flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-3">
              <h1 className="font-display text-4xl leading-tight text-stone-100">Item Details</h1>
              <span className="rounded-md bg-neutral-800 px-2.5 py-1 text-xs font-medium text-stone-200 ring-1 ring-inset ring-white/5">
                ID: {productId}
              </span>
            </div>
            <p className="mt-1.5 text-base text-stone-400">
              Review your item information and inventory listing prior to saleroom consignment.
            </p>
          </div>

          {detail && (
            <div className="flex shrink-0 items-center gap-3">
              <button
                type="button"
                onClick={openDelete}
                className="inline-flex h-10 items-center gap-2 rounded-lg border border-zinc-800 bg-neutral-800 px-4 text-sm font-medium text-stone-100 transition hover:border-red-300/50 hover:text-red-300 focus-visible:outline-2 focus-visible:outline-amber-300"
              >
                <Icon name="delete" className="text-[18px]" />
                Delete Item
              </button>
              {detail.hasActiveAuction ? (
                <button
                  type="button"
                  disabled
                  title="This item is in an active auction and cannot be edited"
                  className="inline-flex h-10 items-center gap-2 rounded-lg bg-amber-300 px-4 text-sm font-semibold text-yellow-950 transition disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <Icon name="edit" className="text-[18px]" />
                  Edit Item
                </button>
              ) : (
                <Link
                  to={`/seller/inventory/${encodeURIComponent(productId)}/edit`}
                  className="inline-flex h-10 items-center gap-2 rounded-lg bg-amber-300 px-4 text-sm font-semibold text-yellow-950 transition hover:bg-amber-200"
                >
                  <Icon name="edit" className="text-[18px]" />
                  Edit Item
                </Link>
              )}
            </div>
          )}
        </header>

        {/* ===== Nội dung ===== */}
        <div className="mt-8" aria-busy={loading}>
          {loading ? (
            <DetailSkeleton />
          ) : result?.error ? (
            <ErrorPanel
              notFound={!!result.notFound}
              message={result.error}
              onRetry={() => {
                setResult(null)
                setAttempt((n) => n + 1)
              }}
            />
          ) : (
            detail && (
              <div className="grid grid-cols-1 gap-6 pb-4 lg:grid-cols-12">
                <div className="lg:col-span-5">
                  <ItemPhotoGallery
                    key={detail.productId}
                    images={result?.images ?? []}
                    title={detail.productName}
                    error={result?.imagesError}
                  />
                </div>

                <div className="space-y-6 lg:col-span-7">
                  <ItemInformation detail={detail} />
                  <InventoryMetadata detail={detail} />
                </div>
              </div>
            )
          )}
        </div>
      </main>

      <Footer />

      {confirmDelete && detail && (
        <DeleteItemDialog
          name={detail.productName}
          busy={deleting}
          error={deleteError}
          onCancel={closeDelete}
          onConfirm={doDelete}
        />
      )}
    </div>
  )
}

function ItemInformation({ detail }: { detail: ProductDetail }) {
  const badge = STATUS_BADGE[detail.status]
  const quantity = detail.totalQuantity ?? 1
  const paragraphs = detail.description.split(/\n{2,}/).filter((p) => p.trim())

  return (
    <section aria-label="Item information" className={`${cardCls} p-6 sm:p-7`}>
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <Icon name="assignment" className="text-[18px] text-amber-300" />
          <h2 className="text-base font-semibold text-stone-100">Item Information</h2>
        </div>
        <div className={`flex items-center gap-1.5 ${badge.cls}`}>
          <Icon name={badge.icon} className="text-base" />
          <span className="text-sm font-medium">{badge.label}</span>
        </div>
      </div>

      <p className={`mt-8 ${labelCls}`}>Lot Specification</p>
      <h3 className="mt-2.5 text-xl font-medium leading-snug tracking-tight text-stone-100">{detail.productName}</h3>

      <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2">
        <Spec label="Category" value={detail.categoryName} />
        <Spec label="Brand / Maker" value={detail.brand?.trim() || '—'} />
        <Spec
          label="Lot Quantity"
          value={`${quantity} ${quantity === 1 ? 'Lot' : 'Lots'}`}
          note={quantity === 1 ? 'Single Unit Consigned' : `${quantity} Units Consigned`}
        />
        <Spec label="Appraised Value" value={formatVnd(detail.price)} note="Base price recorded for this item" />
      </div>

      <p className={`mt-6 ${labelCls}`}>Item Description</p>
      <TextBox>
        {paragraphs.length > 0 ? (
          paragraphs.map((p, i) => (
            <p key={i} className={i > 0 ? 'mt-4' : undefined}>
              {p}
            </p>
          ))
        ) : (
          <p className="text-stone-500">No description provided.</p>
        )}
      </TextBox>

      <p className={`mt-6 ${labelCls}`}>Item Condition</p>
      <TextBox>
        {detail.conditionNote?.trim() ? <p>{detail.conditionNote}</p> : <p className="text-stone-500">No condition notes provided.</p>}
      </TextBox>
    </section>
  )
}

function InventoryMetadata({ detail }: { detail: ProductDetail }) {
  const state = inventoryState(detail)
  return (
    <section aria-label="System and inventory metadata" className={`${cardCls} p-6 sm:p-7`}>
      <div className="flex items-center gap-2.5">
        <Icon name="database" className="text-[18px] text-amber-300" />
        <h2 className="text-sm font-semibold uppercase tracking-[0.08em] text-stone-100">System &amp; Inventory Metadata</h2>
      </div>

      <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2">
        <MetaTile icon="tag" label="Product ID" value={detail.productId} />
        <MetaTile icon="calendar_add_on" label="Created Date" value={formatDateTime(detail.createdAt)} />
        <MetaTile icon="update" label="Last Updated" value={formatDateTime(detail.updatedAt ?? detail.createdAt)} />
        <MetaTile icon="inventory_2" label="Inventory Status" value={state.title} note={state.note} />
      </div>
    </section>
  )
}

function Spec({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <div className={`${boxCls} px-4 py-3.5`}>
      <p className="text-xs font-medium uppercase tracking-[0.16em] text-neutral-500">{label}</p>
      <p className="mt-1.5 break-words text-base font-semibold text-stone-100">{value}</p>
      {note && <p className="mt-0.5 text-xs text-neutral-500">{note}</p>}
    </div>
  )
}

function TextBox({ children }: { children: ReactNode }) {
  return <div className={`mt-3 ${boxCls} p-5 text-base leading-7 text-stone-300`}>{children}</div>
}

function MetaTile({ icon, label, value, note }: { icon: string; label: string; value: string; note?: string }) {
  return (
    <div className={`${boxCls} flex items-start gap-3.5 p-4`}>
      <Icon name={icon} className="mt-0.5 shrink-0 text-[18px] text-amber-300" />
      <div className="min-w-0">
        <p className="text-xs font-medium uppercase tracking-[0.16em] text-neutral-500">{label}</p>
        <p className="mt-1 break-words text-sm font-semibold text-stone-100">{value}</p>
        {note && <p className="mt-0.5 text-xs font-normal text-neutral-500">{note}</p>}
      </div>
    </div>
  )
}

function ErrorPanel({ notFound, message, onRetry }: { notFound: boolean; message: string; onRetry: () => void }) {
  return (
    <div className="flex flex-col items-center gap-4 rounded-xl border border-zinc-800/60 bg-stone-950 px-6 py-16 text-center">
      {notFound ? (
        <p className="text-sm text-stone-300">This item doesn’t exist or has been removed from your inventory.</p>
      ) : (
        <div className="w-full max-w-md">
          <Alert>Could not load this item. {message}</Alert>
        </div>
      )}
      <div className="flex items-center gap-5">
        {!notFound && (
          <button
            type="button"
            onClick={onRetry}
            className="text-xs font-semibold uppercase tracking-wide text-amber-300 underline"
          >
            Try again
          </button>
        )}
        <Link to="/seller/inventory" className="text-xs font-semibold uppercase tracking-wide text-amber-300 underline">
          Back to inventory
        </Link>
      </div>
    </div>
  )
}

function DetailSkeleton() {
  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12" aria-hidden>
      <div className="h-[34rem] animate-pulse rounded-xl border border-zinc-800/60 bg-stone-900 lg:col-span-5" />
      <div className="space-y-6 lg:col-span-7">
        <div className="h-[30rem] animate-pulse rounded-xl border border-zinc-800/60 bg-stone-900" />
        <div className="h-48 animate-pulse rounded-xl border border-zinc-800/60 bg-stone-900" />
      </div>
    </div>
  )
}
