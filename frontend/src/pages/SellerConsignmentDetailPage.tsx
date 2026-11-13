import { useCallback, useEffect, useState } from 'react'
import type { ReactNode } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'
import { Icon } from '../components/common/Icon'
import { Footer } from '../components/layout/Footer'
import { Navbar } from '../components/layout/Navbar'
import { CONSIGNMENT_STATUS, SERVICE_DESC, SERVICE_LABEL } from '../components/seller-product/consignmentLabels'
import { chipMuted, reviewCard, reviewCardTitle, reviewTile } from '../components/staff/reviewStyles'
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

  return (
    <Shell>
      <header className="flex flex-col gap-2">
        <h1 className="bm-ui-title text-2xl text-stone-50 sm:text-[1.75rem]">{data.product_name}</h1>
        <div className="flex flex-wrap gap-1.5">
          <span className={chipMuted}>{SERVICE_LABEL[data.service_type]}</span>
          <span className={CONSIGNMENT_STATUS[data.status].cls}>{CONSIGNMENT_STATUS[data.status].label}</span>
        </div>
        <p className="text-xs text-stone-500">{SERVICE_DESC[data.service_type]}</p>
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

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
        <section className={reviewCard}>
          <h2 className={reviewCardTitle}>Đề xuất của bộ phận đấu giá</h2>
          {!shown ? (
            <p className="mt-3 text-sm text-stone-400">
              {data.status === 'WITHDRAWN' ? 'Yêu cầu đã được rút trước khi có đề xuất.' : 'Bộ phận đấu giá đang thẩm định giá trị và chuẩn bị đề xuất. Trang tự cập nhật khi có kết quả.'}
            </p>
          ) : (
            <>
              <p className="mt-1 text-xs text-stone-500">
                Phiên bản {shown.version} · {formatViDateTime(shown.created_at)}
              </p>
              <dl className="mt-3">
                <Row label="Giá trị thị trường đã thẩm định">{formatDong(shown.assessed_market_value)}</Row>
                <Row label="Phân tầng">{shown.market_value_tier}</Row>
                <Row label="Giá khởi điểm">{formatDong(shown.starting_price)}</Row>
                <Row label="Giá sàn (Reserve)">{formatDong(shown.reserve_price)}</Row>
                <Row label="Giá Mua ngay">{shown.buy_now_price != null ? formatDong(shown.buy_now_price) : 'Không áp dụng'}</Row>
                <div className="mt-2 border-t border-white/5 pt-2">
                  <Row label="Phí dịch vụ ký gửi" strong>
                    {formatDong(shown.service_fee)}
                  </Row>
                </div>
              </dl>
              <p className="mt-2 text-[0.6875rem] leading-4 text-stone-500">
                Mức phí đề xuất theo phân tầng giá trị, chưa phải biểu phí chính thức. Phí này tách biệt với hoa hồng khi bán thành công.
              </p>
              {shown.note && <p className={`mt-3 p-3 text-xs text-stone-300 ${reviewTile}`}>{shown.note}</p>}
            </>
          )}

          {data.status === 'PROPOSED' && active && (
            <div className="mt-5 flex flex-col gap-3 border-t border-white/5 pt-5">
              {revisionOpen ? (
                <form
                  onSubmit={(e) => {
                    e.preventDefault()
                    void run('revision', () => consignmentService.requestRevision(data.consignment_id, active.proposal_id, reason), 'Đã gửi yêu cầu xem lại. Việc này không phát sinh phí.').then(() => {
                      setRevisionOpen(false)
                      setReason('')
                    })
                  }}
                  className="flex flex-col gap-2"
                >
                  <label htmlFor="revision-reason" className="text-xs font-bold text-stone-100">Lý do muốn xem lại Reserve</label>
                  <textarea
                    id="revision-reason"
                    rows={3}
                    maxLength={500}
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                    className="rounded-lg border border-stone-700 bg-[#03111c] px-3 py-2 text-sm text-stone-100 focus:border-amber-300 focus:outline-none"
                  />
                  <div className="flex justify-end gap-2">
                    <button type="button" onClick={() => setRevisionOpen(false)} className="nx-ghost min-h-9 px-4 text-xs!">Huỷ</button>
                    <button type="submit" disabled={!reason.trim() || busy !== null} className="nx-gold min-h-9 px-4 text-xs!">Gửi yêu cầu xem lại</button>
                  </div>
                </form>
              ) : (
                <div className="flex flex-wrap justify-end gap-2">
                  <button type="button" onClick={() => setRevisionOpen(true)} disabled={busy !== null} className="nx-ghost min-h-10 px-4">
                    Yêu cầu xem lại Reserve
                  </button>
                  <button
                    type="button"
                    onClick={() => void run('accept', () => consignmentService.acceptProposal(data.consignment_id, active.proposal_id), 'Đã đồng ý đề xuất. Hãy thanh toán phí dịch vụ để tiếp tục.')}
                    disabled={busy !== null}
                    className="nx-gold min-h-10 px-5"
                  >
                    {busy === 'accept' ? 'Đang xử lý…' : 'Đồng ý đề xuất'}
                  </button>
                </div>
              )}
            </div>
          )}

          {data.status === 'ACCEPTED' && accepted && (
            <div className="mt-5 flex flex-col gap-2 border-t border-white/5 pt-5">
              <p className="text-xs text-stone-400">
                {data.service_type === 'PREMIUM'
                  ? 'Sau khi thanh toán, hệ thống tạo đơn gửi hàng về kho Luna Cyana. Bạn chưa cần gửi hàng trước khi trả phí.'
                  : 'Sau khi thanh toán, bộ phận đấu giá hoàn thiện thông tin và lên lịch phiên.'}
              </p>
              <button
                type="button"
                onClick={() =>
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
                }
                disabled={busy !== null}
                className="nx-gold min-h-11 px-5"
              >
                {busy === 'fee' ? 'Đang chuyển tới VNPAY…' : `Thanh toán phí ${formatDong(accepted.service_fee)} qua VNPAY`}
              </button>
            </div>
          )}

          {data.status === 'REVISION_REQUESTED' && (
            <p className="mt-4 rounded-lg border border-white/5 bg-[#03111c]/70 p-3 text-xs text-stone-300">
              Bạn đã yêu cầu xem lại: “{data.revision_reason}”. Bộ phận đấu giá sẽ gửi phiên bản đề xuất mới.
            </p>
          )}
        </section>

        <div className="flex flex-col gap-6">
          {data.inbound && (
            <section className={reviewCard}>
              <h2 className={reviewCardTitle}>Đơn gửi hàng về kho</h2>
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
              {data.inbound.status !== 'RECEIVED' && (
                <p className="mt-2 text-xs text-stone-500">Hàng chỉ được ghi nhận vào kho khi bộ phận vận hành xác nhận đã nhận thực tế.</p>
              )}
              {data.inbound.discrepancy_report && <p className="mt-2 text-xs text-red-300">{data.inbound.discrepancy_report}</p>}
            </section>
          )}

          {data.status === 'SCHEDULED' && (
            <section className={reviewCard}>
              <h2 className={reviewCardTitle}>Phiên đấu giá</h2>
              <p className="mt-2 text-sm text-stone-300">
                Đã lên lịch{data.auction_start_at ? `, mở lúc ${formatViDateTime(data.auction_start_at)}` : ''}.
              </p>
              {data.auction_id && (
                <Link to={`/seller/auction/${encodeURIComponent(data.auction_id)}`} className="nx-ghost mt-3 inline-flex min-h-9 items-center px-4 text-xs!">
                  Xem phiên
                </Link>
              )}
            </section>
          )}

          {data.status === 'UNSOLD' && (
            <section className={reviewCard}>
              <h2 className={reviewCardTitle}>Đấu giá lại</h2>
              <p className="mt-2 text-sm text-stone-300">Phiên không đạt giá sàn. Bạn có thể đăng ký đấu giá lại cùng vật phẩm mà không trả thêm phí ký gửi.</p>
              <button
                type="button"
                onClick={() => void run('relist', () => consignmentService.requestRelist(data.consignment_id), 'Đã gửi yêu cầu đấu giá lại.')}
                disabled={busy !== null}
                className="nx-gold mt-3 min-h-10 px-5"
              >
                Đăng ký đấu giá lại
              </button>
            </section>
          )}

          <section className={reviewCard}>
            <h2 className={reviewCardTitle}>Thông tin yêu cầu</h2>
            <dl className="mt-3">
              <Row label="Gửi lúc">{formatViDateTime(data.created_at)}</Row>
              <Row label="Reserve mong muốn">{data.desired_reserve != null ? formatDong(data.desired_reserve) : 'Không đề nghị'}</Row>
              {data.fee_paid_at && <Row label="Trả phí lúc">{formatViDateTime(data.fee_paid_at)}</Row>}
            </dl>
            <div className="mt-4 flex flex-wrap gap-2">
              <Link to={`/seller/inventory/${encodeURIComponent(data.product_id)}`} className="nx-ghost inline-flex min-h-9 items-center px-4 text-xs!">
                Xem sản phẩm
              </Link>
              {canWithdraw && (
                <button
                  type="button"
                  onClick={() => void run('withdraw', () => consignmentService.withdrawConsignment(data.consignment_id), 'Đã rút yêu cầu ký gửi.')}
                  disabled={busy !== null}
                  className="min-h-9 rounded-lg border border-red-400/60 px-4 text-xs font-bold text-red-400 transition hover:bg-red-400/10"
                >
                  Rút yêu cầu
                </button>
              )}
            </div>
            {data.fee_paid_at && data.status !== 'SCHEDULED' && (
              <p className="mt-3 text-[0.6875rem] text-stone-500">Đã trả phí nên chưa thể rút yêu cầu; chính sách hoàn phí đang chờ chốt.</p>
            )}
          </section>
        </div>
      </div>
    </Shell>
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
