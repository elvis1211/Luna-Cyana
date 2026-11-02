import { useEffect, useRef, useState } from 'react'
import type { FormEvent, ReactNode } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { Alert } from '../components/common/Alert'
import { Icon } from '../components/common/Icon'
import { Footer } from '../components/layout/Footer'
import { Navbar } from '../components/layout/Navbar'
import { PhotoUploader } from '../components/inventory/PhotoUploader'
import { useNow } from '../hooks/useNow'
import { categoryService } from '../services/categoryService'
import { productService } from '../services/productService'
import { getErrorMessage } from '../services/apiError'
import { useAuth } from '../state/authStore'
import { formatAddedDate, formatVnd } from '../utils/format'
import { MAX_PHOTOS, photoProblem, revokePhoto, toPhoto } from '../utils/photos'
import type { Photo } from '../utils/photos'
import type { Category } from '../types/category'

// Giới hạn khớp CreateProductRequest.java (backend)
const NAME_MAX = 255
const BRAND_MAX = 100
const CONDITION_MAX = 50 // cột product_condition VARCHAR(50) — nới ở BE/DB thì sửa số này
const QTY_MAX = 1_000_000
// Khớp validDescription trong SellerInventoryServiceImpl.java
const DESCRIPTION_MIN = 25
const DESCRIPTION_MAX = 250

interface FormState {
  name: string
  categoryId: string
  brand: string
  quantity: string
  price: string
  description: string
  condition: string
}

type Errors = Partial<Record<keyof FormState | 'photos', string>>

type CategoryState =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; items: Category[] }

const EMPTY_FORM: FormState = {
  name: '',
  categoryId: '',
  brand: '',
  quantity: '1',
  price: '',
  description: '',
  condition: '',
}
const EMPTY_SNAPSHOT = JSON.stringify(EMPTY_FORM)

const fieldCls = (invalid: boolean) =>
  `w-full rounded-lg border bg-stone-950/60 px-4 py-3.5 text-[15px] text-stone-200 transition placeholder:text-neutral-500 ` +
  `focus:border-amber-300 focus:outline-none [color-scheme:dark] ${invalid ? 'border-red-300/60' : 'border-zinc-800'}`

/** "1.850.000.000" / "1,850,000,000" -> 1850000000 (VND không có số lẻ). NaN nếu không hợp lệ. */
function parsePrice(raw: string): number {
  const text = raw.trim()
  if (!/^\d[\d.,\s]*$/.test(text)) return NaN
  return Number(text.replace(/[.,\s]/g, ''))
}

// ─── Bản nháp tự lưu (localStorage, theo từng user) ──────────────────────────
// Chỉ lưu phần chữ; ảnh là File nên không lưu được và phải chọn lại.

const draftKey = (userId: string | number | undefined) => `nexus.seller.newItemDraft.${userId ?? 'anon'}`

function loadDraft(key: string): { form: FormState; savedAt: number } | null {
  try {
    const raw = localStorage.getItem(key)
    if (!raw) return null
    const parsed = JSON.parse(raw) as { form?: Partial<FormState>; savedAt?: number }
    if (!parsed.form) return null
    return { form: { ...EMPTY_FORM, ...parsed.form }, savedAt: parsed.savedAt ?? Date.now() }
  } catch {
    return null
  }
}

function savedAgo(savedAt: number, now: number): string {
  const mins = Math.max(0, Math.floor((now - savedAt) / 60_000))
  if (mins < 1) return 'just now'
  if (mins < 60) return `${mins} min ago`
  if (mins < 24 * 60) return `${Math.floor(mins / 60)} h ago`
  return formatAddedDate(new Date(savedAt).toISOString())
}

