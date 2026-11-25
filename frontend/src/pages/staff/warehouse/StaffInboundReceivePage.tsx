import { useEffect, useRef, useState } from 'react'
import type { ChangeEvent, FormEvent, ReactNode } from 'react'
import { Link, useLocation, useParams } from 'react-router-dom'
import { Icon } from '../../../components/common/Icon'
import { Photo } from '../../../components/staff/review/ReviewGallery'
import { getErrorMessage } from '../../../services/apiError'
import { warehouseService } from '../../../services/warehouseService'
import { useAuth } from '../../../state/authStore'
import type { InboundIssueType, InboundReceiveDetail, ReceiveChecklistItem, ReceivePhotoSlot } from '../../../types/warehouse'
import { formatDong } from '../../../utils/format'
import { STAFF_WAREHOUSE_PATHS } from '../../../utils/staffPaths'
import { backToMyTasks } from '../../../components/staff/common/backToMyTasks'

const TZ = 'Asia/Ho_Chi_Minh'
const hm = new Intl.DateTimeFormat('vi-VN', { timeZone: TZ, hour: '2-digit', minute: '2-digit', hour12: false })
const dateTime = new Intl.DateTimeFormat('vi-VN', { timeZone: TZ, dateStyle: 'short', timeStyle: 'short' })
const kg = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 3 })

const MAX_NOTE = 500
const MAX_PHOTO_BYTES = 10 * 1024 * 1024

const PHOTO_SLOTS: { slot: ReceivePhotoSlot; label: string; hint: string; icon: string }[] = [
  { slot: 'FRONT', label: 'Mặt trước hộp', hint: 'Thấy rõ nhãn vận đơn', icon: 'package_2' },
  { slot: 'SEAL', label: 'Tem niêm phong', hint: 'Cận cảnh hologram và số seal', icon: 'qr_code_2' },
  { slot: 'BACK', label: 'Mặt sau hộp', hint: 'Đáy và các góc hộp', icon: 'flip' },
  { slot: 'ITEM', label: 'Hiện vật bên trong', hint: 'Sau khi khui, trong khay đệm', icon: 'diamond' },
]

const ISSUE_TYPES: { value: InboundIssueType; label: string }[] = [
  { value: 'DAMAGED', label: 'Vỡ hỏng / móp méo' },
  { value: 'SEAL_BROKEN', label: 'Tem niêm phong rách hoặc bị bóc' },
  { value: 'WEIGHT_MISMATCH', label: 'Khối lượng lệch khai báo' },
  { value: 'OTHER', label: 'Sai lệch khác' },
]

const card = 'rounded-2xl border border-white/5 bg-luna-surface p-5 sm:p-6'

type Photos = Partial<Record<ReceivePhotoSlot, { file: File; url: string }>>

/** Màn tiếp nhận một kiện: kiểm đếm ngoại quan, cân, chụp 4 góc khi khui, chọn vị trí lưu kho rồi nhập kho (INBOUND.RECEIVE). */
const CHECKLIST: [ReceiveChecklistItem, string][] = [
  ['wrong_product', 'Khác sản phẩm đã đăng ký'],
  ['missing_accessories', 'Thiếu phụ kiện'],
  ['undisclosed_damage', 'Hư hỏng không có trong ảnh'],
  ['suspected_counterfeit', 'Nghi hàng giả'],
]

export function StaffInboundReceivePage() {
  const { orderId = '' } = useParams()
  const location = useLocation()
  const backTo = (location.state as { from?: string } | null)?.from ?? STAFF_WAREHOUSE_PATHS.inbound
  const [detail, setDetail] = useState<InboundReceiveDetail | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [reloadKey, setReloadKey] = useState(0)

  useEffect(() => {
    let active = true
    warehouseService
      .getInboundReceiveDetail(orderId)
      .then((d) => {
        if (!active) return
        setDetail(d)
        setLoadError(null)
      })
      .catch((cause) => active && setLoadError(getErrorMessage(cause)))
    return () => {
      active = false
    }
  }, [orderId, reloadKey])

  const back = (
    <Link to={backTo} className="inline-flex items-center gap-2 self-start text-sm font-semibold text-luna-body transition hover:text-luna-primary">
      <Icon name="arrow_back" className="text-lg!" /> Quay lại danh sách
    </Link>
  )

  if (!detail) {
    return (
      <div className="flex flex-col gap-6">
        {back}
        {loadError ? (
          <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-luna-danger/40 bg-luna-danger-fill/70 px-4 py-3 text-sm text-luna-danger">
            <span>Không tải được thông tin kiện. {loadError}</span>
            <button type="button" onClick={() => setReloadKey((k) => k + 1)} className="font-semibold text-luna-danger underline underline-offset-4 hover:text-luna-text">
              Thử lại
            </button>
          </div>
        ) : (
          <p className="text-sm text-luna-muted">Đang tải…</p>
        )}
      </div>
    )
  }
  // key: nạp lại form khi chuyển sang kiện khác
  return <ReceiveForm key={detail.order.order_id} detail={detail} back={back} onChange={setDetail} />
}

