import { useEffect, useMemo, useRef, useState } from 'react'
import type { FormEvent, ReactNode } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { SellerLayout } from '../../components/seller/SellerLayout'
import { Banner, PageHeader } from '../../components/buyer/BuyerUi'
import { btnGhost, btnPrimary, inputCls } from '../../components/buyer/buyerStyles'
import { EmptyBlock } from '../../components/guest/LunaUi'
import { money } from '../../components/guest/lunaFormat'
import { Icon } from '../../components/common/Icon'
import { ProductImagePicker } from '../../components/seller-product/ProductImagePicker'
import { getErrorMessage } from '../../services/apiError'
import { categoryService } from '../../services/categoryService'
import { sellerProductService } from '../../services/sellerProductService'
import type { Category, CategoryBrands } from '../../types/category'
import type { InventoryType, ProductSnapshot } from '../../types/reviewTask'
import type { ProductInput, SaveOutcome, SellerProductDetail } from '../../types/sellerProduct'
import { fromUrl, releaseImage } from '../../utils/pickedImage'
import type { PickedImage } from '../../utils/pickedImage'
import { CONDITION_MAX, NAME_MAX, validateProduct } from '../../utils/productRules'
import type { ProductFieldErrors } from '../../utils/productRules'
import { DIRECT_DESCRIPTION_MAX, DIRECT_DESCRIPTION_MIN, IMAGE_MAX, IMAGE_MIN } from '../../utils/reviewCriteria'
import { KHO_LABEL } from '../../components/seller/product/productLabels'

