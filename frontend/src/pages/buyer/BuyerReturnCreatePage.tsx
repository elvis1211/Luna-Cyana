import { useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { Link, useParams } from 'react-router-dom'
import { BuyerLayout } from '../../components/buyer/BuyerLayout'
import { Banner, Pill } from '../../components/buyer/BuyerUi'
import { btnGhost, btnPrimary, inputCls } from '../../components/buyer/buyerStyles'
import { loadOrder, orderHref } from '../../components/buyer/orders/orderData'
import { FallbackImg } from '../../components/guest/LunaCards'
import { EmptyBlock } from '../../components/guest/LunaUi'
import { money } from '../../components/guest/lunaFormat'
import { useAsync } from '../../components/guest/useAsync'
import { Icon } from '../../components/common/Icon'
import { getErrorMessage } from '../../services/apiError'
import { buyerComplaintService } from '../../services/buyerComplaintService'
import type { ComplaintReason } from '../../types/support'

const REASONS = [
  { value: 'WRONG_ITEM', label: 'Giao sai hàng', text: 'Nhận sai sản phẩm, sai model hoặc giao nhầm món của phiên khác.' },
  { value: 'NOT_AS_DESCRIBED', label: 'Sai mô tả đáng kể', text: 'Sai lệch nghiêm trọng so với mô tả / báo cáo thẩm định (trầy xước, sai chi tiết, thay linh kiện không báo trước).' },
  { value: 'DAMAGED', label: 'Hư hỏng khi vận chuyển', text: 'Hộp bưu kiện rách móp, nứt vỡ hoặc hư hại vật lý trong quá trình giao.' },
  { value: 'MISSING_PARTS', label: 'Thiếu sản phẩm hoặc phụ kiện', text: 'Thiếu thẻ bảo hành, hộp, sổ, phụ kiện đã cam kết trong mô tả.' },
]
const MAX_CHARS = 1000
const MAX_FILES = 6
const MAX_MB = 50

type Picked = { file: File; url: string }

/**
 * Tạo yêu cầu trả hàng (Tạo_đơn_trả_hàng_buyer.html).
 * Gửi tới POST /buyer/complaints (multipart, kèm bằng chứng); backend kiểm tra đơn đã giao và hạn 7 ngày.
 */
export function BuyerReturnCreatePage() {
  const { auctionId = '' } = useParams()
  return (
    <BuyerLayout title="Yêu cầu trả hàng">
      <ReturnForm key={auctionId} auctionId={auctionId} />
    </BuyerLayout>
  )
}

function ReturnForm({ auctionId }: { auctionId: string }) {
  const order = useAsync(() => loadOrder(auctionId), auctionId)
  const [reason, setReason] = useState('')
  const [text, setText] = useState('')
  const [files, setFiles] = useState<Picked[]>([])
  const [fileError, setFileError] = useState('')
  const [commit, setCommit] = useState(false)
  const [busy, setBusy] = useState(false)
  const [sent, setSent] = useState<string | null>(null)
  const [submitError, setSubmitError] = useState('')
  const inputRef = useRef<HTMLInputElement>(null)

  /** POST /buyer/complaints. "Giao sai hàng" chưa có mã lý do riêng ở backend nên gửi là NOT_AS_DESCRIBED kèm ghi chú */
  async function submit() {
    setBusy(true)
    setSubmitError('')
    try {
      const wrongItem = reason === 'WRONG_ITEM'
      const res = await buyerComplaintService.createComplaint({
        auction_id: auctionId,
        reason: (wrongItem ? 'NOT_AS_DESCRIBED' : reason) as ComplaintReason,
        statement: (wrongItem ? '[Giao sai hàng] ' : '') + text.trim(),
        seal_intact: true,
        evidence: files.map((f) => f.file),
      })
      setSent(res.complaint_id)
    } catch (e) {
      setSubmitError(getErrorMessage(e))
    } finally {
      setBusy(false)
    }
  }

  // Giải phóng URL xem trước khi rời trang
  const filesRef = useRef(files)
  useEffect(() => { filesRef.current = files }, [files])
  useEffect(() => () => filesRef.current.forEach((f) => URL.revokeObjectURL(f.url)), [])

  const addFiles = (list: FileList | null) => {
    if (!list) return
    setFileError('')
    const next = [...files]
    for (const file of Array.from(list)) {
      if (!/^(image|video)\//.test(file.type)) { setFileError('Chỉ nhận ảnh (JPG, PNG) hoặc video (MP4, MOV).'); continue }
      if (file.size > MAX_MB * 1024 * 1024) { setFileError(`Mỗi tệp tối đa ${MAX_MB}MB.`); continue }
      if (next.length >= MAX_FILES) { setFileError(`Tối đa ${MAX_FILES} tệp.`); break }
      next.push({ file, url: URL.createObjectURL(file) })
    }
    setFiles(next)
  }
  const removeFile = (i: number) => setFiles((fs) => { URL.revokeObjectURL(fs[i].url); return fs.filter((_, j) => j !== i) })

  if (order.loading) return <div className="h-96 rounded-luna bg-luna-elevated/50 motion-safe:animate-pulse" aria-busy="true" />
  const o = order.data
  if (!o) {
    return (
      <EmptyBlock icon="search_off" title="Không tìm thấy đơn hàng" text="Chỉ tạo yêu cầu trả hàng cho đơn của bạn.">
        <Link to="/buyer/orders" className={btnPrimary}>Về Đơn đấu giá</Link>
      </EmptyBlock>
    )
  }

  const eligible = o.state === 'PAID'
  const ready = eligible && !!reason && text.trim().length >= 20 && files.length > 0 && commit

  return (
    <div className="flex flex-col gap-6">
      <nav aria-label="Vị trí" className="flex flex-wrap items-center gap-1.5 text-xs text-luna-body">
        <Link to="/buyer/orders" className="hover:text-luna-primary">Đơn đấu giá</Link><span>/</span>
        <Link to={orderHref(auctionId)} className="hover:text-luna-primary">Đơn #{auctionId}</Link><span>/</span>
        <span className="text-luna-text">Yêu cầu trả hàng</span>
      </nav>
      <header>
        <Link to={orderHref(auctionId)} className="mb-3 inline-flex items-center gap-1 text-sm text-luna-body hover:text-luna-primary"><Icon name="arrow_back" className="text-base" />Quay lại chi tiết đơn hàng</Link>
        <h1 className="text-3xl font-semibold text-luna-text">Tạo yêu cầu trả hàng & hoàn tiền</h1>
        <p className="mt-2 max-w-2xl text-sm text-luna-body">Áp dụng khi sản phẩm nhận được không đúng mô tả, hư hỏng hoặc thiếu phụ kiện, trong thời hạn 7 ngày sau khi nhận hàng.</p>
      </header>

      {sent && (
        <Banner tone="ok" icon="check_circle" title={`Đã gửi yêu cầu ${sent}`}>
          Bộ phận chăm sóc khách hàng sẽ xem xét và phản hồi sớm. Theo dõi tiến trình ở mục Yêu cầu trả hàng.
        </Banner>
      )}
      {submitError && <Banner tone="alert" icon="error" title="Chưa gửi được yêu cầu">{submitError}</Banner>}

      {/* Tóm tắt đơn */}
      <section className="flex flex-col gap-4 rounded-luna border border-luna-line bg-luna-elevated/50 p-5 sm:flex-row sm:items-center">
        <div className="size-24 shrink-0 overflow-hidden rounded-luna-sm bg-luna-card"><FallbackImg src={o.bid.image_url} categoryName="" alt="" /></div>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap gap-2"><Pill tone="cyan" icon="gavel">Đấu giá #{o.bid.auction_id}</Pill></div>
          <h2 className="mt-2 line-clamp-2 text-lg font-semibold text-luna-text">{o.bid.product_name}</h2>
          <p className="mt-1 text-sm text-luna-body">Số lượng: <strong className="text-luna-text">1</strong> · Giá trị: <span className="luna-num font-semibold text-luna-primary">{money(o.price)}</span></p>
        </div>
      </section>

      {!eligible ? (
        <EmptyBlock icon="history_toggle_off" title="Đơn này chưa thể yêu cầu trả hàng" text="Chỉ đơn đã thanh toán và đã nhận hàng mới được yêu cầu trả hàng.">
          <Link to={orderHref(auctionId)} className={btnGhost}>Xem chi tiết đơn</Link>
        </EmptyBlock>
      ) : (
        <div className="grid items-start gap-6 lg:grid-cols-12">
          <form className="flex min-w-0 flex-col gap-6 lg:col-span-8" onSubmit={(e) => { e.preventDefault(); void submit() }}>
            {/* 1. Lý do */}
            <fieldset className="rounded-luna border border-luna-line bg-luna-elevated/50 p-5 sm:p-6">
              <legend className="sr-only">Lý do trả hàng</legend>
              <StepTitle n={1} title="Chọn lý do trả hàng" sub="Chọn lý do phản ánh đúng nhất tình trạng khi nhận hàng." />
              <div className="grid gap-3 sm:grid-cols-2">
                {REASONS.map((r) => (
                  <label key={r.value} className={`flex cursor-pointer gap-3 rounded-luna-sm border p-4 transition-colors ${reason === r.value ? 'border-luna-primary bg-luna-primary/5' : 'border-luna-line hover:border-luna-primary/40'}`}>
                    <input type="radio" name="reason" value={r.value} checked={reason === r.value} onChange={() => setReason(r.value)} className="mt-1 size-4 shrink-0 accent-luna-primary" />
                    <span><span className="block text-sm font-semibold text-luna-text">{r.label}</span><span className="mt-1 block text-xs leading-relaxed text-luna-body">{r.text}</span></span>
                  </label>
                ))}
              </div>
              <p className="mt-4 flex items-start gap-2 text-xs text-luna-body"><Icon name="info" className="shrink-0 text-base text-luna-primary" /><span><strong className="text-luna-text">Lưu ý:</strong> không áp dụng cho lý do đổi ý, sở thích cá nhân hoặc đặt nhầm.</span></p>
            </fieldset>

            {/* 2. Mô tả */}
            <section className="rounded-luna border border-luna-line bg-luna-elevated/50 p-5 sm:p-6">
              <StepTitle n={2} title="Mô tả chi tiết vấn đề" sub="Nêu rõ sai khác so với mô tả, thời điểm mở hộp kiểm tra." aside={<span className={`luna-num text-xs ${text.length > MAX_CHARS * 0.9 ? 'text-luna-primary-soft' : 'text-luna-body'}`}>{text.length} / {MAX_CHARS} ký tự</span>} />
              <textarea rows={5} maxLength={MAX_CHARS} value={text} onChange={(e) => setText(e.target.value)} placeholder="Ví dụ: Khi mở niêm phong, mặt sau có vết xước dài 3mm không được ghi trong mô tả…" className={`${inputCls} resize-y leading-relaxed`} />
              {text.length > 0 && text.trim().length < 20 && <p className="mt-2 text-xs text-luna-danger">Mô tả tối thiểu 20 ký tự.</p>}
            </section>

            {/* 3. Bằng chứng */}
            <section className="rounded-luna border border-luna-line bg-luna-elevated/50 p-5 sm:p-6">
              <StepTitle n={3} title="Hình ảnh & video bằng chứng" sub="Ảnh sắc nét hoặc video mở hộp còn nguyên niêm phong." />
              <button
                type="button"
                onClick={() => inputRef.current?.click()}
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => { e.preventDefault(); addFiles(e.dataTransfer.files) }}
                className="flex w-full flex-col items-center gap-2 rounded-luna-sm border-2 border-dashed border-luna-line bg-luna-surface/40 px-4 py-8 text-center transition-colors hover:border-luna-primary/50"
              >
                <Icon name="cloud_upload" className="text-4xl text-luna-primary" />
                <span className="text-sm font-semibold text-luna-text">Kéo thả ảnh / video vào đây hoặc bấm để chọn tệp</span>
                <span className="text-xs text-luna-body">JPG, PNG, MP4, MOV · tối đa {MAX_MB}MB mỗi tệp · tối đa {MAX_FILES} tệp</span>
              </button>
              <input ref={inputRef} type="file" accept="image/*,video/*" multiple hidden onChange={(e) => { addFiles(e.target.files); e.target.value = '' }} />
              {fileError && <p role="alert" className="mt-2 text-xs text-luna-danger">{fileError}</p>}
              {files.length > 0 && (
                <ul className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
                  {files.map((f, i) => (
                    <li key={f.url} className="relative overflow-hidden rounded-luna-sm border border-luna-line bg-luna-surface/60">
                      {f.file.type.startsWith('video/') ? (
                        <div className="grid aspect-video place-items-center bg-luna-elevated"><Icon name="play_circle" className="text-4xl text-luna-primary" /></div>
                      ) : (
                        <img src={f.url} alt="" className="aspect-video w-full object-cover" />
                      )}
                      <button type="button" onClick={() => removeFile(i)} aria-label={`Bỏ ${f.file.name}`} className="absolute right-1.5 top-1.5 grid size-7 place-items-center rounded-full bg-luna-bg/80 text-luna-text hover:text-luna-danger"><Icon name="close" className="text-base" /></button>
                      <div className="px-2.5 py-2">
                        <p className="truncate text-xs text-luna-text">{f.file.name}</p>
                        <p className="luna-num text-[11px] text-luna-body">{(f.file.size / 1024 / 1024).toFixed(1)} MB</p>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <label className="flex cursor-pointer items-start gap-3 rounded-luna border border-luna-line bg-luna-card/70 p-4 text-sm text-luna-body">
              <input type="checkbox" checked={commit} onChange={(e) => setCommit(e.target.checked)} className="mt-0.5 size-4 shrink-0 accent-luna-primary" />
              Tôi cam kết thông tin trên là chính xác và sẵn sàng bàn giao sản phẩm nguyên trạng cùng phụ kiện kèm theo cho đơn vị vận chuyển theo lịch hẹn.
            </label>

            <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
              <Link to={orderHref(auctionId)} className={btnGhost}>Huỷ bỏ</Link>
              <button type="submit" disabled={!ready || busy || !!sent} className={`${btnPrimary} !px-8`}>
                <Icon name="assignment_return" className="text-base" />{busy ? 'Đang gửi…' : sent ? 'Đã gửi yêu cầu' : 'Gửi yêu cầu trả hàng'}
              </button>
            </div>
          </form>

          <aside className="flex flex-col gap-5 lg:sticky lg:top-24 lg:col-span-4">
            <section className="rounded-luna border border-luna-primary/30 bg-luna-elevated/60 p-5">
              <h3 className="flex items-center gap-2 text-sm font-semibold text-luna-text"><Icon name="verified_user" className="text-lg text-luna-primary" />Quy trình trả hàng & hoàn tiền</h3>
              <ol className="mt-4 flex flex-col gap-4">
                {[
                  ['Tiếp nhận & xem xét', 'Đối chiếu hình ảnh / video bạn gửi với mô tả sản phẩm.'],
                  ['Thu hồi hàng', 'GHN đến nhận lại sản phẩm tại địa chỉ của bạn.'],
                  ['Kiểm tra lại', 'Kiểm tra tình trạng sản phẩm sau khi nhận về.'],
                  ['Hoàn tiền', `Hoàn ${money(o.price)} theo phương thức đã thanh toán.`],
                ].map(([t, d], i) => (
                  <li key={t} className="flex gap-3">
                    <span className="luna-num grid size-6 shrink-0 place-items-center rounded-full bg-luna-primary/15 text-xs font-bold text-luna-primary">{i + 1}</span>
                    <div><p className="text-sm font-semibold text-luna-text">{t}</p><p className="mt-0.5 text-xs text-luna-body">{d}</p></div>
                  </li>
                ))}
              </ol>
            </section>
            <Link to="/huong-dan" className={`${btnGhost} w-full`}><Icon name="support_agent" className="text-base" />Liên hệ hỗ trợ</Link>
          </aside>
        </div>
      )}
    </div>
  )
}

function StepTitle({ n, title, sub, aside }: { n: number; title: string; sub: string; aside?: ReactNode }) {
  return (
    <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
      <div className="flex items-start gap-3">
        <span className="luna-num grid size-7 shrink-0 place-items-center rounded-full bg-luna-primary/15 text-sm font-bold text-luna-primary">{n}</span>
        <div><h2 className="text-base font-semibold text-luna-text">{title} <span className="text-luna-danger">*</span></h2><p className="mt-0.5 text-xs text-luna-body">{sub}</p></div>
      </div>
      {aside}
    </div>
  )
}