function ReceiveForm({ detail, back, onChange }: { detail: InboundReceiveDetail; back: ReactNode; onChange: (d: InboundReceiveDetail) => void }) {
  const { user } = useAuth()
  const staffName = user?.full_name || user?.user_name || 'Nhân viên kho'
  const { order } = detail
  const editable = order.status === 'ARRIVED'

  const [boxIntact, setBoxIntact] = useState(false)
  const [sealIntact, setSealIntact] = useState(false)
  const [weight, setWeight] = useState('')
  const [photos, setPhotos] = useState<Photos>({})
  const [photoError, setPhotoError] = useState<string | null>(null)
  const [locationId, setLocationId] = useState(() => detail.locations.find((l) => l.free_slots > 0 && (l.vip_priority || !detail.sender_tier))?.location_id ?? '')
  const [note, setNote] = useState('')
  const [checklist, setChecklist] = useState<Partial<Record<ReceiveChecklistItem, boolean>>>({})
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [reporting, setReporting] = useState(false)

  /** GHN demo: ghi nhận GHN đã giao kiện tới kho, sau đó form tiếp nhận mở ra */
  async function demoArrive() {
    setBusy(true)
    setError(null)
    try {
      onChange(await warehouseService.ghnDemoArrived(order.order_id))
    } catch (cause) {
      setError(getErrorMessage(cause))
    } finally {
      setBusy(false)
    }
  }

  // Thu hồi URL xem trước ảnh khi rời trang
  const photosRef = useRef(photos)
  useEffect(() => {
    photosRef.current = photos
  }, [photos])
  useEffect(() => () => Object.values(photosRef.current).forEach((p) => p && URL.revokeObjectURL(p.url)), [])

  const measured = weight.trim() === '' ? null : Number(weight.replace(',', '.'))
  const weightValid = measured != null && Number.isFinite(measured) && measured > 0
  // Chưa có khối lượng khai báo (đơn ký gửi không bắt khai cân nặng): ghi đúng số Operations cân, không so khớp
  const declared = detail.declared_weight_kg != null && detail.declared_weight_kg > 0 ? detail.declared_weight_kg : null
  const weightDiff = weightValid && declared != null ? measured - declared : null
  const weightMatch = weightValid && (declared == null || Math.abs(weightDiff!) <= detail.weight_tolerance_kg + 1e-9)
  const photoCount = PHOTO_SLOTS.filter((p) => photos[p.slot]).length
  const chosenLocation = detail.locations.find((l) => l.location_id === locationId)

  const missing = [
    !boxIntact && 'Xác nhận vỏ hộp nguyên vẹn',
    !sealIntact && 'Xác nhận tem niêm phong không rách',
    !weightValid ? 'Nhập khối lượng cân thực tế' : !weightMatch && 'Khối lượng lệch khai báo: hãy báo cáo sai lệch',
    photoCount < 4 && `Chụp đủ 4 góc khui kiện (còn ${4 - photoCount})`,
    // v0.8 mục 5.4: vị trí kho không bắt buộc; tick mục checklist nào thì phải ghi chú
    Object.values(checklist).some(Boolean) && !note.trim() && 'Ghi chú cho mục checklist đã tick',
  ].filter(Boolean) as string[]

  function pickPhoto(slot: ReceivePhotoSlot, e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    if (!file.type.startsWith('image/')) return setPhotoError('Chỉ nhận tệp ảnh (JPG, PNG, HEIC…).')
    if (file.size > MAX_PHOTO_BYTES) return setPhotoError('Ảnh vượt quá 10 MB. Chụp lại ở độ phân giải thấp hơn.')
    setPhotoError(null)
    setPhotos((prev) => {
      const old = prev[slot]
      if (old) URL.revokeObjectURL(old.url)
      return { ...prev, [slot]: { file, url: URL.createObjectURL(file) } }
    })
  }

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (missing.length || !weightValid) return
    setBusy(true)
    setError(null)
    try {
      const next = await warehouseService.receiveInboundOrder(order.order_id, {
        measured_weight_kg: measured,
        box_intact: boxIntact,
        seal_intact: sealIntact,
        location_id: chosenLocation?.location_id,
        note: note.trim(),
        checklist,
        photos: Object.fromEntries(PHOTO_SLOTS.map((p) => [p.slot, photos[p.slot]!.file])) as Record<ReceivePhotoSlot, File>,
      })
      onChange(next)
      backToMyTasks(`Đã nhập kho ${order.order_id}.`)
    } catch (cause) {
      setError(getErrorMessage(cause))
    } finally {
      setBusy(false)
    }
  }

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-6">
      {back}
      <header className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center gap-2 text-sm">
          {detail.sender_tier && (
            <span className="inline-flex items-center gap-1.5 rounded-md border border-luna-danger/30 bg-luna-danger-fill/60 px-2.5 py-1 font-semibold text-luna-danger">
              <span aria-hidden className="size-1.5 rounded-full bg-luna-danger" /> Ký gửi đấu giá VIP
            </span>
          )}
          <span className="text-luna-muted">
            Tạo đơn lúc <b className="tabular-nums text-luna-text">{dateTime.format(new Date(order.created_at))}</b>
          </span>
        </div>
        <div>
          <h1 className="bm-ui-title text-[2rem] text-luna-text sm:text-[2.5rem]">Tiếp nhận kiện hàng</h1>
          <p className="mt-1 text-base text-luna-body">{order.item_name}</p>
        </div>
      </header>

      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,1fr)_24rem]">
        <div className="flex min-w-0 flex-col gap-6">
          <section aria-labelledby="pkg-title" className={card}>
            <CardTitle id="pkg-title" icon="deployed_code">Thông tin kiện hàng nhập</CardTitle>
            <div className="mt-5 flex flex-col gap-5 sm:flex-row">
              <div className="relative h-44 w-full shrink-0 overflow-hidden rounded-xl border border-white/10 bg-luna-bg sm:w-48">
                {order.image_url ? (
                  <Photo url={order.image_url} alt={order.item_name} className="size-full object-cover" />
                ) : (
                  <span className="grid size-full place-items-center text-luna-line">
                    <Icon name="package_2" className="text-4xl!" />
                  </span>
                )}
                <span className="absolute bottom-2 left-2 rounded bg-black/60 px-2 py-0.5 text-xs font-semibold text-luna-text">Ảnh người gửi cung cấp</span>
              </div>
              <dl className="grid min-w-0 flex-1 grid-cols-1 gap-x-6 gap-y-4 sm:grid-cols-2">
                <Fact label="Người gửi">
                  <span className="flex items-center gap-1.5 text-lg font-bold text-luna-text">
                    <span className="truncate">{order.sender_name}</span>
                    {detail.sender_tier && <Icon name="verified" className="text-lg! text-luna-primary" />}
                  </span>
                  <span className={`text-sm ${detail.sender_tier ? 'font-semibold text-luna-danger' : 'text-luna-muted'}`}>{detail.sender_tier ?? order.sender_note}</span>
                </Fact>
                <Fact label={order.tracking_code ? 'Mã vận đơn GHN' : 'Phương thức giao'}>
                  <span className="text-lg font-bold tabular-nums text-luna-primary">{order.tracking_code ?? 'Tự mang đến kho'}</span>
                  <span className="text-sm text-luna-muted">{order.tracking_code ? order.handling_note : order.method_note}</span>
                </Fact>
                <Fact label="Khối lượng khai báo">
                  <span className="text-lg font-bold tabular-nums text-luna-text">{declared != null ? `${kg.format(declared)} kg` : 'Chưa khai báo'}</span>
                </Fact>
                <Fact label="Số seal trên tem">
                  <span className="font-mono text-lg font-bold tracking-wide text-luna-danger">{detail.seal_code}</span>
                </Fact>
                <Fact label="Giá trị ước tính" className="sm:col-span-2">
                  <span className="font-semibold tabular-nums text-luna-text">{formatDong(order.estimated_value)}</span>
                  <span className="text-sm text-luna-muted">{order.item_detail}</span>
                </Fact>
              </dl>
            </div>
          </section>

          <fieldset disabled={!editable || busy} className="contents">
            <section aria-labelledby="check-title" className={card}>
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <CardTitle id="check-title" icon="fact_check">Biên bản kiểm đếm ngoại quan</CardTitle>
                <span className="text-sm text-luna-muted">
                  Đạt <b className="tabular-nums text-luna-text">{[boxIntact, sealIntact, weightMatch].filter(Boolean).length}/3</b> tiêu chí
                </span>
              </div>
              <div className="mt-5 flex flex-col gap-3">
                <CheckRow
                  checked={boxIntact}
                  onChange={setBoxIntact}
                  title="Vỏ hộp kiên cố và nguyên vẹn"
                  text="Không móp, thủng đáy, rò rỉ dung môi hay ẩm mốc do vận chuyển."
                />
                <CheckRow
                  checked={sealIntact}
                  onChange={setSealIntact}
                  title={`Tem niêm phong ${detail.seal_code} không rách`}
                  text="Hologram phản quang còn nguyên, số seal khớp đơn, không có vết nạy mở."
                />
                <div className={`rounded-xl border p-4 ${weightValid ? (weightMatch ? 'border-luna-success/30 bg-luna-success/[0.05]' : 'border-luna-danger/40 bg-luna-danger-fill/30') : 'border-white/5 bg-luna-bg/60'}`}>
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <label htmlFor="measured-weight" className="min-w-0">
                      <span className="block font-semibold text-luna-text">Khối lượng cân thực tế</span>
                      <span className="block text-sm text-luna-muted">
                        {declared != null
                          ? `Khai báo ${kg.format(declared)} kg · sai số cho phép ±${kg.format(detail.weight_tolerance_kg)} kg`
                          : 'Đơn chưa có khối lượng khai báo: ghi theo số cân thực tế'}
                      </span>
                    </label>
                    <div className="relative w-full sm:w-40">
                      <input
                        id="measured-weight"
                        inputMode="decimal"
                        autoComplete="off"
                        value={weight}
                        onChange={(e) => setWeight(e.target.value.replace(/[^\d.,]/g, ''))}
                        placeholder="0,000"
                        aria-describedby="weight-status"
                        className="h-11 w-full rounded-lg border border-white/10 bg-luna-bg pl-3 pr-10 text-right text-lg font-bold tabular-nums text-luna-text placeholder:text-luna-line focus:border-luna-primary/60 focus:outline-none disabled:opacity-60"
                      />
                      <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-sm text-luna-muted">kg</span>
                    </div>
                  </div>
                  <p id="weight-status" aria-live="polite" className="mt-2 text-sm">
                    {!weightValid ? (
                      <span className="text-luna-muted">Đặt kiện lên bàn cân rồi nhập số hiển thị.</span>
                    ) : weightMatch ? (
                      <span className="flex items-center gap-1.5 font-semibold text-luna-success">
                        <Icon name="check_circle" className="text-base!" /> {declared != null ? 'Khớp khai báo' : `Ghi nhận ${kg.format(measured!)} kg theo số cân`}
                      </span>
                    ) : (
                      <span className="flex items-center gap-1.5 font-semibold text-luna-danger">
                        <Icon name="error" className="text-base!" /> Lệch {weightDiff! > 0 ? '+' : ''}
                        {kg.format(weightDiff!)} kg so với khai báo. Không nhập kho; hãy báo cáo sai lệch.
                      </span>
                    )}
                  </p>
                </div>
              </div>
            </section>

            <section aria-labelledby="photo-title" className={card}>
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <CardTitle id="photo-title" icon="add_a_photo">Ảnh minh chứng khi khui kiện</CardTitle>
                <span className="text-sm text-luna-muted">
                  Đã chụp <b className={`tabular-nums ${photoCount === 4 ? 'text-luna-success' : 'text-luna-text'}`}>{photoCount}/4</b> góc bắt buộc
                </span>
              </div>
              <div className="mt-5 grid grid-cols-2 gap-3 md:grid-cols-4">
                {PHOTO_SLOTS.map((p, i) => (
                  <PhotoSlot key={p.slot} index={i + 1} {...p} photo={photos[p.slot]} disabled={!editable || busy} onPick={(e) => pickPhoto(p.slot, e)} />
                ))}
              </div>
              {photoError && (
                <p role="alert" className="mt-3 flex items-center gap-1.5 text-sm text-luna-danger">
                  <Icon name="error" className="text-base!" /> {photoError}
                </p>
              )}
              <p className="mt-3 text-sm text-luna-muted">Ảnh được tải lên kho lưu trữ khi bạn xác nhận nhập kho. Trên điện thoại, chạm vào ô để mở camera.</p>
            </section>
          </fieldset>
        </div>

        <aside className={`${card} flex flex-col gap-5 lg:sticky lg:top-24`}>
          <CardTitle icon="shelves">Phân loại & Vị trí lưu kho</CardTitle>

          {order.status === 'RECEIVED' ? (
            <Outcome tone="ok" icon="inventory" title="Đã nhập kho">
              {detail.receipt ? (
                <>
                  Xếp vào <b className="text-luna-text">{detail.receipt.location_name}</b> lúc {hm.format(new Date(detail.receipt.received_at))} bởi {detail.receipt.received_by}.
                  {detail.receipt.note && <span className="mt-2 block text-luna-muted">Ghi chú: {detail.receipt.note}</span>}
                </>
              ) : (
                order.status_note
              )}
            </Outcome>
          ) : order.status === 'ISSUE' ? (
            <Outcome tone="issue" icon="report" title="Đã báo cáo sai lệch">
              {detail.issue ? (
                <>
                  {ISSUE_TYPES.find((t) => t.value === detail.issue!.type)?.label} · {hm.format(new Date(detail.issue.reported_at))} bởi {detail.issue.reported_by}
                  <span className="mt-2 block text-luna-body">{detail.issue.reason}</span>
                </>
              ) : (
                order.status_note
              )}
            </Outcome>
          ) : order.status === 'IN_TRANSIT' ? (
            <Outcome tone="wait" icon="local_shipping" title="Kiện chưa tới kho">
              Chỉ tiếp nhận được khi kiện đã tới cửa nhập. {order.status_note}.
              <button
                type="button"
                disabled={busy}
                onClick={() => void demoArrive()}
                className="mt-3 flex min-h-10 items-center gap-1.5 rounded-lg border border-luna-primary/40 px-3 text-sm font-semibold text-luna-primary transition hover:bg-luna-primary/10 disabled:opacity-50"
              >
                <Icon name="local_shipping" className="text-base!" /> {busy ? 'Đang ghi nhận…' : 'GHN giao tới kho (demo, chưa có token GHN)'}
              </button>
              {error && <span role="alert" className="mt-2 block text-xs text-luna-danger">{error}</span>}
            </Outcome>
          ) : null}
          {(order.status === 'RECEIVED' || order.status === 'ISSUE') && (
            <Link
              to={STAFF_WAREHOUSE_PATHS.inbound}
              className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border border-luna-primary/30 text-sm font-semibold text-luna-primary transition hover:bg-luna-primary/10"
            >
              Tiếp nhận kiện tiếp theo <Icon name="arrow_forward" className="text-lg!" />
            </Link>
          )}

          <fieldset disabled={!editable || busy} className="flex flex-col gap-5">
            <fieldset className="flex flex-col gap-2 rounded-xl border border-white/10 p-4">
              <legend className="px-1 text-sm font-semibold text-luna-body">Checklist khi khui kiện</legend>
              <p className="text-xs text-luna-muted">Chỉ tick khi thấy vấn đề; bạn không kết luận. Có mục được tick thì hồ sơ chuyển sai khác để bộ phận đấu giá kiểm tra.</p>
              {CHECKLIST.map(([k, label]) => (
                <label key={k} className="flex items-center gap-2 text-sm text-luna-text">
                  <input type="checkbox" checked={!!checklist[k]} onChange={(e) => setChecklist((c) => ({ ...c, [k]: e.target.checked }))} className="accent-luna-primary" />{label}
                </label>
              ))}
            </fieldset>
            <div role="radiogroup" aria-label="Vị trí lưu kho tạm thời" className="flex flex-col gap-2.5">
              <p className="text-sm font-semibold text-luna-body">Vị trí lưu kho tạm thời <span className="font-normal text-luna-muted">(không bắt buộc)</span></p>
              {detail.locations.map((l) => {
                const full = l.free_slots <= 0
                const active = l.location_id === locationId
                return (
                  <label
                    key={l.location_id}
                    className={`flex cursor-pointer items-start gap-3 rounded-xl border p-3.5 transition has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-luna-primary/60 ${
                      full ? 'cursor-not-allowed border-white/5 opacity-50' : active ? 'border-luna-primary/60 bg-luna-primary/[0.07]' : 'border-white/5 bg-luna-bg/60 hover:border-white/15'
                    }`}
                  >
                    <input
                      type="radio"
                      name="location"
                      value={l.location_id}
                      checked={active}
                      disabled={full}
                      onChange={() => setLocationId(l.location_id)}
                      className="mt-1 size-4 shrink-0 accent-luna-primary"
                    />
                    <span className="min-w-0 flex-1">
                      <span className="flex flex-wrap items-center gap-2 font-semibold text-luna-text">
                        {l.name}
                        {l.vip_priority && <span className="rounded bg-luna-primary/15 px-1.5 py-0.5 text-[0.6875rem] font-bold text-luna-primary">Ưu tiên VIP</span>}
                      </span>
                      <span className="block text-sm text-luna-muted">{l.description}</span>
                    </span>
                    <span className={`shrink-0 text-right text-xs tabular-nums ${full ? 'text-luna-danger' : 'text-luna-muted'}`}>
                      {full ? 'Hết chỗ' : (
                        <>
                          Trống
                          <b className="block text-sm text-luna-text">
                            {l.free_slots}/{l.total_slots}
                          </b>
                        </>
                      )}
                    </span>
                  </label>
                )
              })}
            </div>

            <div>
              <div className="flex items-baseline justify-between">
                <label htmlFor="receive-note" className="text-sm font-semibold text-luna-body">
                  Ghi chú{Object.values(checklist).some(Boolean) && <span className="text-luna-danger"> *</span>}
                </label>
                <span className="text-xs tabular-nums text-luna-muted">
                  {note.length}/{MAX_NOTE}
                </span>
              </div>
              <textarea
                id="receive-note"
                rows={4}
                maxLength={MAX_NOTE}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Ví dụ: Hộp gỗ bên trong không tì vết, đủ sổ bảo hành và thẻ từ…"
                className="mt-2 w-full resize-y rounded-lg border border-white/10 bg-luna-bg px-3.5 py-3 text-sm leading-6 text-luna-text placeholder:text-luna-muted focus:border-luna-primary/60 focus:outline-none disabled:opacity-60"
              />
            </div>
          </fieldset>

          <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-2 rounded-xl bg-luna-bg/60 p-4 text-sm">
            <dt className="text-luna-muted">Nhân viên tiếp nhận</dt>
            <dd className="text-right font-semibold text-luna-text">{staffName}</dd>
            <dt className="text-luna-muted">Bàn kiểm đếm</dt>
            <dd className="text-right text-luna-text">{detail.station_name}</dd>
          </dl>

          {editable && (
            <div className="flex flex-col gap-3">
              {error && (
                <p role="alert" className="flex items-start gap-1.5 text-sm text-luna-danger">
                  <Icon name="error" className="mt-px text-base!" /> {error}
                </p>
              )}
              {missing.length > 0 && (
                <ul aria-label="Còn thiếu" className="flex flex-col gap-1 text-sm text-luna-muted">
                  {missing.map((m) => (
                    <li key={m} className="flex items-start gap-2">
                      <Icon name="radio_button_unchecked" className="mt-0.5 text-sm! text-luna-line" /> {m}
                    </li>
                  ))}
                </ul>
              )}
              <button type="submit" disabled={missing.length > 0 || busy} className="nx-gold inline-flex min-h-12 items-center justify-center gap-2 px-5 text-base! disabled:cursor-not-allowed disabled:opacity-50">
                <Icon name="inventory" className="text-xl!" /> {busy ? 'Đang nhập kho…' : 'Xác nhận nhập kho'}
              </button>
              <button
                type="button"
                onClick={() => setReporting(true)}
                disabled={busy}
                className="inline-flex min-h-12 items-center justify-center gap-2 rounded-lg border border-luna-danger/40 bg-luna-danger-fill/60 px-5 font-semibold text-luna-danger transition hover:bg-luna-danger-fill disabled:opacity-50"
              >
                <Icon name="report" className="text-xl!" /> Báo cáo sai lệch / vỡ hỏng
              </button>
              <p className="text-center text-xs leading-5 text-luna-muted">Kết quả được ghi vào lịch sử kiện và gửi thông báo tới người gửi.</p>
            </div>
          )}
        </aside>
      </div>

      {reporting && (
        <IssueDialog
          orderId={order.order_id}
          measured={weightValid ? measured : null}
          defaultType={weightValid && !weightMatch ? 'WEIGHT_MISMATCH' : !sealIntact && boxIntact ? 'SEAL_BROKEN' : 'DAMAGED'}
          onCancel={() => setReporting(false)}
          onDone={(next) => {
            setReporting(false)
            onChange(next)
            backToMyTasks(`Đã báo cáo sai lệch cho ${order.order_id}.`)
          }}
        />
      )}
    </form>
  )
}