interface FormState {
  shipping_weight_grams: string
  shipping_length_cm: string
  shipping_width_cm: string
  shipping_height_cm: string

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

const EMPTY: FormState = { shipping_weight_grams: '', shipping_length_cm: '', shipping_width_cm: '', shipping_height_cm: '',  inventory_type: 'DIRECT_SALE', category_id: '', name: '', brand: '', serial: '', quantity: '1', condition: '', description: '', price: '' }

function fromSnapshot(s: ProductSnapshot, d: SellerProductDetail): FormState {
  return {
    shipping_weight_grams: s.shipping_weight_grams != null ? String(s.shipping_weight_grams) : '',
    shipping_length_cm: s.shipping_length_cm != null ? String(s.shipping_length_cm) : '',
    shipping_width_cm: s.shipping_width_cm != null ? String(s.shipping_width_cm) : '',
    shipping_height_cm: s.shipping_height_cm != null ? String(s.shipping_height_cm) : '',
    inventory_type: d.inventory_type,
    category_id: d.category_id,
    name: s.name,
    brand: s.brand ?? '',
    serial: s.serial ?? '',
    quantity: String(s.quantity),
    condition: s.condition ?? '',
    description: s.description,
    price: s.price != null ? String(s.price) : '',
  }
}

const NOTICE: Record<SaveOutcome, (name: string, no: number) => string> = {
  SUBMITTED: (name) => `Đã gửi "${name}" cho bộ phận thẩm định. Sản phẩm chỉ hiển thị sau khi được duyệt.`,
  RESUBMITTED: (name, no) => `Đã gửi lại "${name}" (lần gửi ${no}).`,
  REVISION_SUBMITTED: (name) => `Đã gửi bản chỉnh sửa của "${name}". Bản đang bán vẫn hiệu lực cho tới khi bản sửa được duyệt.`,
  APPLIED_DIRECTLY: (name) => `Đã cập nhật giá/số lượng của "${name}". Thay đổi có hiệu lực ngay.`,
}

const KINDS: { key: InventoryType; icon: string; badge: string; text: string; note: string }[] = [
  { key: 'DIRECT_SALE', icon: 'shopping_bag', badge: 'Niêm yết ngay', text: 'Giá niêm yết cố định do bạn đặt. Người mua thanh toán qua ví Luna Cyana hoặc VNPAY.', note: 'Lên sàn ngay sau khi được duyệt' },
  { key: 'CONSIGNMENT', icon: 'gavel', badge: 'Thẩm định chọn lọc', text: 'Bộ phận đấu giá thẩm định, đề xuất giá khởi điểm và xếp vào phiên Online hoặc Premium.', note: 'Bắt buộc khai báo tình trạng' },
]

const fieldCls = (bad?: string) => `${inputCls} ${bad ? '!border-luna-danger focus:!border-luna-danger' : ''}`

function Field({ label, htmlFor, required, hint, counter, error, children }: { label: string; htmlFor: string; required?: boolean; hint?: ReactNode; counter?: string; error?: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-center justify-between gap-2">
        <label htmlFor={htmlFor} className="text-[11px] font-semibold uppercase tracking-wider text-luna-body">
          {label} {required ? <span className="text-luna-danger">*</span> : <span className="normal-case tracking-normal text-luna-muted">(tuỳ chọn)</span>}
        </label>
        {counter && <span className="luna-num text-[11px] text-luna-muted">{counter}</span>}
      </div>
      {children}
      {error ? <p id={`${htmlFor}-error`} className="text-xs text-luna-danger">{error}</p> : hint && <p className="text-xs text-luna-muted">{hint}</p>}
    </div>
  )
}

function Section({ step, icon, title, sub, children }: { step: number; icon: string; title: string; sub?: string; children: ReactNode }) {
  return (
    <section className="rounded-luna border border-luna-line bg-luna-elevated/50 p-5 shadow-[0_12px_32px_-8px_rgb(1_10_17/0.65)] sm:p-6">
      <div className="mb-5 flex items-start gap-3">
        <span className="relative grid size-10 shrink-0 place-items-center rounded-full bg-luna-primary/15 text-luna-primary">
          <Icon name={icon} className="text-xl" />
          <span className="luna-num absolute -right-1 -top-1 grid size-5 place-items-center rounded-full bg-luna-primary text-[10px] font-bold text-luna-on-primary">{step}</span>
        </span>
        <div>
          <h2 className="text-lg font-semibold text-luna-text">{title}</h2>
          {sub && <p className="mt-0.5 text-sm text-luna-body">{sub}</p>}
        </div>
      </div>
      {children}
    </section>
  )
}

/** Thêm / sửa sản phẩm (Thêm_sản_phẩm_seller.html) */
export function SellerProductFormPage() {
  const { productId } = useParams()
  return (
    <SellerLayout title={productId ? 'Chỉnh sửa sản phẩm' : 'Thêm sản phẩm'}>
      <ProductForm key={productId ?? 'new'} productId={productId ?? null} />
    </SellerLayout>
  )
}

function ProductForm({ productId }: { productId: string | null }) {
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const editing = productId !== null
  const [detail, setDetail] = useState<SellerProductDetail | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [loading, setLoading] = useState(editing)
  const [categories, setCategories] = useState<Category[]>([])
  // Lựa chọn thương hiệu của danh mục đang chọn; key = category_id để biết dữ liệu thuộc danh mục nào
  const [brandOptions, setBrandOptions] = useState<CategoryBrands | null>(null)
  const [form, setForm] = useState<FormState>(() => ({ ...EMPTY, inventory_type: params.get('kho') === 'CONSIGNMENT' ? 'CONSIGNMENT' : 'DIRECT_SALE' }))
  const [images, setImages] = useState<PickedImage[]>([])
  const [errors, setErrors] = useState<ProductFieldErrors>({})
  const [submitError, setSubmitError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const imagesRef = useRef<PickedImage[]>([])
  useEffect(() => { imagesRef.current = images }, [images])
  // Thu hồi object URL của ảnh xem trước khi rời trang
  useEffect(() => () => imagesRef.current.forEach(releaseImage), [])

  useEffect(() => {
    let alive = true
    categoryService.list({ status: 'ACTIVE', size: 50 }).then((res) => alive && setCategories(res.items), () => alive && setCategories([]))
    return () => { alive = false }
  }, [])

  useEffect(() => {
    if (!form.category_id) return
    let alive = true
    categoryService.brands(form.category_id).then((res) => alive && setBrandOptions(res), () => alive && setBrandOptions(null))
    return () => { alive = false }
  }, [form.category_id])

  useEffect(() => {
    if (!productId) return
    let alive = true
    sellerProductService
      .getMyProduct(productId)
      .then((data) => {
        if (!alive) return
        // Luôn bắt đầu từ bản đang áp dụng để không vô tình gửi lại nội dung đã bị từ chối; phản hồi vẫn hiện ở đầu form
        setDetail(data)
        setForm(fromSnapshot(data.product, data))
        setImages(data.product.image_urls.map(fromUrl))
      })
      .catch((cause) => alive && setLoadError(getErrorMessage(cause)))
      .finally(() => alive && setLoading(false))
    return () => { alive = false }
  }, [productId])

  const direct = form.inventory_type === 'DIRECT_SALE'
  const hasSerial = form.serial.trim() !== ''
  const descLength = form.description.trim().length

  const parcelFillOnly = !!(detail?.locked_reason && detail.status === 'APPROVED' &&
    [detail.product.shipping_weight_grams,detail.product.shipping_length_cm,detail.product.shipping_width_cm,detail.product.shipping_height_cm].some((value) => value == null))
  const blockedReason = useMemo(() => {
    if (!detail) return null
    if (detail.locked_reason && !parcelFillOnly) return detail.locked_reason
    if (detail.status === 'PENDING_REVIEW') return 'Hồ sơ đang chờ duyệt nên chưa thể chỉnh sửa.'
    if (detail.revision?.status === 'PENDING_REVIEW') return 'Bản chỉnh sửa trước đang chờ duyệt. Mỗi sản phẩm chỉ có một bản sửa chờ duyệt.'
    return null
  }, [detail,parcelFillOnly])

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
    return {
      inventory_type: form.inventory_type,
      category_id: form.category_id,
      name: form.name.trim(),
      brand: form.brand.trim() || null,
      serial: form.serial.trim() || null,
      quantity: Number(form.quantity),
      condition: form.condition.trim() || null,
      description: form.description.trim(),
      // Kho Ký Gửi không gửi giá: giá sàn mong muốn khai báo khi gửi yêu cầu ký gửi
      price: !direct || form.price.trim() === '' ? null : Number(form.price),
      shipping_weight_grams: form.shipping_weight_grams.trim() === '' ? null : Number(form.shipping_weight_grams),
      shipping_length_cm: form.shipping_length_cm.trim() === '' ? null : Number(form.shipping_length_cm),
      shipping_width_cm: form.shipping_width_cm.trim() === '' ? null : Number(form.shipping_width_cm),
      shipping_height_cm: form.shipping_height_cm.trim() === '' ? null : Number(form.shipping_height_cm),
      image_urls: imageUrls,
    }
  }

  async function submit(e: FormEvent) {
    e.preventDefault()
    setSubmitError(null)
    const checked = validateProduct(toInput([]), images.length)
    const found = parcelFillOnly ? Object.fromEntries(Object.entries(checked).filter(([key]) => key.startsWith("shipping_"))) : checked
    setErrors(found)
    if (Object.keys(found).length > 0) {
      document.getElementById(`f-${Object.keys(found)[0]}`)?.focus()
      return
    }
    setSaving(true)
    try {
      // Tải ảnh mới trước, giữ nguyên thứ tự (ảnh đầu là ảnh bìa)
      const newFiles = images.filter((img) => img.file).map((img) => img.file as File)
      const uploaded = newFiles.length ? (await sellerProductService.uploadProductImages(newFiles)).urls : []
      let cursor = 0
      const body = toInput(images.map((img) => img.remoteUrl ?? uploaded[cursor++]))
      const result = editing && productId ? await sellerProductService.updateProduct(productId, body) : await sellerProductService.createProduct(body)
      navigate(`/seller/inventory/${encodeURIComponent(result.product.product_id)}`, { state: { notice: NOTICE[result.outcome](body.name, result.product.submission_no) } })
    } catch (cause) {
      setSubmitError(getErrorMessage(cause))
      setSaving(false)
    }
  }

  const backTo = editing && productId ? `/seller/inventory/${encodeURIComponent(productId)}` : `/seller/inventory${direct ? '' : '?kho=CONSIGNMENT'}`
  const approved = detail?.status === 'APPROVED'
  const feedback = detail?.revision?.status === 'REJECTED' ? detail.revision.reject_reason : detail?.status === 'REJECTED' ? detail.reject_reason : null
  const title = !editing ? 'Thêm sản phẩm mới' : detail?.status === 'REJECTED' ? 'Sửa và gửi lại' : 'Chỉnh sửa sản phẩm'
  const submitLabel = !editing ? 'Gửi thẩm định' : detail?.status === 'REJECTED' ? `Gửi lại (lần ${detail.submission_no + 1})` : 'Lưu thay đổi'
  const steps = [
    { icon: 'photo_camera', label: 'Hình ảnh', done: images.length >= IMAGE_MIN },
    { icon: 'description', label: 'Thông tin chi tiết', done: !!(form.category_id && form.name.trim() && form.description.trim()) },
    { icon: 'inventory_2', label: 'Đóng gói', done: !!(form.shipping_weight_grams && form.shipping_length_cm && form.shipping_width_cm && form.shipping_height_cm) },
    { icon: 'sell', label: direct ? 'Giá & số lượng' : 'Số lượng', done: !!((!direct || form.price) && Number(form.quantity) >= 1) },
  ]

  return (
    <div className="flex flex-col gap-6">
      <Link to={backTo} className="flex items-center gap-1.5 self-start text-sm text-luna-body hover:text-luna-primary"><Icon name="arrow_back" className="text-base" />{editing ? 'Quay lại sản phẩm' : 'Quay lại kho của tôi'}</Link>
      <PageHeader
        trail={['Kênh người bán', 'Kho', editing ? 'Chỉnh sửa' : 'Thêm mới']}
        title={title}
        text={editing ? 'Thay đổi nội dung sẽ được bộ phận thẩm định xem lại.' : 'Chọn kho và hoàn thành 4 bước để gửi bộ phận thẩm định. Sản phẩm chỉ lên sàn sau khi được duyệt.'}
      />

      {loading ? (
        <div className="h-96 rounded-luna bg-luna-elevated/50 motion-safe:animate-pulse" aria-busy="true" />
      ) : loadError ? (
        <EmptyBlock icon="cloud_off" title="Không tải được sản phẩm" text={loadError}>
          <Link to="/seller/inventory" className={btnPrimary}>Về kho của tôi</Link>
        </EmptyBlock>
      ) : blockedReason ? (
        <EmptyBlock icon="lock" title="Chưa thể chỉnh sửa" text={blockedReason}>
          <Link to={backTo} className={btnPrimary}>Quay lại</Link>
        </EmptyBlock>
      ) : (
        <form onSubmit={submit} noValidate className="grid items-start gap-6 lg:grid-cols-12">
          <div className="flex min-w-0 flex-col gap-6 lg:col-span-8">
            {feedback && <Banner tone="alert" icon="report" title="Phản hồi của bộ phận thẩm định">{feedback}</Banner>}
            {approved && (
              <Banner tone="info" icon="info">
                Bản đang bán vẫn hiệu lực cho tới khi bản chỉnh sửa được duyệt.
              </Banner>
            )}

            {/* Chọn kho */}
            <section className="rounded-luna border border-luna-line bg-luna-elevated/50 p-5 sm:p-6">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-sm font-semibold uppercase tracking-wider text-luna-text">Chọn kho lưu trữ <span className="text-luna-danger">*</span></h2>
                {!editing && <span className="text-xs text-luna-body">Chọn 1 trong 2 hình thức</span>}
              </div>
              {editing ? (
                <p className="flex flex-wrap items-center gap-2 text-sm text-luna-text">
                  <Icon name={direct ? 'shopping_bag' : 'gavel'} className="text-lg text-luna-primary" />{KHO_LABEL[form.inventory_type]}
                  <span className="text-xs text-luna-body">Không chuyển được sang kho khác; cần tạo hồ sơ mới.</span>
                </p>
              ) : (
                <div role="radiogroup" aria-label="Loại kho" className="grid gap-3 sm:grid-cols-2">
                  {KINDS.map((k) => {
                    const on = form.inventory_type === k.key
                    return (
                      <button
                        key={k.key}
                        type="button"
                        role="radio"
                        aria-checked={on}
                        onClick={() => set('inventory_type', k.key)}
                        className={`relative flex flex-col gap-2 rounded-luna-sm border p-4 text-left transition ${on ? 'border-luna-primary bg-luna-primary/5 shadow-[0_0_24px_rgb(116_220_229/0.1)]' : 'border-luna-line hover:border-luna-primary/40'}`}
                      >
                        {on && <span className="absolute right-3 top-3 flex items-center gap-1 text-[11px] font-semibold text-luna-primary"><Icon name="check_circle" className="text-base" />Đang chọn</span>}
                        <span className={`grid size-10 place-items-center rounded-full ${on ? 'bg-luna-primary/15 text-luna-primary' : 'bg-luna-elevated text-luna-body'}`}><Icon name={k.icon} className="text-xl" /></span>
                        <span className="flex flex-wrap items-center gap-2">
                          <span className={`font-semibold ${on ? 'text-luna-primary' : 'text-luna-text'}`}>{KHO_LABEL[k.key]}</span>
                          <span className="rounded-full bg-luna-elevated px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-luna-body">{k.badge}</span>
                        </span>
                        <span className="text-xs leading-relaxed text-luna-body">{k.text}</span>
                        <span className="flex items-center gap-1 text-[11px] text-luna-muted"><Icon name="info" className="text-sm" />{k.note}</span>
                      </button>
                    )
                  })}
                </div>
              )}
            </section>

            {/* Thanh bước */}
            <ol className="grid grid-cols-3 gap-2" aria-label="Các bước">
              {steps.map((s, i) => (
                <li key={s.label} className={`flex items-center gap-2 rounded-luna-sm border px-3 py-2.5 text-xs sm:text-sm ${s.done ? 'border-luna-primary/40 bg-luna-primary/5 text-luna-primary' : 'border-luna-line text-luna-body'}`}>
                  <span className={`grid size-6 shrink-0 place-items-center rounded-full text-[11px] font-bold ${s.done ? 'bg-luna-primary text-luna-on-primary' : 'bg-luna-elevated text-luna-body'}`}>{s.done ? <Icon name="check" className="text-sm" /> : i + 1}</span>
                  <span className="min-w-0 truncate font-medium">{s.label}</span>
                </li>
              ))}
            </ol>

            <fieldset disabled={parcelFillOnly} className="contents">
            <Section step={1} icon="photo_camera" title="Hình ảnh sản phẩm" sub={`Ảnh rõ nét, đủ góc giúp thẩm định nhanh hơn. Cần ${IMAGE_MIN}–${IMAGE_MAX} ảnh.`}>
              <div id="f-image_urls" tabIndex={-1} className="outline-none">
                <ProductImagePicker
                  images={images}
                  onChange={(next) => { setImages(next); if (errors.image_urls) setErrors((prev) => ({ ...prev, image_urls: undefined })) }}
                  error={errors.image_urls}
                  disabled={saving || parcelFillOnly}
                />
              </div>
            </Section>

            <Section step={2} icon="description" title="Thông tin chi tiết" sub="Thông tin càng đầy đủ, hồ sơ càng dễ được duyệt.">
              <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <Field label="Tên sản phẩm" htmlFor="f-name" required error={errors.name} counter={`${form.name.length} / ${NAME_MAX}`} hint="Nên gồm thương hiệu, dòng sản phẩm, mã tham chiếu và đặc điểm nổi bật.">
                    <input id="f-name" value={form.name} maxLength={NAME_MAX} onChange={(e) => set('name', e.target.value)} aria-invalid={errors.name ? true : undefined} className={fieldCls(errors.name)} />
                  </Field>
                </div>
                <Field label="Danh mục" htmlFor="f-category_id" required error={errors.category_id}>
                  <select id="f-category_id" value={form.category_id} onChange={(e) => { set('category_id', e.target.value); if (form.brand && form.brand !== brandOptions?.otherLabel) set('brand', '') }} aria-invalid={errors.category_id ? true : undefined} className={`${fieldCls(errors.category_id)} cursor-pointer`}>
                    <option value="">Chọn danh mục</option>
                    {categories.map((c) => <option key={c.categoryId} value={c.categoryId}>{c.categoryName}</option>)}
                  </select>
                </Field>
                <Field
                  label="Thương hiệu / Xuất xứ"
                  htmlFor="f-brand"
                  required
                  error={errors.brand}
                  hint='Không có trong danh sách thì chọn "Khác". Bộ ảnh cần ít nhất 1 ảnh thấy rõ nhãn hiệu.'
                >
                  <BrandSelect value={form.brand} options={form.category_id && brandOptions?.categoryId === form.category_id ? brandOptions : null} hasCategory={!!form.category_id} onChange={(v) => set('brand', v)} invalid={!!errors.brand} />
                </Field>
                <Field label="Số serial / Mã định danh" htmlFor="f-serial" hint="Có serial thì số lượng luôn là 1.">
                  <div className="relative">
                    <input id="f-serial" value={form.serial} maxLength={100} onChange={(e) => set('serial', e.target.value)} className={`${fieldCls()} !pr-10`} />
                    <Icon name="fingerprint" className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-lg text-luna-input-ink/60" />
                  </div>
                </Field>
                <div className="sm:col-span-2">
                  <Field
                    label="Mô tả chi tiết"
                    htmlFor="f-description"
                    required
                    error={errors.description}
                    counter={`${descLength}${direct ? ` / ${DIRECT_DESCRIPTION_MAX}` : ''} ký tự`}
                    hint={direct ? `Hàng bán trực tiếp: ${DIRECT_DESCRIPTION_MIN}–${DIRECT_DESCRIPTION_MAX} ký tự.` : 'Mô tả rõ ràng, khớp với ảnh và tình trạng.'}
                  >
                    <textarea id="f-description" rows={5} value={form.description} maxLength={direct ? DIRECT_DESCRIPTION_MAX + 50 : 5000} onChange={(e) => set('description', e.target.value)} aria-invalid={errors.description ? true : undefined} className={`${fieldCls(errors.description)} resize-y leading-relaxed`} />
                  </Field>
                </div>
                <div className="sm:col-span-2">
                  <Field label="Tình trạng & phụ kiện" htmlFor="f-condition" required={!direct} error={errors.condition} counter={`${form.condition.length} / ${CONDITION_MAX}`} hint={direct ? 'Tham khảo cho người mua.' : 'Bắt buộc với kho ký gửi. Ghi rõ mức độ sử dụng, vết trầy, phụ kiện kèm theo, ví dụ "Đã qua sử dụng, còn 95%, đủ hộp và sổ bảo hành".'}>
                    <textarea id="f-condition" rows={3} value={form.condition} maxLength={CONDITION_MAX} onChange={(e) => set('condition', e.target.value)} aria-invalid={errors.condition ? true : undefined} className={`${fieldCls(errors.condition)} resize-y leading-relaxed`} />
                  </Field>
                </div>
              </div>
            </Section>

            </fieldset>
            {parcelFillOnly && <Banner tone="info" icon="inventory_2">Sản phẩm đang được khóa theo hồ sơ ký gửi hoặc phiên đấu giá. Chỉ bổ sung số đo đóng gói còn thiếu; nội dung, giá và số lượng được giữ nguyên và bản bổ sung cần được duyệt.</Banner>}
            <Section step={3} icon="inventory_2" title="Số đo đóng gói một sản phẩm" sub="Cân và đo thực tế sau khi đóng hộp, gồm vật liệu bảo vệ. Không nhập khối lượng của cả lô; hệ thống tính theo số lượng mua. Thay đổi số đo của hàng đã duyệt cần được duyệt lại.">
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Khối lượng đóng gói (g)" htmlFor="f-shipping_weight_grams" required error={errors.shipping_weight_grams}>
                  <input disabled={parcelFillOnly && detail?.product.shipping_weight_grams != null} id="f-shipping_weight_grams" type="number" min={1} max={50000} step={1} inputMode="numeric" value={form.shipping_weight_grams} onChange={(e) => set('shipping_weight_grams', e.target.value)} aria-invalid={errors.shipping_weight_grams ? true : undefined} className={fieldCls(errors.shipping_weight_grams)} />
                </Field>
                <Field label="Chiều dài đóng gói (cm)" htmlFor="f-shipping_length_cm" required error={errors.shipping_length_cm}>
                  <input disabled={parcelFillOnly && detail?.product.shipping_length_cm != null} id="f-shipping_length_cm" type="number" min={1} max={200} step={1} inputMode="numeric" value={form.shipping_length_cm} onChange={(e) => set('shipping_length_cm', e.target.value)} aria-invalid={errors.shipping_length_cm ? true : undefined} className={fieldCls(errors.shipping_length_cm)} />
                </Field>
                <Field label="Chiều rộng đóng gói (cm)" htmlFor="f-shipping_width_cm" required error={errors.shipping_width_cm}>
                  <input disabled={parcelFillOnly && detail?.product.shipping_width_cm != null} id="f-shipping_width_cm" type="number" min={1} max={200} step={1} inputMode="numeric" value={form.shipping_width_cm} onChange={(e) => set('shipping_width_cm', e.target.value)} aria-invalid={errors.shipping_width_cm ? true : undefined} className={fieldCls(errors.shipping_width_cm)} />
                </Field>
                <Field label="Chiều cao đóng gói (cm)" htmlFor="f-shipping_height_cm" required error={errors.shipping_height_cm}>
                  <input disabled={parcelFillOnly && detail?.product.shipping_height_cm != null} id="f-shipping_height_cm" type="number" min={1} max={200} step={1} inputMode="numeric" value={form.shipping_height_cm} onChange={(e) => set('shipping_height_cm', e.target.value)} aria-invalid={errors.shipping_height_cm ? true : undefined} className={fieldCls(errors.shipping_height_cm)} />
                </Field>
              </div>
              <p className="mt-3 text-xs text-luna-muted">1 kg = 1.000 g. Mỗi kiện tối đa 50.000 g và 200 cm mỗi chiều. Chưa có số đo thì người mua chưa thể nhận báo phí vận chuyển.</p>
            </Section>

            <fieldset disabled={parcelFillOnly} className="contents">
            <Section step={4} icon="sell" title={direct ? 'Giá niêm yết & số lượng' : 'Số lượng'} sub={direct ? 'Giá do bạn quyết định; bộ phận thẩm định không định giá.' : 'Không cần nhập giá ở bước này. Khi gửi yêu cầu lên phiên đấu giá, bạn khai báo giá sàn mong muốn; giá khởi điểm và giá sàn chính thức do bộ phận đấu giá đề xuất.'}>
              <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
                {direct && (
                <Field label="Giá bán niêm yết (VND)" htmlFor="f-price" required error={errors.price} hint={form.price && Number(form.price) > 0 ? <span className="luna-num text-luna-primary">{money(Number(form.price))}</span> : undefined}>
                  <div className="relative">
                    <input id="f-price" type="number" min={1} step={1000} inputMode="numeric" value={form.price} onChange={(e) => set('price', e.target.value)} aria-invalid={errors.price ? true : undefined} className={`${fieldCls(errors.price)} luna-num !pr-14`} />
                    <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs font-semibold text-luna-input-ink/60">VND</span>
                  </div>
                </Field>
                )}
                <Field label="Số lượng" htmlFor="f-quantity" required error={errors.quantity} hint={hasSerial ? 'Đã khoá theo serial.' : undefined}>
                  <div className="flex items-center gap-2">
                    <button type="button" aria-label="Giảm số lượng" disabled={hasSerial || Number(form.quantity) <= 1} onClick={() => set('quantity', String(Math.max(1, Number(form.quantity) - 1)))} className="grid size-11 shrink-0 place-items-center rounded-luna-sm border border-luna-line text-luna-body hover:text-luna-primary disabled:opacity-40"><Icon name="remove" className="text-lg" /></button>
                    <input id="f-quantity" type="number" min={1} step={1} inputMode="numeric" value={form.quantity} disabled={hasSerial} onChange={(e) => set('quantity', e.target.value)} aria-invalid={errors.quantity ? true : undefined} className={`${fieldCls(errors.quantity)} luna-num text-center`} />
                    <button type="button" aria-label="Tăng số lượng" disabled={hasSerial} onClick={() => set('quantity', String(Math.max(1, Number(form.quantity) || 0) + 1))} className="grid size-11 shrink-0 place-items-center rounded-luna-sm border border-luna-line text-luna-body hover:text-luna-primary disabled:opacity-40"><Icon name="add" className="text-lg" /></button>
                  </div>
                </Field>
              </div>
            </Section>
            </fieldset>

            {submitError && <Banner tone="alert" icon="error">{submitError}</Banner>}
            <div className="flex flex-wrap justify-end gap-3">
              <Link to={backTo} className={btnGhost}>Huỷ</Link>
              <button type="submit" disabled={saving} className={`${btnPrimary} !px-8`}>
                {saving ? <Icon name="progress_activity" className="animate-spin text-lg" /> : <Icon name="send" className="text-lg" />}
                {saving ? 'Đang gửi…' : submitLabel}
              </button>
            </div>
          </div>

          <aside className="flex flex-col gap-5 lg:sticky lg:top-24 lg:col-span-4">
            <section className="rounded-luna border border-luna-line bg-luna-elevated/50 p-5">
              <h2 className="mb-3 flex items-center gap-2 text-base font-semibold text-luna-text"><Icon name="verified" className="text-xl text-luna-primary" />Quy trình thẩm định</h2>
              <ol className="flex flex-col gap-3 text-sm text-luna-body">
                {[direct ? 'Bạn gửi hồ sơ: ảnh, thông tin, giá.' : 'Bạn gửi hồ sơ: ảnh và thông tin.', 'Bộ phận thẩm định kiểm tra ảnh và mô tả.', direct ? 'Được duyệt: sản phẩm lên kênh Mua trên sàn.' : 'Được duyệt: bạn đăng ký dịch vụ ký gửi để lên phiên.', 'Không đạt: bạn nhận phản hồi, sửa và gửi lại.'].map((t, i) => (
                  <li key={t} className="flex gap-3"><span className="luna-num grid size-6 shrink-0 place-items-center rounded-full bg-luna-primary/15 text-[11px] font-bold text-luna-primary">{i + 1}</span>{t}</li>
                ))}
              </ol>
            </section>
            <section className="rounded-luna border border-luna-line bg-luna-elevated/50 p-5 text-sm leading-relaxed text-luna-body">
              <h2 className="mb-2 flex items-center gap-2 font-semibold text-luna-text"><Icon name="photo_camera" className="text-xl text-luna-primary" />Mẹo chụp ảnh</h2>
              <ul className="flex flex-col gap-1.5">
                <li>• Ánh sáng tự nhiên, không dùng bộ lọc màu.</li>
                <li>• Chụp đủ mặt trước, mặt sau, các góc nghiêng.</li>
                <li>• Chụp rõ số serial, tem, hộp và giấy tờ đi kèm.</li>
              </ul>
            </section>
          </aside>
        </form>
      )}
    </div>
  )
}

/**
 * Thương hiệu / xuất xứ: chỉ chọn 1 trong các lựa chọn của danh mục hoặc "Khác", không nhập tự do.
 * Sản phẩm cũ đã nhập tự do trước đây vẫn hiện giá trị cũ để giữ nguyên hoặc chọn lại.
 */
function BrandSelect({ value, options, hasCategory, onChange, invalid }: {
  value: string
  options: CategoryBrands | null
  hasCategory: boolean
  onChange: (value: string) => void
  invalid: boolean
}) {
  const legacy = value && options && value !== options.otherLabel && !options.brands.includes(value) ? value : null
  return (
    <select
      id="f-brand"
      value={value}
      disabled={!hasCategory || !options}
      onChange={(e) => onChange(e.target.value)}
      aria-invalid={invalid || undefined}
      className={`${fieldCls(invalid ? 'x' : undefined)} cursor-pointer disabled:cursor-not-allowed disabled:opacity-60`}
    >
      <option value="" disabled>{!hasCategory ? 'Chọn danh mục trước' : !options ? 'Đang tải…' : 'Chọn thương hiệu'}</option>
      {options?.brands.map((b) => <option key={b} value={b}>{b}</option>)}
      {options && <option value={options.otherLabel}>{options.otherLabel}</option>}
      {legacy && <option value={legacy}>{legacy} (đã khai trước đây)</option>}
    </select>
  )
}
