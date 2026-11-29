import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { Icon } from '../../../components/common/Icon'
import { RejectReviewDialog } from '../../../components/staff/common/RejectReviewDialog'
import { STATUS_LABEL, agoText, supportCard } from '../../../components/staff/support/supportStyles'
import { useNow } from '../../../hooks/useNow'
import { ApiError, getErrorMessage } from '../../../services/apiError'
import { supportService } from '../../../services/supportService'
import { useAuth } from '../../../state/authStore'
import type { ComplaintDetail, ComplaintStatus, DamageCause } from '../../../types/support'
import { returnService } from '../../../services/returnService'
import { ReturnV08Panel } from '../../../components/staff/support/ReturnV08Panel'
import { formatViDateTime } from '../../../utils/format'
import { hasPermission } from '../../../utils/permissions'
import { STAFF_SUPPORT_PATHS } from '../../../utils/staffPaths'
import { backToMyTasks } from '../../../components/staff/common/backToMyTasks'
import { PurchasedListing } from '../../../components/staff/support/PurchasedListing'
import { staffV08Service } from '../../../services/staffV08Service'
import { sameUser } from '../../../utils/sameUser'

const vnd = (n: number) => `${n.toLocaleString('vi-VN')} đ`
const MIN_NOTE = 20

const STATUS_PILL: Record<ComplaintStatus, string> = {
  NEW: 'border-luna-primary/40 bg-luna-primary/10 text-luna-primary',
  AWAITING_RETURN: 'border-luna-primary/40 bg-luna-primary/10 text-luna-primary-soft',
  REJECTED: 'border-luna-danger/40 bg-luna-danger-fill/60 text-luna-danger',
  REFUNDED: 'border-luna-success/40 bg-luna-success/10 text-luna-success',
  CLOSED: 'border-luna-line bg-luna-elevated text-luna-body',
}

type StepState = 'done' | 'current' | 'todo' | 'stopped'

/** 5 bước vòng đời một yêu cầu trả hàng */
function lifecycle(d: ComplaintDetail): { title: string; note: string; at: string | null; state: StepState }[] {
  const rejected = d.status === 'REJECTED'
  const shipping = d.status === 'AWAITING_RETURN'
  const refunded = d.status === 'REFUNDED'
  const toSeller = d.return_to === 'SELLER'
  const arrived = toSeller ? !!d.returned_at : d.shipment?.events.some((e) => e.done && e.title.startsWith('Giao tới kho')) ?? false
  const inspected = toSeller && arrived && d.return_condition_ok !== false
  return [
    { title: 'Tiếp nhận', note: 'Người mua gửi yêu cầu kèm minh chứng.', at: d.created_at, state: 'done' },
    {
      title: rejected ? 'Từ chối' : 'Duyệt chấp thuận',
      note: d.decision ? `${d.decision.by} kết luận.` : 'CSKH đối chiếu minh chứng và kết luận.',
      at: d.decision?.at ?? null,
      state: d.decision ? (rejected ? 'stopped' : 'done') : 'current',
    },
    { title: 'Vận chuyển GHN', note: d.shipment ? d.shipment.status_label : 'Tạo vận đơn hoàn khi chấp thuận.', at: null, state: rejected ? 'todo' : refunded || arrived ? 'done' : shipping ? 'current' : 'todo' },
    { title: toSeller ? 'Người bán nhận hàng trả' : 'Nhận kho & giám định', note: toSeller ? 'Người bán kiểm tra hàng trả và xác nhận tình trạng.' : 'Kho kiểm tra niêm phong, đối soát vết lỗi.', at: d.returned_at ?? null, state: refunded || inspected ? 'done' : arrived ? 'current' : 'todo' },
    { title: 'Hoàn tiền', note: `${refunded ? 'Đã cộng' : 'Finance xác nhận hoàn'} ${vnd(d.refund.total)} vào ví.`, at: refunded ? d.updated_at : null, state: refunded ? 'done' : 'todo' },
  ]
}

const STEP_STYLE: Record<StepState, { box: string; dot: string; label: string; icon: string }> = {
  done: { box: 'border-white/10 bg-luna-card', dot: 'bg-luna-primary text-luna-on-primary', label: 'Hoàn tất', icon: 'check' },
  current: { box: 'border-luna-primary/50 bg-luna-primary/[0.06]', dot: 'bg-luna-primary/20 text-luna-primary ring-2 ring-luna-primary', label: 'Đang thực hiện', icon: 'more_horiz' },
  todo: { box: 'border-white/5 bg-luna-bg/60 opacity-60', dot: 'bg-white/10 text-luna-muted', label: 'Chờ xử lý', icon: 'schedule' },
  stopped: { box: 'border-luna-danger/40 bg-luna-danger-fill/20', dot: 'bg-luna-danger text-luna-on-primary', label: 'Dừng', icon: 'close' },
}

