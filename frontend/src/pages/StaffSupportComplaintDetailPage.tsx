import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { Icon } from '../components/common/Icon'
import { RejectReviewDialog } from '../components/staff/RejectReviewDialog'
import { STATUS_LABEL, agoText, supportCard } from '../components/support/supportStyles'
import { useNow } from '../hooks/useNow'
import { getErrorMessage } from '../services/apiError'
import { supportService } from '../services/supportService'
import { useAuth } from '../state/authStore'
import type { ComplaintDetail, ComplaintStatus } from '../types/support'
import { formatViDateTime } from '../utils/format'
import { hasPermission } from '../utils/permissions'
import { STAFF_SUPPORT_PATHS } from '../utils/staffPaths'

const vnd = (n: number) => `${n.toLocaleString('vi-VN')} đ`
const MIN_NOTE = 20

const STATUS_PILL: Record<ComplaintStatus, string> = {
  NEW: 'border-amber-300/40 bg-amber-300/10 text-amber-300',
  AWAITING_RETURN: 'border-sky-400/40 bg-sky-400/10 text-sky-300',
  REJECTED: 'border-red-400/40 bg-red-900/60 text-red-300',
  REFUNDED: 'border-emerald-400/40 bg-emerald-400/10 text-emerald-300',
}

type StepState = 'done' | 'current' | 'todo' | 'stopped'

/** 5 bước vòng đời một yêu cầu trả hàng */
function lifecycle(d: ComplaintDetail): { title: string; note: string; at: string | null; state: StepState }[] {
  const rejected = d.status === 'REJECTED'
  const shipping = d.status === 'AWAITING_RETURN'
  const refunded = d.status === 'REFUNDED'
  const arrived = d.shipment?.events.some((e) => e.done && e.title.startsWith('Giao tới kho')) ?? false
  return [
    { title: 'Tiếp nhận', note: 'Người mua gửi yêu cầu kèm minh chứng.', at: d.created_at, state: 'done' },
    {
      title: rejected ? 'Từ chối' : 'Duyệt chấp thuận',
      note: d.decision ? `${d.decision.by} kết luận.` : 'CSKH đối chiếu minh chứng và kết luận.',
      at: d.decision?.at ?? null,
      state: d.decision ? (rejected ? 'stopped' : 'done') : 'current',
    },
    { title: 'Vận chuyển GHN', note: d.shipment ? d.shipment.status_label : 'Tạo vận đơn hoàn khi chấp thuận.', at: null, state: rejected ? 'todo' : refunded || arrived ? 'done' : shipping ? 'current' : 'todo' },
    { title: 'Nhận kho & giám định', note: 'Kho kiểm tra niêm phong, đối soát vết lỗi.', at: null, state: refunded ? 'done' : arrived ? 'current' : 'todo' },
    { title: 'Hoàn tiền', note: `Tự động cộng ${vnd(d.refund.total)} vào ví.`, at: refunded ? d.updated_at : null, state: refunded ? 'done' : 'todo' },
  ]
}

const STEP_STYLE: Record<StepState, { box: string; dot: string; label: string; icon: string }> = {
  done: { box: 'border-white/10 bg-[#0a2537]', dot: 'bg-amber-300 text-amber-950', label: 'Hoàn tất', icon: 'check' },
  current: { box: 'border-amber-300/50 bg-amber-300/[0.06]', dot: 'bg-amber-300/20 text-amber-300 ring-2 ring-amber-300', label: 'Đang thực hiện', icon: 'more_horiz' },
  todo: { box: 'border-white/5 bg-[#03111c]/60 opacity-60', dot: 'bg-white/10 text-stone-400', label: 'Chờ xử lý', icon: 'schedule' },
  stopped: { box: 'border-red-400/40 bg-red-900/20', dot: 'bg-red-400 text-red-950', label: 'Dừng', icon: 'close' },
}