function CardTitle({ id, icon, children }: { id?: string; icon: string; children: ReactNode }) {
  return (
    <h2 id={id} className="flex items-center gap-2.5 text-lg font-bold text-luna-text">
      <Icon name={icon} className="text-2xl! text-luna-primary" />
      {children}
    </h2>
  )
}

function Fact({ label, children, className = '' }: { label: string; children: ReactNode; className?: string }) {
  return (
    <div className={`flex min-w-0 flex-col gap-0.5 ${className}`}>
      <dt className="text-xs font-semibold text-luna-muted">{label}</dt>
      <dd className="flex min-w-0 flex-col">{children}</dd>
    </div>
  )
}

function CheckRow({ checked, onChange, title, text }: { checked: boolean; onChange: (v: boolean) => void; title: string; text: string }) {
  return (
    <label
      className={`flex cursor-pointer items-start gap-4 rounded-xl border p-4 transition has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-luna-primary/60 has-[:disabled]:cursor-default ${
        checked ? 'border-luna-success/30 bg-luna-success/[0.05]' : 'border-white/5 bg-luna-bg/60 hover:border-white/15'
      }`}
    >
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="mt-1 size-5 shrink-0 accent-luna-primary" />
      <span className="min-w-0 flex-1">
        <span className="flex flex-wrap items-center justify-between gap-2">
          <span className="font-semibold text-luna-text">{title}</span>
          <span className={`text-xs font-bold ${checked ? 'text-luna-success' : 'text-luna-muted'}`}>{checked ? 'Đạt' : 'Chưa kiểm'}</span>
        </span>
        <span className="mt-0.5 block text-sm leading-6 text-luna-muted">{text}</span>
      </span>
    </label>
  )
}

