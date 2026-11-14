import { useEffect, useState } from 'react'
import type { ReactNode } from 'react'
import { Link, useParams } from 'react-router-dom'
import { Icon } from '../components/common/Icon'
import { Footer } from '../components/layout/Footer'
import { Navbar } from '../components/layout/Navbar'
import { RejectReviewDialog } from '../components/staff/RejectReviewDialog'
import { getErrorMessage } from '../services/apiError'
import { consignmentService } from '../services/consignmentService'
import type { ConsignmentDetail, InboundOrder } from '../types/consignment'
import { formatDong, formatViDateTime } from '../utils/format'

const panel = 'rounded-2xl border border-white/5 bg-[#061b2a]'
const POLL_MS = 15_000

const STAGES = [
  { title: 'Đơn gửi kho đã tạo', desc: 'Tự động tạo sau khi bạn thanh toán phí dịch vụ ký gửi.' },
  { title: 'Đang vận chuyển', desc: 'Đơn vị vận chuyển lấy hàng và đưa kiện về kho.' },
  { title: 'Đã đến kho', desc: 'Kiện được bàn giao tại cửa nhập kho BLUEMOON.' },
  { title: 'Đã xác nhận nhận thực tế', desc: 'Kho mở niêm phong dưới camera, đối chiếu hiện trạng với hồ sơ.' },
]

/** Bước hiện tại 0–3; bước 3 có thể bị dừng khi có sai lệch */
function stageOf(inb: InboundOrder): number {
  if (inb.status === 'RECEIVED' || inb.status === 'DISCREPANCY') return 3
  const arrived = inb.events?.some((e) => e.title.startsWith('Kiện đến kho'))
  if (arrived) return 2
  return inb.status === 'IN_TRANSIT' ? 1 : 0
}

function Shell({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-screen">
      <Navbar />
      <main className="mx-auto flex w-full max-w-[1280px] flex-col gap-6 px-4 py-10 sm:px-8 lg:px-16">{children}</main>
      <Footer />
    </div>
  )
}