/** Màn xử lý một khiếu nại trả hàng (SUPPORT): đối chiếu minh chứng, kết luận, theo dõi vận đơn hoàn GHN. */
export function StaffSupportComplaintDetailPage() {
  const { complaintId = '' } = useParams()
  const { user } = useAuth()
  const canResolve = hasPermission(user, 'COMPLAINT.RESOLVE')
  const now = useNow(60_000)
  const [d, setD] = useState<ComplaintDetail | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [tick, setTick] = useState(0)
  const [note, setNote] = useState('')
  const [noteError, setNoteError] = useState<string | null>(null)
  const [busy, setBusy] = useState<'accept' | 'reject' | 'refresh' | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)
  const [rejecting, setRejecting] = useState(false)
  const [notice, setNotice] = useState<string | null>(null)
  const [preview, setPreview] = useState<number | null>(null)
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    let active = true
    supportService
      .getComplaint(complaintId)
      .then((x) => {
        if (!active) return
        setD(x)
        setError(null)
      })
      .catch((c) => active && setError(getErrorMessage(c)))
    return () => {
      active = false
    }
  }, [complaintId, tick])

  useEffect(() => {
    if (!notice) return
    const id = window.setTimeout(() => setNotice(null), 6000)
    return () => window.clearTimeout(id)
  }, [notice])

  async function run(kind: 'accept' | 'reject' | 'refresh', action: () => Promise<ComplaintDetail>, message: string) {
    setBusy(kind)
    setActionError(null)
    try {
      setD(await action())
      setNotice(message)
      setRejecting(false)
      return true
    } catch (c) {
      setActionError(getErrorMessage(c))
      return false
    } finally {
      setBusy(null)
    }
  }

  function accept() {
    if (note.trim().length < MIN_NOTE) return setNoteError(`Ghi căn cứ giải quyết, tối thiểu ${MIN_NOTE} ký tự.`)
    setNoteError(null)
    void run('accept', () => supportService.acceptComplaint(complaintId, note.trim()), 'Đã chấp thuận trả hàng và tạo vận đơn GHN gửi hàng về kho.')
  }

  async function copyCode(code: string) {
    try {
      await navigator.clipboard.writeText(code)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 2000)
    } catch {
      setCopied(false)
    }
  }

  if (error && !d) {
    return (
      <section className={`${supportCard} flex flex-col items-start gap-3 p-8`}>
        <h1 className="text-xl font-bold text-stone-50">Không tải được khiếu nại</h1>
        <p className="text-sm text-red-300">{error}</p>
        <div className="flex gap-4">
          <button type="button" onClick={() => setTick((t) => t + 1)} className="text-sm font-semibold text-amber-300 underline">
            Thử lại
          </button>
          <Link to={STAFF_SUPPORT_PATHS.complaints} className="text-sm font-semibold text-stone-300 hover:text-amber-300">
            Về danh sách khiếu nại
          </Link>
        </div>
      </section>
    )
  }
  if (!d) return <div className={`${supportCard} h-96 animate-pulse`} />

  const windowLeft = Date.parse(d.window_ends_at) - now
  const windowPct = Math.min(100, Math.max(0, (windowLeft / (7 * 24 * 3_600_000)) * 100))
  const leftText = windowLeft <= 0 ? 'Đã hết hạn' : `${Math.floor(windowLeft / 86_400_000)} ngày ${Math.floor((windowLeft % 86_400_000) / 3_600_000)} giờ còn lại`
  const steps = lifecycle(d)
  const pending = d.status === 'NEW'

  return (
    <div className="flex flex-col gap-6">
      <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-1.5 text-xs uppercase tracking-[0.1em] text-stone-400">
        <Link to={STAFF_SUPPORT_PATHS.complaints} className="hover:text-amber-300">
          Khiếu nại & đổi trả
        </Link>
        <Icon name="chevron_right" className="text-sm!" />
        <span className="text-amber-300">Chi tiết yêu cầu trả hàng</span>
      </nav>

      <header className={`${supportCard} flex flex-col gap-5 p-6 lg:flex-row lg:items-start lg:justify-between`}>
        <div className="min-w-0">
          <h1 className="bm-ui-title flex flex-wrap items-center gap-3 text-[1.75rem] text-stone-50 sm:text-[2.25rem]">
            Chi tiết yêu cầu trả hàng
            <span className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 font-sans text-xs font-bold uppercase ${STATUS_PILL[d.status]}`}>
              <span aria-hidden className="size-1.5 rounded-full bg-current" />
              {STATUS_LABEL[d.status]}
            </span>
          </h1>
          <p className="mt-3 text-base text-stone-200">{d.product_name}</p>
          <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-stone-400">
            <span>
              Khách hàng: <b className="text-stone-100">{d.buyer_name}</b>
              {d.buyer_tier && <span className="ml-1.5 rounded bg-amber-300/10 px-1.5 py-0.5 text-[11px] font-semibold text-amber-300">{d.buyer_tier}</span>}
            </span>
            <span aria-hidden>·</span>
            <span>Gửi lúc {formatViDateTime(d.created_at)}</span>
          </p>
        </div>
        <div className="w-full shrink-0 rounded-xl border border-white/10 bg-[#03111c] p-4 lg:w-80">
          <p className="flex items-center justify-between gap-2 text-xs font-semibold uppercase tracking-[0.08em]">
            <span className="flex items-center gap-1.5 text-amber-300">
              <Icon name="hourglass_top" className="text-base" /> Cửa sổ khiếu nại 7 ngày
            </span>
            <span className={windowLeft <= 0 ? 'text-red-300' : 'text-stone-200'}>{leftText}</span>
          </p>
          <span className="mt-3 block h-1.5 overflow-hidden rounded-full bg-white/5">
            <span className={`block h-full rounded-full ${windowPct < 20 ? 'bg-red-400' : 'bg-amber-300'}`} style={{ width: `${windowPct}%` }} />
          </span>
          <p className="mt-2 text-xs text-stone-400">Hạn chót {formatViDateTime(d.window_ends_at)}, tính từ lúc người mua nhận hàng.</p>
        </div>
      </header>

      <section aria-labelledby="lifecycle-title" className={`${supportCard} p-5 sm:p-6`}>
        <h2 id="lifecycle-title" className="text-sm font-bold uppercase tracking-[0.08em] text-stone-200">
          Tiến trình xử lý
        </h2>
        <ol className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-5">
          {steps.map((s, i) => {
            const st = STEP_STYLE[s.state]
            return (
              <li key={s.title} className={`flex flex-col gap-2 rounded-xl border p-4 ${st.box}`}>
                <span className="flex items-center justify-between gap-2">
                  <span aria-hidden className={`grid size-7 place-items-center rounded-full text-xs font-bold ${st.dot}`}>
                    {s.state === 'todo' ? i + 1 : <Icon name={st.icon} className="text-sm!" />}
                  </span>
                  <span className={`text-[11px] font-bold uppercase ${s.state === 'stopped' ? 'text-red-300' : s.state === 'todo' ? 'text-stone-500' : 'text-amber-300'}`}>{st.label}</span>
                </span>
                <span className="text-sm font-semibold text-stone-50">
                  {i + 1}. {s.title}
                </span>
                {s.at && <span className="font-mono text-xs text-stone-400">{formatViDateTime(s.at)}</span>}
                <span className="text-xs leading-5 text-stone-400">{s.note}</span>
              </li>
            )
          })}
        </ol>
      </section>

      <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
        <div className="flex min-w-0 flex-col gap-6">
          <section aria-labelledby="claim-title" className={`${supportCard} p-5 sm:p-6`}>
            <div className="flex flex-wrap items-start justify-between gap-3">
              <h2 id="claim-title" className="flex items-center gap-2 text-lg font-bold text-stone-50">
                <Icon name="report" className="text-xl text-amber-300" /> Lý do khiếu nại
              </h2>
              <span className="rounded-md border border-red-400/40 bg-red-900/50 px-2 py-0.5 text-xs font-semibold text-red-300">{d.defect_label}</span>
            </div>
            <p className="mt-4 text-xs font-semibold uppercase tracking-[0.08em] text-stone-400">Người mua trình bày</p>
            <blockquote className="mt-2 rounded-xl border border-white/5 bg-[#03111c] p-4 text-base italic leading-7 text-stone-200">“{d.statement}”</blockquote>
            <dl className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
              {[
                ['Phân loại lỗi', d.defect_label, 'text-stone-50'],
                ['Tem niêm phong', d.seal_intact ? 'Còn nguyên vẹn' : 'Không còn / bị rách', d.seal_intact ? 'text-emerald-300' : 'text-red-300'],
                ['Kênh gửi yêu cầu', d.channel, 'text-stone-50'],
              ].map(([k, v, cls]) => (
                <div key={k} className="rounded-lg border border-white/5 bg-[#03111c]/60 px-3 py-2.5">
                  <dt className="text-xs text-stone-400">{k}</dt>
                  <dd className={`mt-0.5 text-sm font-semibold ${cls}`}>{v}</dd>
                </div>
              ))}
            </dl>
          </section>

          <section aria-labelledby="evidence-title" className={`${supportCard} p-5 sm:p-6`}>
            <h2 id="evidence-title" className="flex items-center justify-between gap-2 text-lg font-bold text-stone-50">
              <span className="flex items-center gap-2">
                <Icon name="photo_library" className="text-xl text-amber-300" /> Minh chứng của người mua
              </span>
              <span className="font-mono text-xs font-normal text-stone-400">{d.evidence.length} tệp</span>
            </h2>
            <ul className="mt-4 grid grid-cols-2 gap-3 md:grid-cols-4">
              {d.evidence.map((e, i) => (
                <li key={e.name}>
                  <button type="button" onClick={() => setPreview(i)} className="group block w-full overflow-hidden rounded-xl border border-white/10 bg-[#03111c] text-left hover:border-amber-300/50">
                    <span className="relative block aspect-[4/3]">
                      <img src={e.url} alt="" className="size-full object-cover transition group-hover:scale-105" />
                      {e.type === 'VIDEO' && (
                        <span className="absolute inset-0 grid place-items-center bg-black/40">
                          <Icon name="play_circle" className="text-4xl text-white" />
                        </span>
                      )}
                    </span>
                    <span className="block truncate px-2.5 py-2 text-xs text-stone-200">{e.caption}</span>
                  </button>
                </li>
              ))}
            </ul>
          </section>

          <section aria-labelledby="refund-title" className={`${supportCard} p-5 sm:p-6`}>
            <h2 id="refund-title" className="flex flex-wrap items-center justify-between gap-2 text-lg font-bold text-stone-50">
              <span className="flex items-center gap-2">
                <Icon name="receipt_long" className="text-xl text-amber-300" /> Giá trị hoàn tiền dự kiến
              </span>
              <span className="text-xs font-normal text-stone-400">{d.refund.method}</span>
            </h2>
            <dl className="mt-4 space-y-3 text-sm">
              <div className="flex justify-between gap-3">
                <dt className="text-stone-300">Giá gõ búa</dt>
                <dd className="font-semibold text-stone-50">{vnd(d.refund.hammer_price)}</dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-stone-300">Phí vận chuyển & bảo hiểm đã thu</dt>
                <dd className="font-semibold text-stone-50">{vnd(d.refund.shipping_fee)}</dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-stone-300">Phí lưu kho</dt>
                <dd className="font-semibold text-emerald-300">{d.refund.storage_fee ? vnd(d.refund.storage_fee) : 'Miễn phí'}</dd>
              </div>
              <div className="flex flex-wrap items-end justify-between gap-2 border-t border-white/5 pt-3">
                <dt className="text-base font-bold text-stone-50">Tổng hoàn dự kiến</dt>
                <dd className="text-2xl font-bold text-amber-300 sm:text-3xl">{vnd(d.refund.total)}</dd>
              </div>
            </dl>
            <p className="mt-4 flex items-start gap-2 rounded-lg border border-amber-300/20 bg-amber-300/[0.04] px-3 py-2.5 text-xs leading-5 text-stone-300">
              <Icon name="info" className="text-base text-amber-300" />
              Tiền chỉ được hoàn sau khi kho nhận kiện, kiểm tra niêm phong và giám định khớp với khiếu nại. Trang này không tự hoàn tiền.
            </p>
          </section>
        </div>

        <div className="flex min-w-0 flex-col gap-6">
          <section aria-labelledby="decision-title" className={`${supportCard} p-5 sm:p-6`}>
            <h2 id="decision-title" className="flex items-center gap-2 text-lg font-bold text-stone-50">
              <Icon name="gavel" className="text-xl text-amber-300" /> Kết luận của CSKH
            </h2>
            {d.decision ? (
              <div className={`mt-4 rounded-xl border p-4 ${d.decision.verdict === 'ACCEPTED' ? 'border-amber-300/30 bg-amber-300/5' : 'border-red-400/30 bg-red-900/20'}`}>
                <p className={`flex items-center gap-2 text-sm font-bold ${d.decision.verdict === 'ACCEPTED' ? 'text-amber-300' : 'text-red-300'}`}>
                  <Icon name={d.decision.verdict === 'ACCEPTED' ? 'check_circle' : 'cancel'} className="text-lg" />
                  {d.decision.verdict === 'ACCEPTED' ? 'Chấp thuận trả hàng' : 'Từ chối khiếu nại'}
                </p>
                <p className="mt-1 text-xs text-stone-400">
                  {d.decision.by} · {formatViDateTime(d.decision.at)}
                </p>
                <p className="mt-3 text-sm leading-6 text-stone-200">“{d.decision.note}”</p>
              </div>
            ) : !canResolve ? (
              <p className="mt-4 text-sm text-stone-400">Bạn chỉ có quyền xem khiếu nại này.</p>
            ) : (
              <div className="mt-4 flex flex-col gap-3">
                <label htmlFor="resolve-note" className="text-sm font-semibold text-stone-100">
                  Căn cứ giải quyết <span className="text-red-400">*</span>
                </label>
                <textarea
                  id="resolve-note"
                  rows={5}
                  maxLength={1000}
                  value={note}
                  aria-invalid={Boolean(noteError) || undefined}
                  onChange={(e) => {
                    setNote(e.target.value)
                    if (noteError && e.target.value.trim().length >= MIN_NOTE) setNoteError(null)
                  }}
                  placeholder="Ví dụ: Đối chiếu video đóng gói tại kho và video mở hộp liên tục của khách: tem niêm phong còn nguyên, vết xước không có trong biên bản giám định…"
                  className={`w-full resize-y rounded-lg border bg-[#03111c] px-3 py-2.5 text-sm leading-6 text-stone-100 placeholder:text-stone-500 focus:outline-none ${
                    noteError ? 'border-red-400' : 'border-stone-700 focus:border-amber-300'
                  }`}
                />
                {noteError && <p className="text-xs text-red-300">{noteError}</p>}
                {windowLeft <= 0 && <p className="text-xs text-red-300">Đã quá hạn 7 ngày khiếu nại.</p>}
              </div>
            )}
          </section>

          {d.shipment && (
            <section aria-labelledby="ship-title" className={`${supportCard} border-sky-400/20 p-5 sm:p-6`}>
              <h2 id="ship-title" className="flex items-center gap-2 text-lg font-bold text-stone-50">
                <Icon name="local_shipping" className="text-xl text-sky-300" /> Vận đơn hoàn hàng (GHN)
              </h2>
              <div className="mt-4 flex items-center justify-between gap-2 rounded-lg border border-white/10 bg-[#03111c] px-3 py-2.5">
                <span className="min-w-0">
                  <span className="block text-xs text-stone-400">Mã vận đơn GHN</span>
                  <span className="block truncate font-mono text-sm font-semibold text-stone-50">{d.shipment.tracking_code}</span>
                </span>
                <button type="button" onClick={() => void copyCode(d.shipment!.tracking_code)} className="shrink-0 rounded-md bg-white/5 px-2.5 py-1.5 text-xs font-semibold text-stone-200 hover:text-amber-300">
                  {copied ? 'Đã chép' : 'Sao chép'}
                </button>
              </div>
              <button
                type="button"
                disabled={busy !== null}
                onClick={() => void run('refresh', () => supportService.refreshReturnShipment(complaintId), 'Đã cập nhật hành trình vận đơn từ GHN.')}
                className="nx-gold mt-3 inline-flex min-h-10 w-full items-center justify-center gap-2 px-3 text-sm disabled:opacity-50"
              >
                <Icon name="sync" className="text-lg" />
                {busy === 'refresh' ? 'Đang cập nhật…' : 'Cập nhật hành trình'}
              </button>
              <p className="mt-4 flex flex-wrap items-center justify-between gap-2 text-sm">
                <b className="text-sky-300">{d.shipment.status_label}</b>
                <span className="text-xs text-stone-400">Dự kiến tới kho {formatViDateTime(d.shipment.eta)}</span>
              </p>
              <ol className="mt-3 space-y-3 border-l border-white/10 pl-4">
                {d.shipment.events.map((e) => (
                  <li key={e.title} className={`relative ${e.done ? '' : 'opacity-50'}`}>
                    <span aria-hidden className={`absolute -left-[21px] top-1.5 size-2.5 rounded-full ${e.done ? 'bg-sky-300' : 'bg-white/20'}`} />
                    <p className="flex flex-wrap justify-between gap-2 text-sm font-semibold text-stone-100">
                      {e.title}
                      <span className="font-mono text-xs font-normal text-stone-400">{e.done ? agoText(e.at, now) : 'Dự kiến'}</span>
                    </p>
                    <p className="text-xs leading-5 text-stone-400">{e.detail}</p>
                  </li>
                ))}
              </ol>
            </section>
          )}

          {pending && canResolve && (
            <section aria-labelledby="actions-title" className={`${supportCard} flex flex-col gap-3 p-5 sm:p-6`}>
              <h2 id="actions-title" className="text-xs font-bold uppercase tracking-[0.1em] text-stone-300">
                Quyết định xử lý
              </h2>
              <button type="button" disabled={busy !== null || windowLeft <= 0} onClick={accept} className="nx-gold inline-flex min-h-11 items-center justify-center gap-2 px-3 text-sm disabled:opacity-50">
                <Icon name="check_circle" className="text-lg" />
                {busy === 'accept' ? 'Đang xử lý…' : 'Chấp thuận trả hàng'}
              </button>
              <button
                type="button"
                disabled={busy !== null}
                onClick={() => {
                  setActionError(null)
                  setRejecting(true)
                }}
                className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border border-red-400/40 bg-red-900/30 px-3 text-sm font-semibold text-red-300 hover:bg-red-900/50 disabled:opacity-50"
              >
                <Icon name="cancel" className="text-lg" /> Từ chối yêu cầu
              </button>
              <p className="text-xs leading-5 text-stone-400">Chấp thuận sẽ tạo vận đơn GHN để người mua gửi hàng về kho. Từ chối bắt buộc nêu lý do gửi cho người mua.</p>
              {actionError && !rejecting && (
                <p role="alert" className="text-sm text-red-300">
                  {actionError}
                </p>
              )}
            </section>
          )}
        </div>
      </div>

      {notice && (
        <div role="status" className="fixed bottom-6 right-6 z-40 flex max-w-sm items-start gap-2 rounded-xl border border-amber-300/30 bg-[#0a2537] px-4 py-3 text-sm text-stone-100 shadow-[0_16px_40px_rgb(1_10_17/0.6)]">
          <Icon name="check_circle" className="mt-px text-lg text-amber-300" />
          {notice}
        </div>
      )}
      {rejecting && (
        <RejectReviewDialog
          busy={busy === 'reject'}
          error={actionError}
          onCancel={() => setRejecting(false)}
          onConfirm={(reason) => void run('reject', () => supportService.rejectComplaint(complaintId, reason), 'Đã từ chối khiếu nại và gửi phản hồi cho người mua.')}
          title="Từ chối yêu cầu trả hàng"
          description="Phản hồi được gửi cho người mua. Khiếu nại đóng lại, đơn hàng giữ nguyên."
          label="Lý do từ chối"
          placeholder="Ví dụ: Video mở hộp bị cắt ghép, không đủ căn cứ xác định lỗi phát sinh trước khi giao…"
          requiredMessage="Vui lòng nhập lý do từ chối."
          submitLabel="Từ chối yêu cầu"
        />
      )}
      {preview !== null && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#010a11]/90 p-4" onClick={() => setPreview(null)} role="dialog" aria-modal="true" aria-label={d.evidence[preview].caption}>
          <figure className="max-w-3xl" onClick={(e) => e.stopPropagation()}>
            <img src={d.evidence[preview].url} alt={d.evidence[preview].caption} className="max-h-[75vh] rounded-xl object-contain" />
            <figcaption className="mt-3 flex items-center justify-between gap-3 text-sm text-stone-200">
              {d.evidence[preview].caption}
              <button type="button" onClick={() => setPreview(null)} className="rounded-md bg-white/10 px-3 py-1.5 text-sm font-semibold">
                Đóng
              </button>
            </figcaption>
          </figure>
        </div>
      )}
    </div>
  )
}
