import { useCallback, useEffect, useState } from 'react'
import type { ReactNode } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'
import { Icon } from '../components/common/Icon'
import { Footer } from '../components/layout/Footer'
import { Navbar } from '../components/layout/Navbar'
import { CONSIGNMENT_STATUS, SERVICE_DESC, SERVICE_LABEL } from '../components/seller-product/consignmentLabels'
import { chipMuted, reviewCard } from '../components/staff/reviewStyles'
import { useNow } from '../hooks/useNow'
import { getErrorMessage } from '../services/apiError'
import { consignmentService } from '../services/consignmentService'
import type { ConsignmentDetail, ConsignmentProposal } from '../types/consignment'
import { formatDong, formatViDateTime } from '../utils/format'

const newKey = () =>
  typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`

function Row({ label, children, strong = false }: { label: string; children: ReactNode; strong?: boolean }) {
  return (
    <div className="flex justify-between gap-4 py-1.5 text-sm">
      <dt className="text-stone-400">{label}</dt>
      <dd className={`text-right tabular-nums ${strong ? 'font-bold text-amber-300' : 'font-semibold text-stone-100'}`}>{children}</dd>
    </div>
  )
}

const STEPS: { key: string; label: string }[] = [
  { key: 'SUBMITTED', label: 'Gửi yêu cầu' },
  { key: 'PROPOSED', label: 'Nhận đề xuất' },
  { key: 'ACCEPTED', label: 'Đồng ý đề xuất' },
  { key: 'FEE_PAID', label: 'Trả phí dịch vụ' },
  { key: 'RECEIVED', label: 'Kho nhận hàng' },
  { key: 'SCHEDULED', label: 'Lên lịch phiên' },
]

function stepIndex(c: ConsignmentDetail): number {
  switch (c.status) {
    case 'SUBMITTED':
      return 0
    case 'PROPOSED':
    case 'REVISION_REQUESTED':
      return 1
    case 'ACCEPTED':
      return 2
    case 'FEE_PAID':
    case 'INBOUND_CREATED':
      return 3
    case 'RECEIVED':
    case 'DISCREPANCY':
      return 4
    case 'SCHEDULED':
    case 'UNSOLD':
      return 5
    default:
      return -1
  }
}

export function SellerConsignmentDetailPage() {
  const { consignmentId = '' } = useParams()
  return <ConsignmentView key={consignmentId} consignmentId={consignmentId} />
}

function ConsignmentView({ consignmentId }: { consignmentId: string }) {
  const location = useLocation()
  const navigate = useNavigate()
  const [data, setData] = useState<ConsignmentDetail | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [revisionOpen, setRevisionOpen] = useState(false)
  const [reason, setReason] = useState('')
  const [feeKey, setFeeKey] = useState(newKey)
  const [notice, setNotice] = useState<string | null>(() => (location.state as { notice?: string } | null)?.notice ?? null)

  useEffect(() => {
    if ((location.state as { notice?: string } | null)?.notice) navigate(location.pathname, { replace: true, state: null })
  }, [location, navigate])

  const load = useCallback(() => {
    consignmentService
      .getConsignment(consignmentId)
      .then(setData)
      .catch((cause) => setLoadError(getErrorMessage(cause)))
  }, [consignmentId])

  // Chờ bộ phận đấu giá / kho phản hồi: tự làm mới mỗi 5 giây
  useEffect(() => {
    load()
    const id = window.setInterval(load, 5000)
    return () => window.clearInterval(id)
  }, [load])

  async function run(kind: string, action: () => Promise<ConsignmentDetail>, message: string) {
    setBusy(kind)
    setError(null)
    try {
      setData(await action())
      setNotice(message)
    } catch (cause) {
      setError(getErrorMessage(cause))
      load()
    } finally {
      setBusy(null)
    }
  }

  if (loadError && !data) {
    return (
      <Shell>
        <div role="alert" className={`text-sm text-red-300 ${reviewCard}`}>{loadError}</div>
      </Shell>
    )
  }
  if (!data) {
    return (
      <Shell>
        <p className="text-sm text-stone-400">Đang tải…</p>
      </Shell>
    )
  }

  const active: ConsignmentProposal | undefined = data.proposals.find((p) => p.status === 'ACTIVE')
  const accepted = data.proposals.find((p) => p.status === 'ACCEPTED')
  const shown = active ?? accepted ?? data.proposals[data.proposals.length - 1]
  const current = stepIndex(data)
  const steps = data.service_type === 'PREMIUM' ? STEPS : STEPS.filter((s) => s.key !== 'RECEIVED')
  const canWithdraw = !data.fee_paid_at && data.status !== 'WITHDRAWN'
  const history = [...data.proposals].sort((a, b) => b.version - a.version)
  const deadline = data.status === 'PROPOSED' && active?.respond_by ? active.respond_by : null

  const payFee = () =>
    void run(
      'fee',
      async () => {
        const result = await consignmentService.payServiceFee(data.consignment_id, feeKey)
        if (result.payment_url) window.location.assign(result.payment_url)
        setFeeKey(newKey())
        return result.consignment
      },
      'Đã thanh toán phí dịch vụ.',
    )

  return (
    <Shell>
      <header className={`${panel} flex flex-col gap-5 p-6 lg:flex-row lg:items-start lg:justify-between`}>
        <div className="min-w-0">
          <p className="flex flex-wrap items-center gap-2">
            <span className={CONSIGNMENT_STATUS[data.status].cls}>{CONSIGNMENT_STATUS[data.status].label}</span>
            <span className={`${chipMuted} inline-flex items-center gap-1`}>
              {data.service_type === 'PREMIUM' && <Icon name="workspace_premium" className="text-sm!" />}
              {SERVICE_LABEL[data.service_type]}
            </span>
            {shown && <span className={chipMuted}>Phiên bản v{shown.version}</span>}
          </p>
          <h1 className="bm-ui-title mt-3 text-[1.75rem] text-stone-50 sm:text-[2.25rem]">Chi tiết báo giá ký gửi</h1>
          <p className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-stone-400">
            <span className="flex items-center gap-1.5">
              <Icon name="verified_user" className="text-base! text-amber-300" /> Bộ phận đấu giá BLUEMOON
            </span>
            {shown && (
              <span className="flex items-center gap-1.5">
                <Icon name="calendar_today" className="text-base!" /> Ngày đề xuất: <b className="text-stone-200">{formatViDateTime(shown.created_at)}</b>
              </span>
            )}
          </p>
        </div>
        {deadline && <Deadline until={deadline} />}
      </header>

      {notice && (
        <div role="status" className="rounded-xl border border-amber-300/30 bg-amber-300/[0.07] px-4 py-3 text-sm text-amber-200">
          {notice}
        </div>
      )}
      {error && (
        <div role="alert" className="rounded-xl border border-red-400/40 bg-red-900/70 px-4 py-3 text-sm text-red-300">
          {error}
        </div>
      )}

      {data.status !== 'WITHDRAWN' && (
        <ol className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6" aria-label="Tiến trình">
          {steps.map((step, i) => {
            const index = STEPS.indexOf(step)
            const done = index < current || (index === current && data.status === 'SCHEDULED')
            const now = index === current && data.status !== 'SCHEDULED'
            return (
              <li
                key={step.key}
                className={`rounded-lg border px-3 py-2 text-xs ${
                  done ? 'border-amber-300/40 text-amber-300' : now ? 'border-amber-300 bg-amber-300/[0.08] font-bold text-stone-50' : 'border-white/5 text-stone-500'
                }`}
              >
                <span className="mr-1 tabular-nums">{i + 1}.</span>
                {step.label}
              </li>
            )
          })}
        </ol>
      )}

      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
        <div className="flex min-w-0 flex-col gap-6">
          <section className={`${panel} flex flex-col gap-5 p-5 sm:flex-row`}>
            {data.cover_url ? (
              <img src={data.cover_url} alt="" className="aspect-square w-full shrink-0 rounded-xl object-cover sm:w-40" />
            ) : (
              <span className="grid aspect-square w-full shrink-0 place-items-center rounded-xl bg-[#0a2537] text-stone-500 sm:w-40">
                <Icon name="image" className="text-3xl" />
              </span>
            )}
            <div className="flex min-w-0 flex-1 flex-col">
              <h2 className="text-xl font-bold leading-snug text-stone-50">{data.product_name}</h2>
              <p className="mt-2 text-sm leading-6 text-stone-400">{SERVICE_DESC[data.service_type]}</p>
              <dl className="mt-auto grid grid-cols-1 gap-2 pt-4 sm:grid-cols-2">
                <div className="rounded-lg bg-[#03111c] px-3 py-2">
                  <dt className="text-xs text-stone-400">Reserve bạn đề nghị</dt>
                  <dd className="mt-0.5 text-sm font-semibold text-stone-100">{data.desired_reserve != null ? formatDong(data.desired_reserve) : 'Không đề nghị'}</dd>
                </div>
                <div className="rounded-lg bg-[#03111c] px-3 py-2">
                  <dt className="text-xs text-stone-400">Gửi yêu cầu lúc</dt>
                  <dd className="mt-0.5 text-sm font-semibold text-stone-100">{formatViDateTime(data.created_at)}</dd>
                </div>
              </dl>
              <Link to={`/seller/inventory/${encodeURIComponent(data.product_id)}`} className="mt-3 inline-flex items-center gap-1 self-start text-xs font-semibold text-amber-300 hover:text-amber-200">
                Xem sản phẩm <Icon name="arrow_forward" className="text-sm!" />
              </Link>
            </div>
          </section>

          <section className={`${panel} p-5 sm:p-6`}>
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.1em] text-stone-400">Cấu trúc định giá</p>
                <h2 className="mt-1 text-xl font-bold text-stone-50">Định giá đấu giá đề xuất{shown ? ` (v${shown.version})` : ''}</h2>
              </div>
              {shown && (
                <span className="rounded-lg border border-white/10 bg-[#03111c] px-3 py-1.5 text-right text-xs">
                  <span className="block text-stone-400">Phân tầng giá trị</span>
                  <b className="text-amber-300">{shown.market_value_tier}</b>
                </span>
              )}
            </div>
            {!shown ? (
              <p className="mt-4 text-sm text-stone-400">
                {data.status === 'WITHDRAWN' ? 'Yêu cầu đã được rút trước khi có đề xuất.' : 'Bộ phận đấu giá đang thẩm định giá trị và chuẩn bị đề xuất. Trang tự cập nhật khi có kết quả.'}
              </p>
            ) : (
              <>
                <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <PriceTile label="Giá trị thị trường ước tính" value={shown.assessed_market_value} note="Căn cứ phân tầng phí dịch vụ" />
                  <PriceTile label="Giá khởi điểm" value={shown.starting_price} note="Mức mở phiên để thu hút người đặt giá" tone="cyan" />
                  <PriceTile label="Giá sàn (Reserve)" value={shown.reserve_price} note="Chưa đạt mức này sàn không bán" tone="cyan" badge="Bảo vệ người bán" accent />
                  <PriceTile label="Giá mua ngay (tuỳ chọn)" value={shown.buy_now_price} note="Người mua chốt ngay trước khi phiên mở" />
                </div>
                {shown.note && <p className="mt-4 rounded-lg border border-white/5 bg-[#03111c] p-3 text-sm text-stone-300">“{shown.note}”</p>}

                <div className="mt-5 rounded-xl border border-white/5 bg-[#03111c] p-4">
                  <h3 className="flex items-center gap-2 text-base font-bold text-amber-300">
                    <Icon name="receipt_long" className="text-lg" /> Các khoản phí
                  </h3>
                  <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div className="rounded-lg border border-white/10 bg-[#061b2a] p-4">
                      <p className="flex justify-between gap-2 text-xs font-semibold text-amber-300">
                        1. Phí dịch vụ ký gửi <span className="rounded bg-white/5 px-1.5 text-stone-300">Trả trước</span>
                      </p>
                      <p className="mt-2 text-2xl font-bold text-stone-50">{formatDong(shown.service_fee)}</p>
                      <p className="mt-2 text-xs leading-5 text-stone-400">Theo phân tầng giá trị; thanh toán qua VNPAY sau khi đồng ý báo giá.</p>
                    </div>
                    <div className="rounded-lg border border-white/10 bg-[#061b2a] p-4">
                      <p className="flex justify-between gap-2 text-xs font-semibold text-orange-300">
                        2. Hoa hồng đấu giá <span className="rounded bg-white/5 px-1.5 text-stone-300">Thu sau</span>
                      </p>
                      <p className="mt-2 text-2xl font-bold text-orange-200">
                        {shown.commission_rate != null ? `${(shown.commission_rate * 100).toLocaleString('vi-VN')}% giá gõ búa` : 'Theo biểu phí'}
                      </p>
                      <p className="mt-2 text-xs leading-5 text-stone-400">Chỉ trích khi phiên bán thành công, trừ vào số tiền giải ngân; tách biệt với phí ký gửi.</p>
                    </div>
                  </div>
                  <p className="mt-3 text-[0.6875rem] leading-4 text-stone-500">Mức phí là đề xuất theo phân tầng, chưa phải biểu phí chính thức.</p>
                </div>
              </>
            )}
          </section>

          {history.length > 0 && (
            <section className={`${panel} p-5 sm:p-6`}>
              <h2 className="flex items-center justify-between gap-2 text-lg font-bold text-stone-50">
                <span className="flex items-center gap-2">
                  <Icon name="history" className="text-xl text-amber-300" /> Lịch sử phiên bản báo giá
                </span>
                <span className="text-xs font-normal text-stone-400">{history.length} phiên bản</span>
              </h2>
              <ol className="mt-4 flex flex-col gap-3">
                {history.map((p) => {
                  const live = p.status !== 'SUPERSEDED'
                  return (
                    <li key={p.proposal_id} className={`rounded-xl border p-4 ${live ? 'border-amber-300/30 bg-amber-300/[0.04]' : 'border-white/5 bg-[#03111c]/60 opacity-75'}`}>
                      <p className="flex flex-wrap items-center justify-between gap-2">
                        <span className={`flex items-center gap-2 text-base font-bold ${live ? 'text-amber-300' : 'text-stone-300'}`}>
                          Phiên bản v{p.version}
                          <span className="rounded bg-white/5 px-1.5 py-0.5 text-[11px] font-semibold text-stone-300">
                            {p.status === 'ACCEPTED' ? 'Đã đồng ý' : p.status === 'ACTIVE' ? 'Hiện hành' : 'Lưu trữ'}
                          </span>
                        </span>
                        <span className="font-mono text-xs text-stone-400">{formatViDateTime(p.created_at)}</span>
                      </p>
                      <dl className="mt-3 grid grid-cols-3 gap-2 text-sm">
                        {[
                          ['Khởi điểm', p.starting_price],
                          ['Reserve', p.reserve_price],
                          ['Phí ký gửi', p.service_fee],
                        ].map(([k, v]) => (
                          <div key={k as string}>
                            <dt className="text-xs text-stone-400">{k}</dt>
                            <dd className={`font-semibold ${live && k === 'Reserve' ? 'text-amber-300' : 'text-stone-100'}`}>{formatDong(v as number)}</dd>
                          </div>
                        ))}
                      </dl>
                      {p.note && <p className="mt-2 text-xs leading-5 text-stone-400">{p.note}</p>}
                    </li>
                  )
                })}
              </ol>
            </section>
          )}
        </div>

        <div className="order-first flex min-w-0 flex-col gap-6 lg:sticky lg:top-24 lg:order-none">
          {data.status === 'PROPOSED' && active && (
            <section className={`${panel} flex flex-col gap-3 p-5 sm:p-6`}>
              <p className="text-xs font-semibold uppercase tracking-[0.1em] text-amber-300">Phản hồi báo giá</p>
              <h2 className="text-xl font-bold text-stone-50">Lựa chọn quyết định</h2>
              <p className="text-sm leading-6 text-stone-400">Đồng ý để chuyển sang thanh toán phí dịch vụ ký gửi, hoặc yêu cầu bộ phận đấu giá xem lại giá sàn.</p>
              <button
                type="button"
                onClick={() => void run('accept', () => consignmentService.acceptProposal(data.consignment_id, active.proposal_id), 'Đã đồng ý báo giá. Hãy thanh toán phí dịch vụ để tiếp tục.')}
                disabled={busy !== null}
                className="nx-gold inline-flex min-h-12 items-center justify-center gap-2 px-5"
              >
                {busy === 'accept' ? 'Đang xử lý…' : 'Đồng ý báo giá'} <Icon name="arrow_forward" className="text-lg" />
              </button>
              {revisionOpen ? (
                <form
                  onSubmit={(e) => {
                    e.preventDefault()
                    void run('revision', () => consignmentService.requestRevision(data.consignment_id, active.proposal_id, reason), 'Đã gửi yêu cầu xem lại. Việc này không phát sinh phí.').then(() => {
                      setRevisionOpen(false)
                      setReason('')
                    })
                  }}
                  className="flex flex-col gap-2 rounded-xl border border-white/10 bg-[#03111c] p-3"
                >
                  <label htmlFor="revision-reason" className="text-xs font-bold text-stone-100">
                    Lý do muốn xem lại Reserve
                  </label>
                  <textarea
                    id="revision-reason"
                    rows={3}
                    maxLength={500}
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                    placeholder="Ví dụ: Giá sàn thấp hơn giá giao dịch gần đây của mẫu này…"
                    className="rounded-lg border border-stone-700 bg-[#061b2a] px-3 py-2 text-sm text-stone-100 placeholder:text-stone-500 focus:border-amber-300 focus:outline-none"
                  />
                  <div className="flex justify-end gap-2">
                    <button type="button" onClick={() => setRevisionOpen(false)} className="nx-ghost min-h-9 px-4 text-xs!">
                      Huỷ
                    </button>
                    <button type="submit" disabled={!reason.trim() || busy !== null} className="nx-gold min-h-9 px-4 text-xs!">
                      Gửi yêu cầu xem lại
                    </button>
                  </div>
                </form>
              ) : (
                <button
                  type="button"
                  onClick={() => setRevisionOpen(true)}
                  disabled={busy !== null}
                  className="flex min-h-11 items-center justify-between gap-2 rounded-lg border border-white/10 bg-[#0a2537] px-4 text-sm font-semibold text-stone-100 hover:border-amber-300/40"
                >
                  <span className="flex items-center gap-2">
                    <Icon name="tune" className="text-lg" /> Yêu cầu xem lại Reserve
                  </span>
                  <Icon name="chevron_right" className="text-lg" />
                </button>
              )}
              <p className="flex items-center gap-1.5 text-xs text-stone-400">
                <Icon name="check_circle" className="text-sm!" /> Không phát sinh phí khi yêu cầu xem lại giá sàn
              </p>
            </section>
          )}

          {data.status === 'ACCEPTED' && accepted && (
            <section className={`${panel} flex flex-col gap-4 p-5 sm:p-6`}>
              <p className="text-xs font-semibold uppercase tracking-[0.1em] text-amber-300">Thanh toán phí dịch vụ</p>
              <dl className="space-y-2 rounded-xl border border-white/5 bg-[#03111c] p-4 text-sm">
                <div className="flex justify-between gap-3">
                  <dt className="text-stone-400">Khoản mục</dt>
                  <dd className="text-right font-semibold text-stone-100">Phí dịch vụ ký gửi · {accepted.market_value_tier}</dd>
                </div>
                <div className="flex items-baseline justify-between gap-3 border-t border-white/5 pt-2">
                  <dt className="text-stone-300">Tổng thanh toán</dt>
                  <dd className="text-xl font-bold text-amber-300">{formatDong(accepted.service_fee)}</dd>
                </div>
              </dl>
              <p className="flex items-start gap-2 text-xs leading-5 text-stone-400">
                <Icon name={data.service_type === 'PREMIUM' ? 'local_shipping' : 'event'} className="text-base!" />
                {data.service_type === 'PREMIUM'
                  ? 'Sau khi VNPAY xác nhận, hệ thống tạo đơn gửi hàng về kho BLUEMOON. Bạn chưa cần gửi hàng trước khi trả phí.'
                  : 'Sau khi VNPAY xác nhận, bộ phận đấu giá hoàn thiện thông tin và lên lịch phiên.'}
              </p>
              <button type="button" onClick={payFee} disabled={busy !== null} className="nx-gold inline-flex min-h-12 items-center justify-center gap-2 px-5">
                <Icon name="lock" className="text-lg" />
                {busy === 'fee' ? 'Đang chuyển tới VNPAY…' : `Thanh toán qua VNPAY (${formatDong(accepted.service_fee)})`}
              </button>
              <p className="text-center text-xs text-stone-500">Hỗ trợ VNPAY-QR, thẻ ATM nội địa và thẻ quốc tế.</p>
            </section>
          )}

          {data.status === 'REVISION_REQUESTED' && (
            <section className={`${panel} p-5`}>
              <h2 className="flex items-center gap-2 text-base font-bold text-stone-50">
                <Icon name="hourglass_top" className="text-lg text-amber-300" /> Đang chờ xem lại
              </h2>
              <p className="mt-2 text-sm text-stone-300">Bạn đã yêu cầu xem lại: “{data.revision_reason}”. Bộ phận đấu giá sẽ gửi phiên bản đề xuất mới.</p>
            </section>
          )}

          {data.inbound && (
            <section className={`${panel} p-5`}>
              <h2 className="flex items-center gap-2 text-base font-bold text-stone-50">
                <Icon name="local_shipping" className="text-lg text-amber-300" /> Đơn gửi hàng về kho
              </h2>
              <dl className="mt-3">
                <Row label="Mã vận đơn">{data.inbound.tracking_code}</Row>
                <Row label="Trạng thái">
                  {data.inbound.status === 'RECEIVED'
                    ? `Kho đã nhận${data.inbound.received_at ? ` lúc ${formatViDateTime(data.inbound.received_at)}` : ''}`
                    : data.inbound.status === 'DISCREPANCY'
                      ? 'Có sai khác khi nhận'
                      : data.inbound.status === 'IN_TRANSIT'
                        ? 'Đang vận chuyển'
                        : 'Chờ bạn gửi hàng'}
                </Row>
              </dl>
              {data.inbound.status !== 'RECEIVED' && <p className="mt-2 text-xs text-stone-500">Hàng chỉ được ghi nhận vào kho khi bộ phận vận hành xác nhận đã nhận thực tế.</p>}
              {data.inbound.discrepancy_report && <p className="mt-2 text-xs text-red-300">{data.inbound.discrepancy_report}</p>}
              <Link to={`/seller/consignments/${encodeURIComponent(data.consignment_id)}/inbound`} className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-amber-300 hover:text-amber-200">
                Theo dõi hành trình gửi kho <Icon name="arrow_forward" className="text-sm!" />
              </Link>
            </section>
          )}

          {data.relist_request && (
            <section className={`${panel} p-5`}>
              <h2 className="flex items-center gap-2 text-base font-bold text-stone-50">
                <Icon name="published_with_changes" className="text-lg text-amber-300" /> Yêu cầu đấu giá lại
              </h2>
              <dl className="mt-3">
                <Row label="Gửi lúc">{formatViDateTime(data.relist_request.submitted_at)}</Row>
                <Row label="Giá sàn đề nghị" strong>
                  {formatDong(data.relist_request.reserve_price)}
                </Row>
              </dl>
              {data.relist_request.note && <p className="mt-2 text-xs text-stone-400">“{data.relist_request.note}”</p>}
              <p className="mt-2 text-xs text-stone-500">Bộ phận đấu giá đang thẩm định và xếp lịch; không thu thêm phí ký gửi.</p>
            </section>
          )}

          {data.status === 'SCHEDULED' && (
            <section className={`${panel} p-5`}>
              <h2 className="flex items-center gap-2 text-base font-bold text-stone-50">
                <Icon name="gavel" className="text-lg text-amber-300" /> Phiên đấu giá
              </h2>
              <p className="mt-2 text-sm text-stone-300">Đã lên lịch{data.auction_start_at ? `, mở lúc ${formatViDateTime(data.auction_start_at)}` : ''}.</p>
              {data.auction_id && (
                <Link to={`/seller/auction/${encodeURIComponent(data.auction_id)}`} className="nx-ghost mt-3 inline-flex min-h-9 items-center px-4 text-xs!">
                  Xem phiên
                </Link>
              )}
            </section>
          )}

          {data.status === 'UNSOLD' && (
            <section className={`${panel} p-5`}>
              <h2 className="text-base font-bold text-stone-50">Đấu giá lại</h2>
              <p className="mt-2 text-sm text-stone-300">Phiên không đạt giá sàn. Bạn có thể đăng ký đấu giá lại cùng vật phẩm mà không trả thêm phí ký gửi.</p>
              <Link to={`/seller/consignments/${encodeURIComponent(data.consignment_id)}/relist`} className="nx-gold mt-3 inline-flex min-h-10 items-center gap-2 px-5">
                Đăng ký đấu giá lại <Icon name="arrow_forward" className="text-lg" />
              </Link>
            </section>
          )}

          {canWithdraw && (
            <section className={`${panel} flex flex-col gap-2 p-5`}>
              <button
                type="button"
                onClick={() => void run('withdraw', () => consignmentService.withdrawConsignment(data.consignment_id), 'Đã rút yêu cầu ký gửi.')}
                disabled={busy !== null}
                className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border border-red-400/40 bg-red-900/30 px-4 text-sm font-semibold text-red-300 transition hover:bg-red-900/50 disabled:opacity-50"
              >
                <Icon name="cancel" className="text-lg" /> Rút yêu cầu ký gửi
              </button>
              <p className="text-xs leading-5 text-stone-500">Rút được khi chưa trả phí dịch vụ. Sau khi trả phí, chính sách hoàn phí đang chờ chốt.</p>
            </section>
          )}
          {data.fee_paid_at && (
            <p className="text-xs text-stone-500">Đã trả phí dịch vụ lúc {formatViDateTime(data.fee_paid_at)}.</p>
          )}
        </div>
      </div>
    </Shell>
  )
}

const panel = 'rounded-2xl border border-white/5 bg-[#061b2a]'

function PriceTile({ label, value, note, tone, badge, accent }: { label: string; value: number | null; note: string; tone?: 'cyan'; badge?: string; accent?: boolean }) {
  return (
    <div className={`rounded-xl border border-white/5 bg-[#03111c] p-4 ${accent ? 'border-l-2 border-l-amber-300' : ''}`}>
      <p className="flex items-center justify-between gap-2 text-xs text-stone-300">
        {label}
        {badge && <span className="rounded border border-amber-300/40 px-1.5 py-0.5 text-[10px] font-semibold text-amber-300">{badge}</span>}
      </p>
      <p className={`mt-1.5 text-2xl font-bold tabular-nums ${tone === 'cyan' ? 'text-amber-300' : 'text-stone-50'}`}>{value != null ? formatDong(value) : 'Không áp dụng'}</p>
      <p className="mt-1 text-xs text-stone-500">{note}</p>
    </div>
  )
}