/** Theo dõi đơn gửi hàng về kho của dịch vụ ký gửi Premium; phản hồi khi kho báo sai lệch. */
export function SellerInboundTrackingPage() {
  const { consignmentId = '' } = useParams()
  const [data, setData] = useState<ConsignmentDetail | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [tick, setTick] = useState(0)
  const [busy, setBusy] = useState(false)
  const [dialog, setDialog] = useState<'ACCEPT' | 'DISPUTE' | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [preview, setPreview] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    let active = true
    consignmentService
      .getConsignment(consignmentId)
      .then((d) => active && setData(d))
      .catch((c) => active && setLoadError(getErrorMessage(c)))
    return () => {
      active = false
    }
  }, [consignmentId, tick])

  useEffect(() => {
    const id = window.setInterval(() => setTick((t) => t + 1), POLL_MS)
    return () => window.clearInterval(id)
  }, [])

  async function respond(decision: 'ACCEPT' | 'DISPUTE', note: string) {
    setBusy(true)
    setActionError(null)
    try {
      setData(await consignmentService.respondDiscrepancy(consignmentId, decision, note))
      setDialog(null)
      setNotice(decision === 'ACCEPT' ? 'Đã chấp nhận hiện trạng. Bộ phận đấu giá sẽ cập nhật hồ sơ và xếp lịch lại.' : 'Đã gửi khiếu nại. CSKH sẽ đối soát video đóng kiện và liên hệ bạn.')
    } catch (c) {
      setActionError(getErrorMessage(c))
    } finally {
      setBusy(false)
    }
  }

  async function copy(code: string) {
    try {
      await navigator.clipboard.writeText(code)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 2000)
    } catch {
      setCopied(false)
    }
  }

  if (loadError && !data) {
    return (
      <Shell>
        <p role="alert" className={`${panel} p-6 text-sm text-red-300`}>
          {loadError}
        </p>
      </Shell>
    )
  }
  if (!data) {
    return (
      <Shell>
        <div className={`${panel} h-96 animate-pulse`} />
      </Shell>
    )
  }

  const inb = data.inbound
  const back = `/seller/consignments/${encodeURIComponent(consignmentId)}`
  if (!inb) {
    return (
      <Shell>
        <section className={`${panel} flex flex-col items-start gap-3 p-6`}>
          <h1 className="text-xl font-bold text-stone-50">Chưa có đơn gửi kho</h1>
          <p className="text-sm text-stone-400">Đơn gửi kho chỉ được tạo cho dịch vụ ký gửi Premium sau khi bạn thanh toán phí dịch vụ.</p>
          <Link to={back} className="text-sm font-semibold text-amber-300 hover:text-amber-200">
            Về hồ sơ ký gửi
          </Link>
        </section>
      </Shell>
    )
  }

  const stage = stageOf(inb)
  const flagged = inb.status === 'DISCREPANCY'
  const disc = inb.discrepancy ?? null
  const proposal = data.proposals.find((p) => p.status === 'ACCEPTED') ?? data.proposals[data.proposals.length - 1]

  return (
    <Shell>
      <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-1.5 text-xs text-stone-400">
        <Link to="/seller/consignments" className="hover:text-amber-300">
          Ký gửi của tôi
        </Link>
        <Icon name="chevron_right" className="text-sm!" />
        <Link to={back} className="hover:text-amber-300">
          Hồ sơ ký gửi
        </Link>
        <Icon name="chevron_right" className="text-sm!" />
        <span className="text-amber-300">Đơn gửi kho Premium</span>
      </nav>

      <header className={`${panel} flex flex-col gap-4 p-6 lg:flex-row lg:items-end lg:justify-between`}>
        <div className="min-w-0">
          <p className="flex flex-wrap gap-2 text-xs">
            <span className="rounded-md border border-white/10 bg-[#0a2537] px-2 py-0.5 font-semibold text-stone-200">{inb.warehouse?.name ?? 'Kho BLUEMOON'}</span>
            {inb.insured_value != null && (
              <span className="inline-flex items-center gap-1 rounded-md border border-amber-300/30 bg-amber-300/10 px-2 py-0.5 font-semibold text-amber-300">
                <Icon name="verified_user" className="text-sm!" /> Bảo hiểm vận chuyển {formatDong(inb.insured_value)}
              </span>
            )}
          </p>
          <h1 className="bm-ui-title mt-3 text-[1.75rem] text-stone-50 sm:text-[2.25rem]">Đơn gửi kho ký gửi Premium</h1>
          <p className="mt-2 flex flex-wrap items-center gap-2 text-sm text-stone-400">
            Mã vận đơn:
            <b className="font-mono text-stone-100">{inb.tracking_code}</b>
            <button type="button" onClick={() => void copy(inb.tracking_code)} className="inline-flex items-center gap-1 rounded-md bg-white/5 px-2 py-1 text-xs font-semibold text-stone-200 hover:text-amber-300">
              <Icon name={copied ? 'check' : 'content_copy'} className="text-sm!" /> {copied ? 'Đã chép' : 'Sao chép'}
            </button>
          </p>
        </div>
        <span className="inline-flex items-center gap-2 self-start rounded-lg border border-white/10 bg-[#03111c] px-3 py-2 text-xs text-stone-300 lg:self-auto">
          <span aria-hidden className="size-1.5 rounded-full bg-amber-300" /> Tự cập nhật mỗi 15 giây
        </span>
      </header>

      {notice && (
        <div role="status" className="rounded-xl border border-amber-300/30 bg-amber-300/[0.07] px-4 py-3 text-sm text-amber-200">
          {notice}
        </div>
      )}

      <section className="flex gap-4 rounded-2xl border border-white/5 border-l-2 border-l-amber-300 bg-[#061b2a] p-5">
        <Icon name="gavel" className="text-2xl text-amber-300" />
        <div>
          <h2 className="text-base font-bold text-stone-50">Quy trình nhập kho 2 bước</h2>
          <p className="mt-1 text-sm leading-6 text-stone-300">
            <b className="text-stone-50">Kiện đến kho chưa phải là đã nhập kho.</b> Hiện vật chỉ được ghi nhận vào kho sau khi chuyên viên kho mở niêm phong dưới camera và đối chiếu hiện trạng với hồ
            sơ đã duyệt.
          </p>
        </div>
      </section>

      {flagged && disc && (
        <section aria-labelledby="disc-title" className="flex flex-col gap-4 rounded-2xl border border-red-400/40 bg-red-900/40 p-5 sm:p-6 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex gap-4">
            <Icon name="warning" className="text-2xl text-red-300" />
            <div>
              <h2 id="disc-title" className="flex flex-wrap items-center gap-2 text-lg font-bold text-red-200">
                Tạm dừng lên lịch – chờ xử lý sai lệch
                <span className="rounded bg-red-950 px-1.5 py-0.5 text-[11px] font-bold uppercase text-red-300">Có sai lệch</span>
              </h2>
              <p className="mt-1 text-sm leading-6 text-red-100/90">{inb.discrepancy_report}</p>
              <p className="mt-2 text-xs text-red-200/70">
                Người lập biên bản: {disc.inspector} · {formatViDateTime(disc.reported_at)}
              </p>
            </div>
          </div>
          <div className="flex shrink-0 flex-wrap gap-2">
            {disc.photos.length > 0 && (
              <button type="button" onClick={() => setPreview(disc.photos[0])} className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-[#03111c] px-3 text-sm font-semibold text-stone-100">
                <Icon name="visibility" className="text-lg" /> Xem ảnh sai lệch
              </button>
            )}
            {!disc.seller_response && (
              <>
                <button
                  type="button"
                  onClick={() => {
                    setActionError(null)
                    setDialog('DISPUTE')
                  }}
                  className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-red-300/50 px-3 text-sm font-semibold text-red-200 hover:bg-red-400/10"
                >
                  Khiếu nại biên bản
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setActionError(null)
                    setDialog('ACCEPT')
                  }}
                  className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-red-200 px-3 text-sm font-bold text-red-950 hover:bg-red-100"
                >
                  Chấp nhận hiện trạng
                </button>
              </>
            )}
          </div>
          {disc.seller_response && (
            <p className="text-sm text-red-100 lg:max-w-xs">
              Bạn đã {disc.seller_response === 'ACCEPT' ? 'chấp nhận hiện trạng' : 'khiếu nại biên bản'} lúc {disc.responded_at ? formatViDateTime(disc.responded_at) : ''}.
            </p>
          )}
        </section>
      )}

      <section aria-labelledby="stages-title" className={`${panel} p-5 sm:p-6`}>
        <h2 id="stages-title" className="text-sm font-bold uppercase tracking-[0.08em] text-stone-200">
          Hành trình gửi kho
        </h2>
        <ol className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {STAGES.map((s, i) => {
            const done = i < stage || (i === stage && inb.status === 'RECEIVED')
            const current = i === stage && inb.status !== 'RECEIVED'
            const stopped = current && flagged
            return (
              <li
                key={s.title}
                className={`flex flex-col gap-2 rounded-xl border p-4 ${
                  stopped ? 'border-red-400/40 bg-red-900/20' : current ? 'border-amber-300/50 bg-amber-300/[0.06]' : done ? 'border-white/10 bg-[#0a2537]' : 'border-white/5 opacity-60'
                }`}
              >
                <span className="flex items-center justify-between">
                  <span
                    aria-hidden
                    className={`grid size-7 place-items-center rounded-full text-xs font-bold ${
                      stopped ? 'bg-red-400 text-red-950' : done ? 'bg-amber-300 text-amber-950' : current ? 'ring-2 ring-amber-300 text-amber-300' : 'bg-white/10 text-stone-400'
                    }`}
                  >
                    {stopped ? <Icon name="priority_high" className="text-sm!" /> : done ? <Icon name="check" className="text-sm!" /> : i + 1}
                  </span>
                  <span className={`text-[11px] font-bold uppercase ${stopped ? 'text-red-300' : current ? 'text-amber-300' : 'text-stone-500'}`}>
                    {stopped ? 'Tạm dừng' : current ? 'Hiện tại' : done ? 'Xong' : `Giai đoạn ${i + 1}`}
                  </span>
                </span>
                <span className="text-base font-semibold text-stone-50">{s.title}</span>
                <span className="text-xs leading-5 text-stone-400">{s.desc}</span>
              </li>
            )
          })}
        </ol>
      </section>

      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <div className="flex min-w-0 flex-col gap-6">
          <section className={`${panel} flex flex-col gap-4 p-5 sm:flex-row`}>
            {data.cover_url && <img src={data.cover_url} alt="" className="aspect-square w-full shrink-0 rounded-xl object-cover sm:w-36" />}
            <div className="min-w-0">
              <p className="text-xs font-semibold uppercase tracking-[0.08em] text-stone-400">Hiện vật ký gửi</p>
              <h2 className="mt-1 text-lg font-bold text-stone-50">{data.product_name}</h2>
              {proposal && (
                <dl className="mt-3 grid grid-cols-2 gap-2 text-sm">
                  <div className="rounded-lg bg-[#03111c] px-3 py-2">
                    <dt className="text-xs text-stone-400">Định giá sơ bộ</dt>
                    <dd className="font-bold text-amber-300">{formatDong(proposal.assessed_market_value)}</dd>
                  </div>
                  <div className="rounded-lg bg-[#03111c] px-3 py-2">
                    <dt className="text-xs text-stone-400">Giá sàn (Reserve)</dt>
                    <dd className="font-bold text-stone-50">{formatDong(proposal.reserve_price)}</dd>
                  </div>
                </dl>
              )}
            </div>
          </section>

          {(inb.sender || inb.warehouse) && (
            <section className={`${panel} p-5`}>
              <h2 className="flex items-center gap-2 text-base font-bold text-stone-50">
                <Icon name="route" className="text-lg text-amber-300" /> Tuyến đường giao nhận
              </h2>
              <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
                {inb.sender && (
                  <div className="rounded-xl border border-white/5 bg-[#03111c] p-4">
                    <p className="text-xs font-semibold uppercase text-stone-400">Điểm gửi</p>
                    <p className="mt-1 text-sm leading-6 text-stone-200">{inb.sender.address}</p>
                    <p className="mt-1 font-mono text-xs text-stone-500">SĐT: {inb.sender.phone_masked}</p>
                  </div>
                )}
                {inb.warehouse && (
                  <div className="rounded-xl border border-amber-300/20 bg-[#03111c] p-4">
                    <p className="text-xs font-semibold uppercase text-amber-300">Điểm nhận</p>
                    <p className="mt-1 text-sm font-semibold text-stone-50">{inb.warehouse.name}</p>
                    <p className="mt-0.5 text-sm leading-6 text-stone-300">{inb.warehouse.address}</p>
                  </div>
                )}
              </div>
            </section>
          )}
        </div>

        <section className={`${panel} p-5`}>
          <h2 className="flex items-center gap-2 text-base font-bold text-stone-50">
            <Icon name="timeline" className="text-lg text-amber-300" /> Nhật ký vận hành
          </h2>
          {inb.events?.length ? (
            <ol className="mt-4 space-y-4 border-l border-white/10 pl-5">
              {inb.events.map((e) => (
                <li key={e.at + e.title} className="relative">
                  <span aria-hidden className={`absolute -left-[26px] top-1 size-2.5 rounded-full ${e.tone === 'bad' ? 'bg-red-400' : e.tone === 'ok' ? 'bg-amber-300' : 'bg-stone-400'}`} />
                  <p className="flex flex-wrap justify-between gap-2 text-sm font-semibold">
                    <span className={e.tone === 'bad' ? 'text-red-300' : 'text-stone-100'}>{e.title}</span>
                    <span className="font-mono text-xs font-normal text-stone-500">{formatViDateTime(e.at)}</span>
                  </p>
                  <p className="mt-0.5 text-xs leading-5 text-stone-400">{e.detail}</p>
                </li>
              ))}
            </ol>
          ) : (
            <dl className="mt-3 space-y-2 text-sm">
              <div className="flex justify-between gap-3">
                <dt className="text-stone-400">Trạng thái</dt>
                <dd className="text-stone-100">{inb.status === 'RECEIVED' ? 'Kho đã nhận' : inb.status === 'IN_TRANSIT' ? 'Đang vận chuyển' : 'Chờ bạn gửi hàng'}</dd>
              </div>
              {inb.received_at && (
                <div className="flex justify-between gap-3">
                  <dt className="text-stone-400">Nhận lúc</dt>
                  <dd className="text-stone-100">{formatViDateTime(inb.received_at)}</dd>
                </div>
              )}
            </dl>
          )}
          <Link to={back} className="mt-5 inline-flex items-center gap-1 text-sm font-semibold text-amber-300 hover:text-amber-200">
            <Icon name="arrow_back" className="text-base" /> Về hồ sơ ký gửi
          </Link>
        </section>
      </div>

      {dialog && (
        <RejectReviewDialog
          busy={busy}
          error={actionError}
          onCancel={() => setDialog(null)}
          onConfirm={(note) => void respond(dialog, note)}
          title={dialog === 'ACCEPT' ? 'Chấp nhận hiện trạng' : 'Khiếu nại biên bản sai lệch'}
          description={
            dialog === 'ACCEPT'
              ? 'Bộ phận đấu giá cập nhật mô tả theo hiện trạng kho ghi nhận, có thể điều chỉnh lại giá đề xuất trước khi xếp lịch.'
              : 'CSKH sẽ đối soát video đóng kiện của bạn với video mở niêm phong tại kho. Hồ sơ tiếp tục tạm dừng lên lịch trong lúc đối soát.'
          }
          label={dialog === 'ACCEPT' ? 'Ghi chú cho bộ phận đấu giá' : 'Lý do khiếu nại'}
          placeholder={dialog === 'ACCEPT' ? 'Ví dụ: Đồng ý cập nhật mô tả vết mẻ, giữ nguyên giá sàn nếu được…' : 'Ví dụ: Video đóng kiện cho thấy miệng bình nguyên vẹn trước khi giao cho bưu tá…'}
          requiredMessage="Vui lòng nhập nội dung."
          submitLabel={dialog === 'ACCEPT' ? 'Chấp nhận' : 'Gửi khiếu nại'}
          tone={dialog === 'ACCEPT' ? 'primary' : 'danger'}
        />
      )}
      {preview && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#010a11]/90 p-4" role="dialog" aria-modal="true" aria-label="Ảnh sai lệch" onClick={() => setPreview(null)}>
          <img src={preview} alt="Ảnh sai lệch do kho chụp" className="max-h-[80vh] rounded-xl object-contain" />
        </div>
      )}
    </Shell>
  )
}
