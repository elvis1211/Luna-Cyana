import { useEffect, useMemo, useRef, useState } from 'react'
import type { FormEvent, ReactNode } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { Eyebrow } from '../components/common/Eyebrow'
import { Icon } from '../components/common/Icon'
import { Footer } from '../components/layout/Footer'
import { Navbar } from '../components/layout/Navbar'
import { ProductImagePicker } from '../components/seller-product/ProductImagePicker'
import { fromUrl, releaseImage } from '../utils/pickedImage'
import type { PickedImage } from '../utils/pickedImage'
import { reviewCard, reviewCardTitle } from '../components/staff/reviewStyles'
import { getErrorMessage } from '../services/apiError'
import { categoryService } from '../services/categoryService'
import { sellerProductService } from '../services/sellerProductService'
import type { Category } from '../types/category'
import type { InventoryType, ProductSnapshot } from '../types/reviewTask'
import type { ProductInput, SaveOutcome, SellerProductDetail } from '../types/sellerProduct'
import { formatDong } from '../utils/format'
import { CONDITION_MAX, NAME_MAX, validateProduct } from '../utils/productRules'
import type { ProductFieldErrors } from '../utils/productRules'
import { DIRECT_DESCRIPTION_MAX, DIRECT_DESCRIPTION_MIN, INVENTORY_LABEL } from '../utils/reviewCriteria'

const inputCls =
  'w-full rounded-lg border bg-[#03111c] px-3.5 py-2.5 text-sm text-stone-100 placeholder:text-stone-600 focus:outline-none disabled:opacity-60 [color-scheme:dark]'
const ok = 'border-stone-700 focus:border-amber-300'
const bad = 'border-red-400 focus:border-red-400'

interface FormState {
  inventory_type: InventoryType
  category_id: string
  name: string
  brand: string
  serial: string
  quantity: string
  condition: string
  description: string
  price: string
}

const EMPTY: FormState = {
  inventory_type: 'DIRECT_SALE',
  category_id: '',
  name: '',
  brand: '',
  serial: '',
  quantity: '1',
  condition: '',
  description: '',
  price: '',
}

function fromSnapshot(snapshot: ProductSnapshot, detail: SellerProductDetail): FormState {
  return {
    inventory_type: detail.inventory_type,
    category_id: detail.category_id,
    name: snapshot.name,
    brand: snapshot.brand ?? '',
    serial: snapshot.serial ?? '',
    quantity: String(snapshot.quantity),
    condition: snapshot.condition ?? '',
    description: snapshot.description,
    price: snapshot.price != null ? String(snapshot.price) : '',
  }
}

const NOTICE: Record<SaveOutcome, (name: string, no: number) => string> = {
  SUBMITTED: (name) => `Đã gửi "${name}" cho bộ phận kiểm duyệt. Sản phẩm chỉ hiển thị sau khi được phê duyệt.`,
  RESUBMITTED: (name, no) => `Đã gửi lại "${name}" (lần gửi ${no}).`,
  REVISION_SUBMITTED: (name) => `Đã gửi bản chỉnh sửa của "${name}". Bản đang bán vẫn hiệu lực cho tới khi bản sửa được duyệt.`,
  APPLIED_DIRECTLY: (name) => `Đã cập nhật giá/số lượng của "${name}". Thay đổi có hiệu lực ngay.`,
}

function Field({ label, htmlFor, required, hint, error, children }: { label: string; htmlFor: string; required?: boolean; hint?: ReactNode; error?: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={htmlFor} className="text-xs font-bold text-stone-100">
        {label} {required ? <span className="text-red-400">*</span> : <span className="font-normal text-stone-500">(tuỳ chọn)</span>}
      </label>
      {children}
      {error ? (
        <p id={`${htmlFor}-error`} className="text-xs text-red-400">
          {error}
        </p>
      ) : (
        hint && <p className="text-[0.6875rem] text-stone-500">{hint}</p>
      )}
    </div>
  )
}