function Deadline({ until }: { until: string }) {
  const now = useNow(1000)
  const left = Math.max(0, Date.parse(until) - now)
  const s = Math.floor(left / 1000)
  const text = `${String(Math.floor(s / 3600)).padStart(2, '0')}:${String(Math.floor((s % 3600) / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`
  return (
    <div className="flex shrink-0 items-center gap-4 rounded-xl border border-white/10 bg-[#03111c] p-4">
      <div>
        <p className="text-xs font-semibold uppercase tracking-[0.1em] text-stone-300">Thời hạn phản hồi</p>
        <p className={`mt-1 font-mono text-3xl font-bold tabular-nums ${left < 6 * 3_600_000 ? 'text-red-300' : 'text-amber-300'}`}>{left ? text : 'Đã hết hạn'}</p>
        <p className="text-xs text-stone-400">Hạn {formatViDateTime(until)}</p>
      </div>
      <span aria-hidden className="grid size-11 place-items-center rounded-lg bg-amber-300/10 text-amber-300">
        <Icon name="hourglass_top" className="text-2xl" />
      </span>
    </div>
  )
}

function Shell({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-screen">
      <Navbar />
      <main className="mx-auto flex w-full max-w-[1280px] flex-col gap-6 px-4 py-10 sm:px-8 lg:px-16">
        <Link to="/seller/consignments" className="inline-flex items-center gap-1.5 self-start text-xs font-medium text-stone-400 transition hover:text-amber-300">
          <Icon name="arrow_back" className="text-sm!" /> Yêu cầu ký gửi
        </Link>
        {children}
      </main>
      <Footer />
    </div>
  )
}