function PhotoSlot({
  index,
  slot,
  label,
  hint,
  icon,
  photo,
  disabled,
  onPick,
}: {
  index: number
  slot: ReceivePhotoSlot
  label: string
  hint: string
  icon: string
  photo: { file: File; url: string } | undefined
  disabled: boolean
  onPick: (e: ChangeEvent<HTMLInputElement>) => void
}) {
  const id = `photo-${slot}`
  return (
    <div className="flex flex-col overflow-hidden rounded-xl border border-white/5 bg-luna-bg/60">
      <label
        htmlFor={id}
        className={`relative grid aspect-[4/3] place-items-center overflow-hidden has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-luna-primary/60 ${
          disabled ? 'cursor-default' : 'cursor-pointer'
        } ${photo ? '' : 'border-b border-dashed border-white/10 hover:bg-white/[0.03]'}`}
      >
        <input id={id} type="file" accept="image/*" capture="environment" disabled={disabled} onChange={onPick} className="sr-only" />
        {photo ? (
          <>
            <img src={photo.url} alt={`Ảnh ${label}`} className="absolute inset-0 size-full object-cover" />
            <span className="absolute right-2 top-2 grid size-7 place-items-center rounded-md bg-black/60 text-luna-success">
              <Icon name="check_circle" className="text-lg!" />
            </span>
          </>
        ) : (
          <span className="flex flex-col items-center gap-1 text-luna-muted">
            <Icon name={icon} className="text-3xl!" />
            <span className="text-xs font-semibold text-luna-body">{disabled ? 'Chưa có ảnh' : 'Chụp ảnh'}</span>
          </span>
        )}
      </label>
      <div className="min-w-0 p-3">
        <p className="text-sm font-semibold text-luna-text">
          {index}. {label}
        </p>
        <p className="truncate text-xs text-luna-muted">{photo ? photo.file.name : hint}</p>
        {photo && !disabled && (
          <label htmlFor={id} className="mt-1.5 inline-flex cursor-pointer items-center gap-1 text-xs font-semibold text-luna-primary hover:text-luna-primary-soft">
            <Icon name="photo_camera" className="text-sm!" /> Chụp lại
          </label>
        )}
      </div>
    </div>
  )
}