export function SellerProductFormPage() {
  const { productId } = useParams()
  // key: đổi giữa tạo mới / sửa sản phẩm khác thì khởi tạo lại form
  return <ProductForm key={productId ?? 'new'} productId={productId ?? null} />
}

function ProductForm({ productId }: { productId: string | null }) {
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const editing = productId !== null
  const [detail, setDetail] = useState<SellerProductDetail | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [loading, setLoading] = useState(editing)
  const [categories, setCategories] = useState<Category[]>([])
  const [form, setForm] = useState<FormState>(() => ({ ...EMPTY, inventory_type: params.get('kho') === 'CONSIGNMENT' ? 'CONSIGNMENT' : 'DIRECT_SALE' }))
  const [images, setImages] = useState<PickedImage[]>([])
  const [errors, setErrors] = useState<ProductFieldErrors>({})
  const [submitError, setSubmitError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const imagesRef = useRef<PickedImage[]>([])
  useEffect(() => {
    imagesRef.current = images
  }, [images])

  // Thu hồi object URL của ảnh xem trước khi rời trang
  useEffect(() => () => imagesRef.current.forEach(releaseImage), [])

  useEffect(() => {
    let active = true
    categoryService
      .list({ status: 'ACTIVE', size: 50 })
      .then((res) => active && setCategories(res.items))
      .catch(() => active && setCategories([]))
    return () => {
      active = false
    }
  }, [])

  useEffect(() => {
    if (!productId) return
    let active = true
    sellerProductService
      .getMyProduct(productId)
      .then((data) => {
        if (!active) return
        // Luôn bắt đầu từ bản đang áp dụng (kể cả khi bản sửa trước bị từ chối) để không vô tình gửi lại nội dung đã bị từ chối;
        // phản hồi của bản sửa vẫn hiện ở đầu form
        const source = data.product
        setDetail(data)
        setForm(fromSnapshot(source, data))
        setImages(source.image_urls.map(fromUrl))
        setLoading(false)
      })
      .catch((cause) => {
        if (!active) return
        setLoadError(getErrorMessage(cause))
        setLoading(false)
      })
    return () => {
      active = false
    }
  }, [productId])

  const direct = form.inventory_type === 'DIRECT_SALE'
  const hasSerial = form.serial.trim() !== ''
  const descLength = form.description.trim().length

  const blockedReason = useMemo(() => {
    if (!detail) return null
    if (detail.locked_reason) return detail.locked_reason
    if (detail.status === 'PENDING_REVIEW') return 'Hồ sơ đang chờ duyệt nên chưa thể chỉnh sửa.'
    if (detail.revision?.status === 'PENDING_REVIEW') return 'Bản chỉnh sửa trước đang chờ duyệt. Mỗi sản phẩm chỉ có một bản sửa chờ duyệt.'
    return null
  }, [detail])

  function set<K extends keyof FormState>(key: K, value: FormState[K]) {
    setForm((prev) => {
      const next = { ...prev, [key]: value }
      // Có Serial thì số lượng luôn bằng 1 (BR-INV-02)
      if (key === 'serial' && String(value).trim()) next.quantity = '1'
      return next
    })
    if (errors[key as keyof ProductFieldErrors]) setErrors((prev) => ({ ...prev, [key]: undefined }))
  }

  function toInput(imageUrls: string[]): ProductInput {
    const price = form.price.trim() === '' ? null : Number(form.price)
    return {
      inventory_type: form.inventory_type,
      category_id: form.category_id,
      name: form.name.trim(),
      brand: form.brand.trim() || null,
      serial: form.serial.trim() || null,
      quantity: Number(form.quantity),
      condition: form.condition.trim() || null,
      description: form.description.trim(),
      price: direct ? price : null,
      image_urls: imageUrls,
    }
  }

  async function submit(e: FormEvent) {
    e.preventDefault()
    setSubmitError(null)
    const draft = toInput([])
    const found = validateProduct(draft, images.length)
    setErrors(found)
    if (Object.keys(found).length > 0) {
      document.getElementById(`f-${Object.keys(found)[0]}`)?.focus()
      return
    }
    setSaving(true)
    try {
      // Tải ảnh mới trước, giữ nguyên thứ tự (ảnh đầu là ảnh chính)
      const newFiles = images.filter((img) => img.file).map((img) => img.file as File)
      const uploaded = newFiles.length ? (await sellerProductService.uploadProductImages(newFiles)).urls : []
      let cursor = 0
      const urls = images.map((img) => img.remoteUrl ?? uploaded[cursor++])
      const body = toInput(urls)
      const result = editing && productId ? await sellerProductService.updateProduct(productId, body) : await sellerProductService.createProduct(body)
      navigate(`/seller/inventory/${encodeURIComponent(result.product.product_id)}`, {
        state: { notice: NOTICE[result.outcome](body.name, result.product.submission_no) },
      })
    } catch (cause) {
      setSubmitError(getErrorMessage(cause))
      setSaving(false)
    }
  }

  const backTo = editing && productId ? `/seller/inventory/${encodeURIComponent(productId)}` : `/seller/inventory${direct ? '' : '?kho=CONSIGNMENT'}`
  const approved = detail?.status === 'APPROVED'
  const feedback = detail?.revision?.status === 'REJECTED' ? detail.revision.reject_reason : detail?.status === 'REJECTED' ? detail.reject_reason : null
  const title = !editing ? 'Thêm sản phẩm' : detail?.status === 'REJECTED' ? 'Sửa và gửi lại' : 'Chỉnh sửa sản phẩm'
  const submitLabel = !editing
    ? 'Gửi duyệt'
    : detail?.status === 'REJECTED'
      ? `Gửi lại (lần gửi ${detail.submission_no + 1})`
      : 'Lưu thay đổi'

  return (
    <div className="min-h-screen">
      <Navbar />
      <main className="mx-auto flex w-full max-w-[960px] flex-col gap-6 px-4 py-10 sm:px-8">
        <Link to={backTo} className="inline-flex items-center gap-1.5 self-start text-xs font-medium text-stone-400 transition hover:text-amber-300">
          <Icon name="arrow_back" className="text-sm!" /> {editing ? 'Quay lại sản phẩm' : 'Kho của tôi'}
        </Link>
        <header className="flex flex-col gap-2">
          <Eyebrow>KHO NGƯỜI BÁN</Eyebrow>
          <h1 className="bm-ui-title text-3xl text-stone-50">{title}</h1>
          <p className="text-sm text-stone-400">
            {editing
              ? 'Thay đổi nội dung sẽ được bộ phận kiểm duyệt xem lại.'
              : 'Sản phẩm sẽ được gửi cho bộ phận kiểm duyệt và chỉ vào kho sau khi được phê duyệt.'}
          </p>
        </header>

        {loading ? (
          <p className="text-sm text-stone-400">Đang tải sản phẩm…</p>
        ) : loadError ? (
          <div role="alert" className={`text-sm text-red-300 ${reviewCard}`}>Không tải được sản phẩm. {loadError}</div>
        ) : blockedReason ? (
          <div className={`flex flex-col items-start gap-3 ${reviewCard}`}>
            <p className="flex items-center gap-2 text-sm text-stone-200">
              <Icon name="lock" className="text-lg! text-stone-500" /> {blockedReason}
            </p>
            <Link to={backTo} className="nx-ghost inline-flex min-h-9 items-center px-4 text-xs!">
              Quay lại
            </Link>
          </div>
        ) : (
          <form onSubmit={submit} noValidate className="flex flex-col gap-6">
            {feedback && (
              <div role="alert" className="rounded-xl border border-red-400/50 bg-red-900 px-4 py-3 text-sm text-red-300">
                <p className="font-bold text-red-400">Phản hồi của bộ phận kiểm duyệt</p>
                <p className="mt-1 break-words">{feedback}</p>
              </div>
            )}
            {approved && (
              <div className="rounded-xl border border-amber-300/25 bg-amber-300/[0.06] px-4 py-3 text-xs leading-5 text-stone-300">
                Bản đang bán vẫn hiệu lực cho tới khi bản chỉnh sửa được duyệt.
                {direct && ' Riêng giá bán và số lượng của Kho Bày Bán được cập nhật ngay, không cần duyệt.'}
              </div>
            )}

            <section className={reviewCard}>
              <h2 className={reviewCardTitle}>Loại kho</h2>
              {editing ? (
                <p className="mt-3 text-sm text-stone-200">
                  {INVENTORY_LABEL[form.inventory_type]}
                  <span className="ml-2 text-xs text-stone-500">Không thể chuyển sang kho khác; cần tạo hồ sơ mới.</span>
                </p>
              ) : (
                <div role="radiogroup" aria-label="Loại kho" className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {(
                    [
                      { key: 'DIRECT_SALE', desc: 'Bán với giá cố định do bạn đặt. Sau khi được duyệt có thể niêm yết ngay.' },
                      { key: 'CONSIGNMENT', desc: 'Nguồn hàng để đăng ký dịch vụ ký gửi đấu giá. Bắt buộc khai báo tình trạng.' },
                    ] as { key: InventoryType; desc: string }[]
                  ).map((opt) => (
                    <button
                      key={opt.key}
                      type="button"
                      role="radio"
                      aria-checked={form.inventory_type === opt.key}
                      onClick={() => set('inventory_type', opt.key)}
                      className={`rounded-lg border p-4 text-left transition ${
                        form.inventory_type === opt.key ? 'border-amber-300/70 bg-amber-300/[0.07]' : 'border-white/5 bg-[#0a2537] hover:border-amber-300/30'
                      }`}
                    >
                      <span className={`block text-sm font-bold ${form.inventory_type === opt.key ? 'text-amber-300' : 'text-stone-100'}`}>
                        {INVENTORY_LABEL[opt.key]}
                      </span>
                      <span className="mt-1 block text-xs leading-5 text-stone-400">{opt.desc}</span>
                    </button>
                  ))}
                </div>
              )}
            </section>

            <section className={`flex flex-col gap-5 ${reviewCard}`}>
              <h2 className={reviewCardTitle}>Thông tin sản phẩm</h2>
              <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
                <Field label="Danh mục" htmlFor="f-category_id" required error={errors.category_id}>
                  <select
                    id="f-category_id"
                    value={form.category_id}
                    onChange={(e) => set('category_id', e.target.value)}
                    aria-invalid={errors.category_id ? true : undefined}
                    className={`${inputCls} ${errors.category_id ? bad : ok}`}
                  >
                    <option value="">Chọn danh mục</option>
                    {categories.map((c) => (
                      <option key={c.categoryId} value={c.categoryId}>
                        {c.categoryName}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label="Tên sản phẩm" htmlFor="f-name" required error={errors.name}>
                  <input
                    id="f-name"
                    value={form.name}
                    maxLength={NAME_MAX}
                    onChange={(e) => set('name', e.target.value)}
                    aria-invalid={errors.name ? true : undefined}
                    className={`${inputCls} ${errors.name ? bad : ok}`}
                  />
                </Field>
                <Field label="Thương hiệu / Nhà sản xuất" htmlFor="f-brand">
                  <input id="f-brand" value={form.brand} maxLength={100} onChange={(e) => set('brand', e.target.value)} className={`${inputCls} ${ok}`} />
                </Field>
                <Field label="Serial" htmlFor="f-serial" hint="Có Serial thì số lượng cố định là 1.">
                  <input id="f-serial" value={form.serial} maxLength={100} onChange={(e) => set('serial', e.target.value)} className={`${inputCls} ${ok}`} />
                </Field>
                <Field label="Số lượng" htmlFor="f-quantity" required error={errors.quantity}>
                  <input
                    id="f-quantity"
                    type="number"
                    min={1}
                    step={1}
                    inputMode="numeric"
                    value={form.quantity}
                    disabled={hasSerial}
                    onChange={(e) => set('quantity', e.target.value)}
                    aria-invalid={errors.quantity ? true : undefined}
                    className={`${inputCls} ${errors.quantity ? bad : ok}`}
                  />
                </Field>
                <Field
                  label="Tình trạng"
                  htmlFor="f-condition"
                  required={!direct}
                  error={errors.condition}
                  hint={direct ? 'Thông tin tham khảo cho người mua.' : `Tối đa ${CONDITION_MAX} ký tự, ví dụ "Đã qua sử dụng, còn 95%".`}
                >
                  <input
                    id="f-condition"
                    value={form.condition}
                    maxLength={CONDITION_MAX}
                    onChange={(e) => set('condition', e.target.value)}
                    aria-invalid={errors.condition ? true : undefined}
                    className={`${inputCls} ${errors.condition ? bad : ok}`}
                  />
                </Field>
              </div>

              <Field
                label="Mô tả"
                htmlFor="f-description"
                required
                error={errors.description}
                hint={
                  <span className="flex justify-between gap-3">
                    <span>{direct ? `Hàng bán trực tiếp: ${DIRECT_DESCRIPTION_MIN}–${DIRECT_DESCRIPTION_MAX} ký tự.` : 'Mô tả rõ, nhất quán với ảnh và tình trạng.'}</span>
                    <span className="tabular-nums">{descLength}{direct ? `/${DIRECT_DESCRIPTION_MAX}` : ''} ký tự</span>
                  </span>
                }
              >
                <textarea
                  id="f-description"
                  rows={5}
                  value={form.description}
                  maxLength={direct ? DIRECT_DESCRIPTION_MAX + 50 : 5000}
                  onChange={(e) => set('description', e.target.value)}
                  aria-invalid={errors.description ? true : undefined}
                  className={`${inputCls} resize-y leading-6 ${errors.description ? bad : ok}`}
                />
              </Field>

              {direct && (
                <Field
                  label="Giá bán (VND)"
                  htmlFor="f-price"
                  required
                  error={errors.price}
                  hint={form.price && Number(form.price) > 0 ? formatDong(Number(form.price)) : 'Giá do bạn quyết định; bộ phận kiểm duyệt không định giá.'}
                >
                  <input
                    id="f-price"
                    type="number"
                    min={1}
                    step={1000}
                    inputMode="numeric"
                    value={form.price}
                    onChange={(e) => set('price', e.target.value)}
                    aria-invalid={errors.price ? true : undefined}
                    className={`${inputCls} sm:max-w-xs ${errors.price ? bad : ok}`}
                  />
                </Field>
              )}
            </section>

            <section className={reviewCard}>
              <h2 className={reviewCardTitle}>
                Hình ảnh <span className="text-red-400">*</span>
              </h2>
              <div id="f-image_urls" tabIndex={-1} className="mt-4 outline-none">
                <ProductImagePicker
                  images={images}
                  onChange={(next) => {
                    setImages(next)
                    if (errors.image_urls) setErrors((prev) => ({ ...prev, image_urls: undefined }))
                  }}
                  error={errors.image_urls}
                  disabled={saving}
                />
              </div>
            </section>

            {submitError && (
              <div role="alert" className="rounded-xl border border-red-400/40 bg-red-900/70 px-4 py-3 text-sm text-red-300">
                {submitError}
              </div>
            )}

            <div className="flex flex-wrap justify-end gap-3">
              <Link to={backTo} className="nx-ghost inline-flex min-h-10 items-center px-5">
                Huỷ
              </Link>
              <button type="submit" disabled={saving} className="nx-gold inline-flex min-h-10 items-center px-6">
                {saving ? 'Đang gửi…' : submitLabel}
              </button>
            </div>
          </form>
        )}
      </main>
      <Footer />
    </div>
  )
}