export function AddInventoryItemPage() {
  const { productId: editingId } = useParams()
  const editing = Boolean(editingId)
  const navigate = useNavigate()
  const { user } = useAuth()
  const storageKey = draftKey(user?.user_id)

  // Bản nháp chỉ dành cho sản phẩm mới, không áp vào form sửa
  const [initialDraft] = useState(() => (editing ? null : loadDraft(storageKey)))
  const [form, setForm] = useState<FormState>(() => initialDraft?.form ?? EMPTY_FORM)
  const [savedAt, setSavedAt] = useState<number | null>(() => initialDraft?.savedAt ?? null)
  const [photos, setPhotos] = useState<Photo[]>([])
  const [photoNote, setPhotoNote] = useState<string | null>(null)
  const [errors, setErrors] = useState<Errors>({})
  const [categories, setCategories] = useState<CategoryState>({ status: 'loading' })
  const [categoryReload, setCategoryReload] = useState(0)
  const [saving, setSaving] = useState(false)
  const [submitError, setSubmitError] = useState<string | null>(null)
  // Sản phẩm đã tạo nhưng upload ảnh lỗi: bấm Save lần nữa chỉ upload lại ảnh, không tạo trùng.
  const [createdProductId, setCreatedProductId] = useState<string | null>(null)
  // Chỉ dùng khi sửa: số ảnh đã có, danh mục hiện tại và trạng thái nạp dữ liệu
  const [existingPhotoCount, setExistingPhotoCount] = useState(0)
  const [currentCategory, setCurrentCategory] = useState<Category | null>(null)
  const [loadingItem, setLoadingItem] = useState(editing)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [locked, setLocked] = useState(false)

  const now = useNow(30_000)
  const photosRef = useRef<Photo[]>([])
  const lastSnapshot = useRef(JSON.stringify(initialDraft?.form ?? EMPTY_FORM))
  const submitted = useRef(false)

  // Giải phóng object URL của ảnh xem trước khi rời trang
  useEffect(() => {
    photosRef.current = photos
  }, [photos])
  useEffect(() => () => photosRef.current.forEach(revokePhoto), [])

  // Danh mục (chỉ ACTIVE)
  useEffect(() => {
    let alive = true
    categoryService
      .list({ status: 'ACTIVE', size: 100 })
      .then((res) => alive && setCategories({ status: 'ready', items: res.items }))
      .catch((err) => alive && setCategories({ status: 'error', message: getErrorMessage(err) }))
    return () => {
      alive = false
    }
  }, [categoryReload])

  // Sửa sản phẩm: nạp dữ liệu hiện tại vào form
  useEffect(() => {
    if (!editingId) return
    let alive = true
    Promise.all([
      productService.getProduct(editingId),
      productService.getProductImages(editingId).then((r) => r.data.length).catch(() => 0),
    ])
      .then(([detail, photoCount]) => {
        if (!alive) return
        const loaded: FormState = {
          name: detail.productName,
          categoryId: detail.categoryId,
          brand: detail.brand ?? '',
          quantity: String(detail.totalQuantity ?? 1),
          price: String(detail.price),
          description: detail.description ?? '',
          condition: detail.conditionNote ?? '',
        }
        lastSnapshot.current = JSON.stringify(loaded)
        setForm(loaded)
        setExistingPhotoCount(photoCount)
        setCurrentCategory({ categoryId: detail.categoryId, categoryName: detail.categoryName } as Category)
        setLocked(Boolean(detail.hasActiveAuction))
      })
      .catch((err) => alive && setLoadError(getErrorMessage(err)))
      .finally(() => alive && setLoadingItem(false))
    return () => {
      alive = false
    }
  }, [editingId])

  // Tự lưu nháp sau khi ngừng gõ ~0,8 giây
  useEffect(() => {
    if (editing) return
    const snapshot = JSON.stringify(form)
    if (snapshot === lastSnapshot.current) return
    const id = setTimeout(() => {
      if (submitted.current) return
      lastSnapshot.current = snapshot
      try {
        if (snapshot === EMPTY_SNAPSHOT) {
          localStorage.removeItem(storageKey)
          setSavedAt(null)
        } else {
          const stamp = Date.now()
          localStorage.setItem(storageKey, JSON.stringify({ form, savedAt: stamp }))
          setSavedAt(stamp)
        }
      } catch {
        // localStorage bị chặn hoặc đầy: bỏ qua, form vẫn dùng bình thường
      }
    }, 800)
    return () => clearTimeout(id)
  }, [editing, form, storageKey])

  const setField = <K extends keyof FormState>(key: K, value: FormState[K]) => {
    setForm((current) => ({ ...current, [key]: value }))
    setErrors((current) => (current[key] ? { ...current, [key]: undefined } : current))
  }

  // ─── Ảnh ───────────────────────────────────────────────────────────────────

  const addFiles = (files: File[]) => {
    const notes: string[] = []
    const accepted: Photo[] = []
    const room = MAX_PHOTOS - existingPhotoCount - photos.length
    for (const file of files) {
      const problem = photoProblem(file)
      if (problem) notes.push(problem)
      else if (accepted.length >= room) notes.push(`${file.name} was skipped — up to ${MAX_PHOTOS} photos per item`)
      else accepted.push(toPhoto(file))
    }
    setPhotoNote(notes.length ? `${notes.join('. ')}.` : null)
    if (accepted.length) {
      setPhotos((current) => [...current, ...accepted])
      setErrors((current) => ({ ...current, photos: undefined }))
    }
  }

  const removePhoto = (id: string) => {
    const target = photos.find((p) => p.id === id)
    if (target) revokePhoto(target)
    setPhotos((current) => current.filter((p) => p.id !== id))
    setPhotoNote(null)
  }

  const setPrimaryPhoto = (id: string) => {
    setPhotos((current) => {
      const picked = current.find((p) => p.id === id)
      return picked ? [picked, ...current.filter((p) => p.id !== id)] : current
    })
  }

  // ─── Gửi form ──────────────────────────────────────────────────────────────

  function validate(): Errors {
    const found: Errors = {}
    const name = form.name.trim()
    const quantity = Number(form.quantity)
    const price = parsePrice(form.price)

    if (photos.length + existingPhotoCount === 0) found.photos = 'Add at least one photo of the item.'
    if (!name) found.name = 'Enter the item name.'
    else if (name.length > NAME_MAX) found.name = `Item name must be at most ${NAME_MAX} characters.`
    if (!form.categoryId) found.categoryId = 'Select a category.'
    if (form.brand.trim().length > BRAND_MAX) found.brand = `Must be at most ${BRAND_MAX} characters.`
    if (form.quantity.trim() === '' || !Number.isInteger(quantity) || quantity < 1 || quantity > QTY_MAX) {
      found.quantity = `Enter a whole number from 1 to ${QTY_MAX.toLocaleString('en-US')}.`
    }
    if (!Number.isFinite(price) || price <= 0 || price >= 1e16) found.price = 'Enter a value greater than 0.'
    const descriptionLength = form.description.trim().length
    if (descriptionLength < DESCRIPTION_MIN || descriptionLength > DESCRIPTION_MAX) {
      found.description = `Description must be ${DESCRIPTION_MIN} to ${DESCRIPTION_MAX} characters.`
    }
    if (!form.condition.trim()) found.condition = 'Describe the item’s condition.'
    else if (form.condition.trim().length > CONDITION_MAX) {
      found.condition = `Must be at most ${CONDITION_MAX} characters.`
    }
    return found
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    if (saving || locked) return

    const found = validate()
    setErrors(found)
    if (Object.keys(found).length > 0) {
      // Đưa người dùng tới lỗi đầu tiên sau khi React vẽ xong thông báo
      requestAnimationFrame(() => {
        const first = document.querySelector<HTMLElement>('[aria-invalid="true"], [data-invalid]')
        first?.focus()
        first?.scrollIntoView({ behavior: 'smooth', block: 'center' })
      })
      return
    }

    setSaving(true)
    setSubmitError(null)
    let productId = editingId ?? createdProductId
    try {
      if (editingId) {
        await productService.updateProduct(editingId, {
          categoryId: form.categoryId,
          productName: form.name.trim(),
          productBranch: form.brand.trim() || undefined,
          productCondition: form.condition.trim(),
          description: form.description.trim(),
          price: parsePrice(form.price),
          totalQuantity: Number(form.quantity),
        })
      } else if (!productId) {
        const created = await productService.createProduct({
          categoryId: form.categoryId, // chuỗi như API category_list trả về (vd "CAT-002") — không ép số
          productName: form.name.trim(),
          productBranch: form.brand.trim() || undefined,
          productCondition: form.condition.trim(),
          description: form.description.trim(),
          price: parsePrice(form.price),
          totalQuantity: Number(form.quantity),
        })
        productId = created.productId
        setCreatedProductId(productId)
        // Đã tạo xong: bỏ bản nháp để lần sau mở trang là form trống
        submitted.current = true
        try {
          localStorage.removeItem(storageKey)
        } catch {
          /* bỏ qua */
        }
      }
      if (photos.length > 0) {
        await productService.uploadProductImages(
          productId!,
          photos.map((p) => p.file),
        )
      }
      navigate(editingId ? `/seller/inventory/${encodeURIComponent(editingId)}` : '/seller/inventory')
    } catch (err) {
      const message = getErrorMessage(err)
      setSubmitError(
        productId
          ? editing
            ? message
            : `The item was created, but its photos could not be uploaded. ${message} Press Save item to retry the upload.`
          : message,
      )
      window.scrollTo({ top: 0, behavior: 'smooth' })
    } finally {
      setSaving(false)
    }
  }

  const price = parsePrice(form.price)
  const activeCategories = categories.status === 'ready' ? categories.items : []
  // Danh mục hiện tại có thể đã ngừng hoạt động nên không nằm trong danh sách ACTIVE
  const categoryItems =
    currentCategory && !activeCategories.some((c) => c.categoryId === currentCategory.categoryId)
      ? [currentCategory, ...activeCategories]
      : activeCategories
  const backTo = editingId ? `/seller/inventory/${encodeURIComponent(editingId)}` : '/seller/inventory'

  if (loadingItem || loadError) {
    return (
      <div className="min-h-screen">
        <Navbar />
        <main className="mx-auto w-full max-w-[1600px] px-4 py-10 sm:px-8 lg:px-12">
          {loadError ? (
            <>
              <Alert>Could not load this item. {loadError}</Alert>
              <Link to="/seller/inventory" className="mt-4 inline-block text-sm font-semibold text-amber-300 underline">
                Back to inventory
              </Link>
            </>
          ) : (
            <p className="text-sm text-stone-400">Loading item…</p>
          )}
        </main>
        <Footer />
      </div>
    )
  }

  return (
 <div className="min-h-screen">
      <Navbar />

      <form onSubmit={handleSubmit} noValidate>
        <main className="mx-auto w-full max-w-[1600px] px-4 py-10 sm:px-8 lg:px-12">
          {/* ===== Header ===== */}
          <header className="mb-10">
            <nav
              aria-label="Breadcrumb"
              className="mb-8 flex flex-wrap items-center gap-x-3 gap-y-2 text-xs font-medium uppercase tracking-[0.2em]"
            >
              <Link to="/seller/inventory" className="flex items-center gap-2 text-amber-300 transition hover:text-amber-200">
                <Icon name="arrow_back" className="text-sm" /> Back to inventory
              </Link>
              <span aria-hidden className="size-1 rounded-full bg-neutral-600" />
              <Link to="/seller/inventory" className="text-stone-400 transition hover:text-stone-200">
                Inventory
              </Link>
              <span aria-hidden className="text-neutral-600">/</span>
              <span aria-current="page" className="text-stone-200">{editing ? 'Edit item' : 'Add new item'}</span>
            </nav>

            <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
              <div>
                <h1 className="mb-4 font-display text-5xl leading-tight text-stone-100 lg:text-6xl">{editing ? 'Edit Item' : 'Add New Item'}</h1>
                <p className="text-lg font-light text-stone-400">
                  {editing ? 'Update this item in your custodial inventory catalogue.' : 'Add a new item to your custodial inventory catalogue.'}
                </p>
              </div>
              <div className="flex w-fit items-center gap-3 rounded-lg border border-zinc-800/60 bg-stone-900 px-5 py-3.5">
                <Icon name="folder_open" className="text-xl text-amber-300" />
                <span className="text-sm uppercase tracking-widest text-stone-200">
                  Catalogue ID: <span className="font-medium text-amber-300">{editingId ?? 'Assigned on save'}</span>
                </span>
              </div>
            </div>
          </header>

          {locked && (
            <div className="mb-6">
              <Alert>This item is in an active auction and cannot be edited.</Alert>
            </div>
          )}

          {submitError && (
            <div className="mb-6">
              <Alert>{submitError}</Alert>
            </div>
          )}

          {/* ===== Lưới chính ===== */}
          <div className="grid grid-cols-1 gap-6 xl:grid-cols-[45fr_55fr]">
            <div className="flex flex-col gap-3">
              {editing && (
                <p className="text-sm text-stone-400">
                  This item already has {existingPhotoCount} of {MAX_PHOTOS} photos. Photos you add here are added to them; existing photos cannot be removed yet.
                </p>
              )}
              <PhotoUploader
                photos={photos}
                error={errors.photos ?? photoNote}
                disabled={saving || locked || existingPhotoCount >= MAX_PHOTOS}
                onAdd={addFiles}
                onRemove={removePhoto}
                onSetPrimary={setPrimaryPhoto}
              />
            </div>

            <section className="rounded-xl border border-zinc-800/60 bg-stone-900 p-6 sm:p-8">
              <div className="mb-8 flex items-center justify-between gap-4">
                <h2 className="font-display text-3xl text-stone-100">Item Information</h2>
                <span className="text-xs uppercase tracking-[0.2em] text-stone-500">Catalogue registry</span>
              </div>

              {/* Item name */}
              <FieldShell id="item-name" label="Item Name" required error={errors.name}>
                <input
                  id="item-name"
                  type="text"
                  value={form.name}
                  maxLength={NAME_MAX}
                  onChange={(e) => setField('name', e.target.value)}
                  placeholder="Enter item name (e.g. 1971 Rolex Cosmograph Daytona Ref. 6263 'Big Red')"
                  aria-invalid={!!errors.name}
                  className={fieldCls(!!errors.name)}
                />
                <Hint>Official cataloguing designation displayed in lots and certificates.</Hint>
              </FieldShell>

              {/* Category / Brand / Quantity */}
              <div className="mt-8 grid grid-cols-1 gap-5 md:grid-cols-[1fr_1fr_0.6fr]">
                <FieldShell id="item-category" label="Category" required error={errors.categoryId}>
                  <div className="relative">
                    <select
                      id="item-category"
                      value={form.categoryId}
                      onChange={(e) => setField('categoryId', e.target.value)}
                      disabled={categories.status !== 'ready'}
                      aria-invalid={!!errors.categoryId}
                      className={`${fieldCls(!!errors.categoryId)} cursor-pointer appearance-none pr-10 disabled:cursor-not-allowed disabled:opacity-60 ${
                        form.categoryId ? '' : 'text-neutral-500'
                      }`}
                    >
                      <option value="">{categories.status === 'loading' ? 'Loading categories…' : 'Select category'}</option>
                      {categoryItems.map((c) => (
                        <option key={c.categoryId} value={c.categoryId} className="text-stone-200">
                          {c.categoryName}
                        </option>
                      ))}
                    </select>
                    <Icon
                      name="unfold_more"
                      className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-lg text-stone-500"
                    />
                  </div>
                  {categories.status === 'error' && (
                    <p className="mt-2 text-sm text-red-300">
                      Could not load categories. {categories.message}{' '}
                      <button
                        type="button"
                        onClick={() => {
                          setCategories({ status: 'loading' })
                          setCategoryReload((n) => n + 1)
                        }}
                        className="font-semibold underline underline-offset-2 hover:text-red-200"
                      >
                        Try again
                      </button>
                    </p>
                  )}
                </FieldShell>

                <FieldShell id="item-brand" label="Brand" aside="Optional" error={errors.brand}>
                  <input
                    id="item-brand"
                    type="text"
                    value={form.brand}
                    maxLength={BRAND_MAX}
                    onChange={(e) => setField('brand', e.target.value)}
                    placeholder="Enter brand, artist, or maker"
                    aria-invalid={!!errors.brand}
                    className={fieldCls(!!errors.brand)}
                  />
                  <Hint>Optional — maker/artist</Hint>
                </FieldShell>

                <FieldShell id="item-quantity" label="Quantity" required error={errors.quantity}>
                  <div className="relative">
                    <input
                      id="item-quantity"
                      type="number"
                      inputMode="numeric"
                      min={1}
                      max={QTY_MAX}
                      step={1}
                      value={form.quantity}
                      onChange={(e) => setField('quantity', e.target.value)}
                      aria-invalid={!!errors.quantity}
                      className={`${fieldCls(!!errors.quantity)} text-center`}
                    />
                    <span aria-hidden className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-neutral-600">
                      #
                    </span>
                  </div>
                  <Hint>Lots / units</Hint>
                </FieldShell>
              </div>

              {/* Price — backend bắt buộc (price > 0), thiết kế gốc chưa có ô này */}
              <div className="mt-8 md:w-1/2 md:pr-2.5">
                <FieldShell id="item-price" label="Appraised Value (VND)" required error={errors.price}>
                  <div className="relative">
                    <input
                      id="item-price"
                      type="text"
                      inputMode="numeric"
                      value={form.price}
                      onChange={(e) => setField('price', e.target.value)}
                      placeholder="e.g. 1,850,000,000"
                      aria-invalid={!!errors.price}
                      className={`${fieldCls(!!errors.price)} pr-12`}
                    />
                    <span aria-hidden className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-neutral-600">
                      ₫
                    </span>
                  </div>
                  <Hint>{Number.isFinite(price) && price > 0 ? formatVnd(price) : 'Base price recorded for this item.'}</Hint>
                </FieldShell>
              </div>

              {/* Description */}
              <div className="mt-8">
                <FieldShell
                  id="item-description"
                  label="Description"
                  required
                  error={errors.description}
                  aside={`${form.description.length} / ${DESCRIPTION_MAX}`}
                  asideTone="count"
                >
                  <textarea
                    id="item-description"
                    rows={7}
                    value={form.description}
                    maxLength={DESCRIPTION_MAX}
                    onChange={(e) => setField('description', e.target.value)}
                    placeholder="Describe the item's history, materials, distinctive features, provenance, and other relevant details..."
                    aria-invalid={!!errors.description}
                    className={`${fieldCls(!!errors.description)} resize-none py-4 leading-relaxed`}
                  />
                  <Hint>{DESCRIPTION_MIN} to {DESCRIPTION_MAX} characters. Historical background and provenance chain.</Hint>
                </FieldShell>
              </div>

              {/* Condition */}
              <div className="mt-8">
                <FieldShell
                  id="item-condition"
                  label="Condition"
                  required
                  error={errors.condition}
                  aside={`${form.condition.length} / ${CONDITION_MAX}`}
                  asideTone="count"
                >
                  <textarea
                    id="item-condition"
                    rows={3}
                    value={form.condition}
                    maxLength={CONDITION_MAX}
                    onChange={(e) => setField('condition', e.target.value)}
                    placeholder="e.g. Excellent — light wear on case, original box"
                    aria-invalid={!!errors.condition}
                    className={`${fieldCls(!!errors.condition)} resize-none py-4 leading-relaxed`}
                  />
                </FieldShell>
                <div className="mt-4 flex items-start gap-3">
                  <Icon name="fact_check" className="mt-0.5 shrink-0 text-xl text-amber-300" />
                  <p className="text-sm font-light leading-relaxed text-stone-400">
                    Provide detailed physical inspection notes for cataloguers and appraisers. Condition disclosures are legally
                    binding in appraisal reports.
                  </p>
                </div>
              </div>

              {/* Escrow notice */}
              <div className="mt-8 flex items-start gap-4 rounded-lg border border-zinc-800/60 bg-stone-950/60 p-6">
                <div className="grid size-9 shrink-0 place-items-center rounded-full border border-amber-300/40">
                  <Icon name="verified_user" className="text-lg text-amber-300" />
                </div>
                <div>
                  <h4 className="mb-1 font-medium text-stone-100">Swiss Custodial Escrow Standard</h4>
                  <p className="text-sm font-light leading-relaxed text-stone-400">
                    Asset entries undergo cryptographically signed verification before appearing in active bidding registries.
                  </p>
                </div>
              </div>
            </section>
          </div>

          {/* ===== Thanh hành động ===== */}
          <div className="mt-12 flex flex-col items-center justify-between gap-6 border-t border-zinc-800/60 pt-8 md:flex-row">
            {editing ? (
              <span />
            ) : (
              <div className="flex flex-wrap items-center gap-3" role="status" aria-live="polite">
                <span aria-hidden className="size-2.5 animate-pulse rounded-full bg-amber-300" />
                <span className="font-medium text-stone-100">Vault Autosave Active</span>
                <span aria-hidden className="mx-1 size-1 rounded-full bg-neutral-600" />
                <span className="font-light text-stone-400">
                  {savedAt ? `Draft saved ${savedAgo(savedAt, now)}` : 'Your text is saved as you type'}
                </span>
              </div>
            )}
            <div className="flex items-center gap-4">
              <Link
                to={backTo}
                className="rounded-lg border border-zinc-800 bg-stone-900 px-8 py-3.5 text-sm font-medium uppercase tracking-widest text-stone-300 transition hover:border-amber-300/50 hover:text-stone-100"
              >
                Cancel
              </Link>
              <button
                type="submit"
                disabled={saving || locked}
                className="nx-gold flex items-center gap-2.5 rounded-lg bg-amber-300 px-8 py-3.5 text-sm font-semibold uppercase tracking-widest text-yellow-950 transition hover:bg-amber-200 disabled:cursor-not-allowed disabled:opacity-60"
              >
                <Icon name="save" className="text-lg" />
                {saving ? 'Saving…' : editing ? 'Save changes' : 'Save item'}
              </button>
            </div>
          </div>
        </main>
      </form>

      <Footer />
    </div>
  )
}

// ─── Khối nhỏ dùng trong form ────────────────────────────────────────────────

function FieldShell({
  id,
  label,
  required,
  aside,
  asideTone,
  error,
  children,
}: {
  id: string
  label: string
  required?: boolean
  /** Chữ nhỏ bên phải nhãn: "Optional" hoặc bộ đếm ký tự */
  aside?: string
  asideTone?: 'count'
  error?: string
  children: ReactNode
}) {
  return (
    <div>
      <div className="mb-2 flex items-baseline justify-between gap-3">
        <label htmlFor={id} className="text-sm font-medium text-stone-200">
          {label} {required && <span className="text-amber-300">*</span>}
        </label>
        {aside && (
          <span className={asideTone === 'count' ? 'text-sm text-stone-400' : 'text-xs uppercase tracking-[0.15em] text-neutral-600'}>
            {aside}
          </span>
        )}
      </div>
      {children}
      {error && (
        <p role="alert" className="mt-2 text-xs text-red-300">
          {error}
        </p>
      )}
    </div>
  )
}

function Hint({ children }: { children: ReactNode }) {
  return <p className="mt-2 text-sm font-light text-stone-500">{children}</p>
}