/** Màn xử lý một khiếu nại trả hàng (SUPPORT): đối chiếu minh chứng, kết luận, theo dõi vận đơn hoàn GHN. */
export function StaffSupportComplaintDetailPage() {
  const { complaintId = '' } = useParams()
  const { user } = useAuth()
  // Quyết định khiếu nại: backend kiểm tra COMPLAINT.HANDLE (nhóm SUPPORT có sẵn)
  const canResolve = hasPermission(user, 'COMPLAINT.HANDLE')
  const now = useNow(60_000)
  const [d, setD] = useState<ComplaintDetail | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [tick, setTick] = useState(0)
  const [note, setNote] = useState('')
  const [cause, setCause] = useState<DamageCause | ''>('')
  const [noteError, setNoteError] = useState<string | null>(null)
  const [busy, setBusy] = useState<'accept' | 'reject' | 'refresh' | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)
  const [rejecting, setRejecting] = useState(false)
  const [notice, setNotice] = useState<string | null>(null)
  const [claiming, setClaiming] = useState(false)
  const [claimError, setClaimError] = useState<string | null>(null)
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
      // Ra quyết định khiếu nại xong: về hàng đợi task của mình (làm mới trang thì ở lại)
      if (kind !== 'refresh') backToMyTasks(message)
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
    // v0.8 mục 7.3: lý do "hư hỏng" bắt buộc phân loại hư do vận chuyển / lỗi từ đầu (quyết định ai chịu phí gửi trả)
    if (d?.reason === 'DAMAGED' && !cause) return setNoteError('Chọn phân loại hư hỏng: do vận chuyển hay lỗi từ đầu.')
    setNoteError(null)
    void run('accept', () => returnService.accept(complaintId, note.trim(), cause || null),
      d?.return_to === 'SELLER' ? 'Đã chấp thuận. Người mua có 7 ngày gửi hàng trả về người bán.' : 'Đã chấp thuận trả hàng và tạo vận đơn GHN gửi hàng về kho.')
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
        <h1 className="text-xl font-bold text-luna-text">Không tải được khiếu nại</h1>
        <p className="text-sm text-luna-danger">{error}</p>
        <div className="flex gap-4">
          <button type="button" onClick={() => setTick((t) => t + 1)} className="text-sm font-semibold text-luna-primary underline">
            Thử lại
          </button>
          <Link to={STAFF_SUPPORT_PATHS.complaints} className="text-sm font-semibold text-luna-body hover:text-luna-primary">
            Về danh sách khiếu nại
          </Link>
        </div>
      </section>
    )
  }
  if (!d) return <div className={`${supportCard} h-96 animate-pulse`} />
  // Đã xử lý xong thì không còn task; còn task thì phải là người đang giữ mới ra quyết định được
  const heldByMe = !!d.task && d.task.status === 'IN_PROGRESS' && !!user && sameUser(d.task.assignee_id, user.user_id)
    && (!d.task.lease_expires_at || new Date(d.task.lease_expires_at).getTime() > now)

  async function claim() {
    if (!d?.task) return
    setClaiming(true)
    setClaimError(null)
    try {
      await staffV08Service.claimTask(d.task.task_id)
      setTick((t) => t + 1)
    } catch (e) {
      setClaimError(e instanceof ApiError && e.code === 'TASK_LIMIT_REACHED' ? 'Bạn đang giữ đủ số task cho phép. Trả bớt một task trước khi nhận thêm.' : getErrorMessage(e))
    } finally {
      setClaiming(false)
    }
  }

  const windowLeft = Date.parse(d.window_ends_at) - now
  const windowPct = Math.min(100, Math.max(0, (windowLeft / (7 * 24 * 3_600_000)) * 100))
  const leftText = windowLeft <= 0 ? 'Đã hết hạn' : `${Math.floor(windowLeft / 86_400_000)} ngày ${Math.floor((windowLeft % 86_400_000) / 3_600_000)} giờ còn lại`
  const steps = lifecycle(d)
  const pending = d.status === 'NEW'

  return (
    <div className="flex flex-col gap-6">
      <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-1.5 text-xs uppercase tracking-[0.1em] text-luna-muted">
        <Link to={STAFF_SUPPORT_PATHS.complaints} className="hover:text-luna-primary">
          Khiếu nại & đổi trả
        </Link>
        <Icon name="chevron_right" className="text-sm!" />
        <span className="text-luna-primary">Chi tiết yêu cầu trả hàng</span>
      </nav>

      <header className={`${supportCard} flex flex-col gap-5 p-6 lg:flex-row lg:items-start lg:justify-between`}>
        <div className="min-w-0">
          <h1 className="bm-ui-title flex flex-wrap items-center gap-3 text-[1.75rem] text-luna-text sm:text-[2.25rem]">
            Chi tiết yêu cầu trả hàng
            <span className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 font-sans text-xs font-bold uppercase ${STATUS_PILL[d.status]}`}>
              <span aria-hidden className="size-1.5 rounded-full bg-current" />
              {STATUS_LABEL[d.status]}
            </span>
          </h1>
          <p className="mt-3 text-base text-luna-text">{d.product_name}</p>
          <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-luna-muted">
            <span>
              Khách hàng: <b className="text-luna-text">{d.buyer_name}</b>
              {d.buyer_tier && <span className="ml-1.5 rounded bg-luna-primary/10 px-1.5 py-0.5 text-[11px] font-semibold text-luna-primary">{d.buyer_tier}</span>}
            </span>
            <span aria-hidden>·</span>
            <span>Gửi lúc {formatViDateTime(d.created_at)}</span>
          </p>
        </div>
        <div className="w-full shrink-0 rounded-xl border border-white/10 bg-luna-bg p-4 lg:w-80">
          <p className="flex items-center justify-between gap-2 text-xs font-semibold uppercase tracking-[0.08em]">
            <span className="flex items-center gap-1.5 text-luna-primary">
              <Icon name="hourglass_top" className="text-base" /> Cửa sổ khiếu nại 7 ngày
            </span>
            <span className={windowLeft <= 0 ? 'text-luna-danger' : 'text-luna-text'}>{leftText}</span>
          </p>
          <span className="mt-3 block h-1.5 overflow-hidden rounded-full bg-white/5">
            <span className={`block h-full rounded-full ${windowPct < 20 ? 'bg-luna-danger' : 'bg-luna-primary'}`} style={{ width: `${windowPct}%` }} />
          </span>
          <p className="mt-2 text-xs text-luna-muted">Hạn chót {formatViDateTime(d.window_ends_at)}, tính từ lúc người mua nhận hàng.</p>
        </div>
      </header>

      <section aria-labelledby="lifecycle-title" className={`${supportCard} p-5 sm:p-6`}>
        <h2 id="lifecycle-title" className="text-sm font-bold uppercase tracking-[0.08em] text-luna-text">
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
                  <span className={`text-[11px] font-bold uppercase ${s.state === 'stopped' ? 'text-luna-danger' : s.state === 'todo' ? 'text-luna-muted' : 'text-luna-primary'}`}>{st.label}</span>
                </span>
                <span className="text-sm font-semibold text-luna-text">
                  {i + 1}. {s.title}
                </span>
                {s.at && <span className="font-mono text-xs text-luna-muted">{formatViDateTime(s.at)}</span>}
                <span className="text-xs leading-5 text-luna-muted">{s.note}</span>
              </li>
            )
          })}
        </ol>
      </section>

      <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
        <div className="flex min-w-0 flex-col gap-6">
          <section aria-labelledby="claim-title" className={`${supportCard} p-5 sm:p-6`}>
            <div className="flex flex-wrap items-start justify-between gap-3">
              <h2 id="claim-title" className="flex items-center gap-2 text-lg font-bold text-luna-text">
                <Icon name="report" className="text-xl text-luna-primary" /> Lý do khiếu nại
              </h2>
              <span className="rounded-md border border-luna-danger/40 bg-luna-danger-fill/50 px-2 py-0.5 text-xs font-semibold text-luna-danger">{d.defect_label}</span>
            </div>
            <p className="mt-4 text-xs font-semibold uppercase tracking-[0.08em] text-luna-muted">Người mua trình bày</p>
            <blockquote className="mt-2 rounded-xl border border-white/5 bg-luna-bg p-4 text-base italic leading-7 text-luna-text">“{d.statement}”</blockquote>
            <dl className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
              {[
                ['Phân loại lỗi', d.defect_label, 'text-luna-text'],
                ['Tem niêm phong', d.seal_intact ? 'Còn nguyên vẹn' : 'Không còn / bị rách', d.seal_intact ? 'text-luna-success' : 'text-luna-danger'],
                ['Kênh gửi yêu cầu', d.channel, 'text-luna-text'],
              ].map(([k, v, cls]) => (
                <div key={k} className="rounded-lg border border-white/5 bg-luna-bg/60 px-3 py-2.5">
                  <dt className="text-xs text-luna-muted">{k}</dt>
                  <dd className={`mt-0.5 text-sm font-semibold ${cls}`}>{v}</dd>
                </div>
              ))}
            </dl>
          </section>

          <section aria-labelledby="evidence-title" className={`${supportCard} p-5 sm:p-6`}>
            <h2 id="evidence-title" className="flex items-center justify-between gap-2 text-lg font-bold text-luna-text">
              <span className="flex items-center gap-2">
                <Icon name="photo_library" className="text-xl text-luna-primary" /> Minh chứng của người mua
              </span>
              <span className="font-mono text-xs font-normal text-luna-muted">{d.evidence.length} tệp</span>
            </h2>
            <ul className="mt-4 grid grid-cols-2 gap-3 md:grid-cols-4">
              {d.evidence.map((e, i) => (
                <li key={e.name}>
                  <button type="button" onClick={() => setPreview(i)} className="group block w-full overflow-hidden rounded-xl border border-white/10 bg-luna-bg text-left hover:border-luna-primary/50">
                    <span className="relative block aspect-[4/3]">
                      <img src={e.url} alt="" className="size-full object-cover transition group-hover:scale-105" />
                      {e.type === 'VIDEO' && (
                        <span className="absolute inset-0 grid place-items-center bg-black/40">
                          <Icon name="play_circle" className="text-4xl text-white" />
                        </span>
                      )}
                    </span>
                    <span className="block truncate px-2.5 py-2 text-xs text-luna-text">{e.caption}</span>
                  </button>
                </li>
              ))}
            </ul>
          </section>

          {/* Đối chiếu: sản phẩm đúng như lúc người mua đặt (ảnh, mô tả, tình trạng) */}
          {d.listing && <PurchasedListing listing={d.listing} />}

          <section aria-labelledby="refund-title" className={`${supportCard} p-5 sm:p-6`}>
            <h2 id="refund-title" className="flex flex-wrap items-center justify-between gap-2 text-lg font-bold text-luna-text">
              <span className="flex items-center gap-2">
                <Icon name="receipt_long" className="text-xl text-luna-primary" /> {d.refund.posted ? 'Khoản hoàn tiền đã ghi sổ' : 'Giá trị hoàn tiền dự kiến'}
              </span>
              <span className="text-xs font-normal text-luna-muted">{d.refund.method}</span>
            </h2>
            <dl className="mt-4 space-y-3 text-sm">
              {!d.refund.posted && <><div className="flex justify-between gap-3">
                <dt className="text-luna-body">{d.return_to === 'SELLER' ? 'Tiền hàng trả lại' : 'Giá gõ búa'}</dt>
                <dd className="font-semibold text-luna-text">{vnd(d.refund.hammer_price)}</dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-luna-body">Phí vận chuyển được hoàn</dt>
                <dd className="font-semibold text-luna-text">{vnd(d.refund.shipping_fee)}</dd>
              </div>
              {d.return_to !== 'SELLER' && <div className="flex justify-between gap-3">
                <dt className="text-luna-body">Phí lưu kho</dt>
                <dd className="font-semibold text-luna-success">{d.refund.storage_fee ? vnd(d.refund.storage_fee) : 'Miễn phí'}</dd>
              </div>}
              </>}
              <div className="flex flex-wrap items-end justify-between gap-2 border-t border-white/5 pt-3">
                <dt className="text-base font-bold text-luna-text">{d.refund.posted ? 'Tổng đã hoàn' : 'Tổng hoàn dự kiến'}</dt>
                <dd className="text-2xl font-bold text-luna-primary sm:text-3xl">{vnd(d.refund.total)}</dd>
              </div>
              {d.refund.posted && d.refund.recorded_at && <div className="flex justify-between gap-3">
                <dt className="text-luna-body">Thời điểm ghi sổ hoàn tiền</dt>
                <dd className="font-semibold text-luna-text">{new Date(d.refund.recorded_at).toLocaleString('vi-VN')}</dd>
              </div>}
            </dl>
            <p className="mt-4 flex items-start gap-2 rounded-lg border border-luna-primary/20 bg-luna-primary/[0.04] px-3 py-2.5 text-xs leading-5 text-luna-body">
              <Icon name="info" className="text-base text-luna-primary" />
              {d.return_to === 'SELLER' ? 'Finance hoàn tiền sau khi người bán nhận và xác nhận hàng trả hợp lệ.' : 'Finance hoàn tiền sau khi kho nhận kiện và nghiệm thu hàng trả hợp lệ.'} Trang này không tự hoàn tiền.
            </p>
          </section>
        </div>

        <div className="flex min-w-0 flex-col gap-6">
          <section aria-labelledby="decision-title" className={`${supportCard} p-5 sm:p-6`}>
            <h2 id="decision-title" className="flex items-center gap-2 text-lg font-bold text-luna-text">
              <Icon name="gavel" className="text-xl text-luna-primary" /> Kết luận của CSKH
            </h2>
            {d.decision ? (
              <div className={`mt-4 rounded-xl border p-4 ${d.decision.verdict === 'ACCEPTED' ? 'border-luna-primary/30 bg-luna-primary/5' : 'border-luna-danger/30 bg-luna-danger-fill/20'}`}>
                <p className={`flex items-center gap-2 text-sm font-bold ${d.decision.verdict === 'ACCEPTED' ? 'text-luna-primary' : 'text-luna-danger'}`}>
                  <Icon name={d.decision.verdict === 'ACCEPTED' ? 'check_circle' : 'cancel'} className="text-lg" />
                  {d.decision.verdict === 'ACCEPTED' ? 'Chấp thuận trả hàng' : 'Từ chối khiếu nại'}
                </p>
                <p className="mt-1 text-xs text-luna-muted">
                  {d.decision.by} · {formatViDateTime(d.decision.at)}
                </p>
                <p className="mt-3 text-sm leading-6 text-luna-text">“{d.decision.note}”</p>
              </div>
            ) : !canResolve ? (
              <p className="mt-4 text-sm text-luna-muted">Bạn chỉ có quyền xem khiếu nại này.</p>
            ) : !heldByMe ? (
              // Backend chỉ nhận quyết định từ người đang giữ task SUPPORT_REQUEST
              d.task?.status === 'OPEN' ? (
                <div className="mt-4 flex flex-col gap-3">
                  <p className="text-sm text-luna-body">Khiếu nại chưa có ai nhận. Nhận task để đối chiếu minh chứng và ra quyết định.</p>
                  <button type="button" disabled={claiming} onClick={() => void claim()}
                    className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-luna-primary px-5 text-sm font-bold text-luna-on-primary transition hover:bg-luna-primary-hover disabled:opacity-60">
                    <Icon name="pan_tool" className="text-lg" />{claiming ? 'Đang nhận…' : 'Nhận task xử lý'}
                  </button>
                  {claimError && <p role="alert" className="text-sm text-luna-danger">{claimError}</p>}
                </div>
              ) : (
                <p className="mt-4 text-sm text-luna-muted">
                  {d.task ? <><b className="text-luna-text">{d.task.assignee_name ?? 'Staff khác'}</b> đang xử lý khiếu nại này.</> : 'Chưa có task xử lý hợp lệ.'} Bạn chỉ có thể quyết định sau khi nhận task.
                </p>
              )
            ) : (
              <div className="mt-4 flex flex-col gap-3">
                <fieldset className="flex flex-col gap-1.5">
                  <legend className="mb-1 text-sm font-semibold text-luna-text">Phân loại hư hỏng{d.reason === 'DAMAGED' && <span className="text-luna-danger"> *</span>}</legend>
                  {([['TRANSPORT', 'Hư do vận chuyển: GHN chịu, người bán không chịu phí gửi trả, mở hồ sơ khiếu nại GHN'], ['ORIGINAL', 'Hàng lỗi từ đầu / lý do khác: người bán chịu phí gửi trả']] as const).map(([k, t]) => (
                    <label key={k} className="flex items-start gap-2 text-sm text-luna-body">
                      <input type="radio" name="damage-cause" checked={cause === k} onChange={() => setCause(k)} className="mt-1 accent-luna-primary" />{t}
                    </label>
                  ))}
                </fieldset>
                <label htmlFor="resolve-note" className="text-sm font-semibold text-luna-text">
                  Căn cứ giải quyết <span className="text-luna-danger">*</span>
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
                  className={`w-full resize-y rounded-lg border bg-luna-bg px-3 py-2.5 text-sm leading-6 text-luna-text placeholder:text-luna-muted focus:outline-none ${
                    noteError ? 'border-luna-danger' : 'border-luna-line focus:border-luna-primary'
                  }`}
                />
                {noteError && <p className="text-xs text-luna-danger">{noteError}</p>}
                {windowLeft <= 0 && <p className="text-xs text-luna-danger">Đã quá hạn 7 ngày khiếu nại.</p>}
              </div>
            )}
          </section>

          <ReturnV08Panel d={d} canResolve={canResolve} heldByMe={heldByMe} onClaim={() => void claim()} claiming={claiming} onUpdated={(next, message) => { setD(next); setNotice(message) }} />

          {d.shipment && (
            <section aria-labelledby="ship-title" className={`${supportCard} border-luna-primary/20 p-5 sm:p-6`}>
              <h2 id="ship-title" className="flex items-center gap-2 text-lg font-bold text-luna-text">
                <Icon name="local_shipping" className="text-xl text-luna-primary-soft" /> Vận đơn hoàn hàng (GHN)
              </h2>
              <div className="mt-4 flex items-center justify-between gap-2 rounded-lg border border-white/10 bg-luna-bg px-3 py-2.5">
                <span className="min-w-0">
                  <span className="block text-xs text-luna-muted">Mã vận đơn GHN</span>
                  <span className="block truncate font-mono text-sm font-semibold text-luna-text">{d.shipment.tracking_code}</span>
                </span>
                <button type="button" onClick={() => void copyCode(d.shipment!.tracking_code)} className="shrink-0 rounded-md bg-white/5 px-2.5 py-1.5 text-xs font-semibold text-luna-text hover:text-luna-primary">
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
                <b className="text-luna-primary-soft">{d.shipment.status_label}</b>
                <span className="text-xs text-luna-muted">Dự kiến tới kho {formatViDateTime(d.shipment.eta)}</span>
              </p>
              <ol className="mt-3 space-y-3 border-l border-white/10 pl-4">
                {d.shipment.events.map((e) => (
                  <li key={e.title} className={`relative ${e.done ? '' : 'opacity-50'}`}>
                    <span aria-hidden className={`absolute -left-[21px] top-1.5 size-2.5 rounded-full ${e.done ? 'bg-luna-primary-soft' : 'bg-white/20'}`} />
                    <p className="flex flex-wrap justify-between gap-2 text-sm font-semibold text-luna-text">
                      {e.title}
                      <span className="font-mono text-xs font-normal text-luna-muted">{e.done ? agoText(e.at, now) : 'Dự kiến'}</span>
                    </p>
                    <p className="text-xs leading-5 text-luna-muted">{e.detail}</p>
                  </li>
                ))}
              </ol>
            </section>
          )}

          {pending && canResolve && heldByMe && (
            <section aria-labelledby="actions-title" className={`${supportCard} flex flex-col gap-3 p-5 sm:p-6`}>
              <h2 id="actions-title" className="text-xs font-bold uppercase tracking-[0.1em] text-luna-body">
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
                className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border border-luna-danger/40 bg-luna-danger-fill/30 px-3 text-sm font-semibold text-luna-danger hover:bg-luna-danger-fill/50 disabled:opacity-50"
              >
                <Icon name="cancel" className="text-lg" /> Từ chối yêu cầu
              </button>
              <p className="text-xs leading-5 text-luna-muted">Chấp thuận: người mua có 7 ngày gửi trả (hàng Mua trên sàn về người bán, hàng đấu giá về kho). Từ chối bắt buộc nêu lý do gửi cho người mua.</p>
              {actionError && !rejecting && (
                <p role="alert" className="text-sm text-luna-danger">
                  {actionError}
                </p>
              )}
            </section>
          )}
        </div>
      </div>

      {notice && (
        <div role="status" className="fixed bottom-6 right-6 z-40 flex max-w-sm items-start gap-2 rounded-xl border border-luna-primary/30 bg-luna-card px-4 py-3 text-sm text-luna-text shadow-[0_16px_40px_rgb(1_10_17/0.6)]">
          <Icon name="check_circle" className="mt-px text-lg text-luna-primary" />
          {notice}
        </div>
      )}
      {rejecting && heldByMe && (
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
            <figcaption className="mt-3 flex items-center justify-between gap-3 text-sm text-luna-text">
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