function Outcome({ tone, icon, title, children }: { tone: 'ok' | 'issue' | 'wait'; icon: string; title: string; children: ReactNode }) {
  const style = {
    ok: 'border-luna-success/30 bg-luna-success/[0.07] text-luna-success',
    issue: 'border-luna-danger/40 bg-luna-danger-fill/50 text-luna-danger',
    wait: 'border-[#f5b94a]/30 bg-[#f5b94a]/[0.07] text-[#f5b94a]',
  }[tone]
  return (
    <div role="status" className={`rounded-xl border p-4 ${style}`}>
      <p className="flex items-center gap-2 font-bold">
        <Icon name={icon} className="text-xl!" /> {title}
      </p>
      <p className="mt-1.5 text-sm leading-6 text-luna-text">{children}</p>
    </div>
  )
}

function IssueDialog({
  orderId,
  measured,
  defaultType,
  onCancel,
  onDone,
}: {
  orderId: string
  measured: number | null
  defaultType: InboundIssueType
  onCancel: () => void
  onDone: (next: InboundReceiveDetail) => void
}) {
  const [type, setType] = useState<InboundIssueType>(defaultType)
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !busy) onCancel()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [busy, onCancel])

  async function submit() {
    if (!reason.trim()) return setError('Mô tả sai lệch để bộ phận xử lý và người gửi biết chuyện gì đã xảy ra.')
    setBusy(true)
    setError(null)
    try {
      onDone(await warehouseService.reportInboundIssue(orderId, { type, reason: reason.trim(), measured_weight_kg: measured }))
    } catch (cause) {
      setError(getErrorMessage(cause))
      setBusy(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#010a11]/80 px-4 backdrop-blur-sm" onClick={busy ? undefined : onCancel}>
      {/* div thay vì form: dialog nằm trong form tiếp nhận */}
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="issue-title"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg rounded-xl border border-luna-danger/20 bg-luna-surface p-6 shadow-[0_24px_60px_rgb(1_10_17/0.7)]"
      >
        <h2 id="issue-title" className="text-xl font-bold text-luna-text">Báo cáo sai lệch / vỡ hỏng</h2>
        <p className="mt-1.5 text-sm text-luna-muted">Kiện sẽ không được nhập kho và chuyển sang trạng thái "Có sai lệch" để xử lý tiếp.</p>

        <fieldset className="mt-5 flex flex-col gap-2">
          <legend className="mb-2 text-sm font-semibold text-luna-text">Loại sai lệch</legend>
          {ISSUE_TYPES.map((t) => (
            <label key={t.value} className="flex cursor-pointer items-center gap-3 text-sm text-luna-text">
              <input type="radio" name="issue-type" checked={type === t.value} onChange={() => setType(t.value)} className="size-4 accent-luna-danger" />
              {t.label}
            </label>
          ))}
        </fieldset>

        <label htmlFor="issue-reason" className="mt-5 block text-sm font-semibold text-luna-text">
          Mô tả <span className="text-luna-danger">*</span>
        </label>
        <textarea
          id="issue-reason"
          autoFocus
          rows={4}
          maxLength={MAX_NOTE}
          value={reason}
          onChange={(e) => {
            setReason(e.target.value)
            if (error && e.target.value.trim()) setError(null)
          }}
          placeholder="Ví dụ: Góc dưới bên trái hộp bị móp, tem niêm phong rách 2 cm…"
          className="mt-2 w-full resize-y rounded-lg border border-luna-line bg-luna-bg px-4 py-3 text-sm leading-6 text-luna-text placeholder:text-luna-muted focus:border-luna-danger focus:outline-none"
        />
        {measured != null && <p className="mt-1 text-xs text-luna-muted">Khối lượng cân thực tế {kg.format(measured)} kg sẽ được ghi kèm báo cáo.</p>}
        {error && (
          <p role="alert" className="mt-2 flex items-start gap-1.5 text-sm text-luna-danger">
            <Icon name="error" className="mt-px text-base!" /> {error}
          </p>
        )}

        <div className="mt-5 flex justify-end gap-3 border-t border-white/5 pt-5">
          <button
            type="button"
            onClick={onCancel}
            disabled={busy}
            className="min-h-11 rounded-lg border border-luna-line bg-luna-card px-5 text-sm font-semibold text-luna-text transition hover:border-luna-primary/50 disabled:opacity-50"
          >
            Huỷ
          </button>
          <button
            type="button"
            onClick={() => void submit()}
            disabled={busy}
            className="min-h-11 rounded-lg bg-luna-danger px-5 text-sm font-bold text-luna-on-primary transition hover:bg-luna-danger/90 disabled:opacity-60"
          >
            {busy ? 'Đang gửi…' : 'Gửi báo cáo'}
          </button>
        </div>
      </div>
    </div>
  )
}
