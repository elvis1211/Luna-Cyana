import { useCallback, useEffect, useState } from 'react'
import type { ReactNode } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'
import { SellerLayout } from '../../components/seller/SellerLayout'
import { Banner, Pill } from '../../components/buyer/BuyerUi'
import { btnGhost, btnPrimary, inputCls, relativeDay } from '../../components/buyer/buyerStyles'
import { newKey } from '../../components/buyer/room/roomUtils'
import { FallbackImg } from '../../components/guest/LunaCards'
import { EmptyBlock } from '../../components/guest/LunaUi'
import { money } from '../../components/guest/lunaFormat'
import { Icon } from '../../components/common/Icon'
import { ConsignmentStepper, Deadline, PriceTile } from '../../components/seller/consignment/ConsignmentParts'
import { consignmentHref } from '../../components/seller/dashboard/dashboardData'
import { CONSIGNMENT_STATUS, SERVICE_DESC, SERVICE_LABEL } from '../../components/seller-product/consignmentLabels'
import { getErrorMessage } from '../../services/apiError'
import { consignmentService } from '../../services/consignmentService'
import { accountV08Service } from '../../services/accountV08Service'
import { notifyWalletChanged } from '../../components/buyer/buyerShell'
import type { ConsignmentDetail, ConsignmentProposal, ConsignmentReturnStatus } from '../../types/consignment'

const RETURN_TITLE: Record<ConsignmentReturnStatus, string> = {
  PENDING: 'Kho đang chuẩn bị trả hàng về bạn',
  HANDED_OVER: 'Hàng đã giao cho GHN, đang trên đường về bạn',
  DELIVERED: 'GHN đã giao hàng tới bạn, hãy xác nhận đã nhận',
  RECEIVED: 'Bạn đã nhận lại hàng',
}

/** Chi tiết hồ sơ ký gửi (Chi_tiết_kí_gửi_seller.html) */
const PREMIUM_CHECK_TITLE = {
  MATCH: 'Hàng khớp hồ sơ, chờ xếp lịch phiên',
  ADJUST: 'Bộ phận đấu giá gửi báo giá điều chỉnh sau khi kiểm tra hàng',
  WITHDRAW: 'Bộ phận đấu giá rút ký gửi sau khi kiểm tra: hoàn 80% phí, hàng được trả về',
  REJECT: 'Hàng bị từ chối sau khi kiểm tra: không hoàn phí, hàng được trả về',
} as const

export function SellerConsignmentDetailPage() {
  const { consignmentId = '' } = useParams()
  return (
    <SellerLayout title="Hồ sơ ký gửi">
      <ConsignmentView key={consignmentId} consignmentId={consignmentId} />
    </SellerLayout>
  )
}

function Card({ step, icon, title, badge, children, tone }: { step?: number; icon: string; title: string; badge?: ReactNode; children: ReactNode; tone?: 'alert' }) {
  return (
    <section className={`rounded-luna border p-5 sm:p-6 ${tone === 'alert' ? 'border-luna-danger/40 bg-luna-danger-fill/30' : 'border-luna-line bg-luna-elevated/50'}`}>
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <h2 className="flex items-center gap-3 text-base font-semibold text-luna-text">
          <span className={`relative grid size-9 shrink-0 place-items-center rounded-full ${tone === 'alert' ? 'bg-luna-danger/15 text-luna-danger' : 'bg-luna-primary/15 text-luna-primary'}`}>
            <Icon name={icon} className="text-lg" />
            {step != null && <span className="luna-num absolute -right-1 -top-1 grid size-4 place-items-center rounded-full bg-luna-primary text-[9px] font-bold text-luna-on-primary">{step}</span>}
          </span>
          {title}
        </h2>
        {badge}
      </div>
      {children}
    </section>
  )
}

function Line({ label, children, strong }: { label: string; children: ReactNode; strong?: boolean }) {
  return (
    <div className="flex items-start justify-between gap-4 py-2 text-sm">
      <dt className="text-luna-body">{label}</dt>
      <dd className={`text-right ${strong ? 'luna-num text-lg font-bold text-luna-primary' : 'font-medium text-luna-text'}`}>{children}</dd>
    </div>
  )
}

const INBOUND_TEXT = { CREATED: 'Chờ bạn gửi hàng', IN_TRANSIT: 'Đang vận chuyển', ARRIVED: 'GHN đã giao tới kho', RECEIVED: 'Kho đã nhận', DISCREPANCY: 'Có sai khác khi nhận' } as const

function ConsignmentView({ consignmentId }: { consignmentId: string }) {
  const location = useLocation()
  const navigate = useNavigate()
  const [data, setData] = useState<ConsignmentDetail | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [revisionOpen, setRevisionOpen] = useState(false)
  const [reason, setReason] = useState('')
  const [confirmWithdraw, setConfirmWithdraw] = useState(false)
  const [confirmRelistWithdraw, setConfirmRelistWithdraw] = useState(false)
  const [feeKey, setFeeKey] = useState(newKey)
  const [notice, setNotice] = useState<string | null>(() => (location.state as { notice?: string } | null)?.notice ?? null)

  useEffect(() => {
    if ((location.state as { notice?: string } | null)?.notice) navigate(location.pathname, { replace: true, state: null })
  }, [location, navigate])

  const load = useCallback(() => {
    consignmentService.getConsignment(consignmentId).then(setData, (cause) => setLoadError(getErrorMessage(cause)))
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
      return true
    } catch (cause) {
      setError(getErrorMessage(cause))
      load()
      return false
    } finally {
      setBusy(null)
    }
  }

  if (loadError && !data) {
    return (
      <EmptyBlock icon="cloud_off" title="Không tải được hồ sơ ký gửi" text={loadError}>
        <Link to="/seller/consignments" className={btnPrimary}>Về danh sách ký gửi</Link>
      </EmptyBlock>
    )
  }
  if (!data) return <div className="h-96 rounded-luna bg-luna-elevated/50 motion-safe:animate-pulse" aria-busy="true" />

  const active: ConsignmentProposal | undefined = data.proposals.find((p) => p.status === 'ACTIVE')
  const accepted = data.proposals.find((p) => p.status === 'ACCEPTED')
  const shown = active ?? accepted ?? data.proposals[data.proposals.length - 1]
  const history = [...data.proposals].sort((a, b) => b.version - a.version)
  const deadline = data.status === 'PROPOSED' && active?.respond_by ? active.respond_by : null
  const policy = data.withdraw_policy
  const canWithdraw = policy ? policy.allowed : !data.fee_paid_at && data.status !== 'WITHDRAWN'
  // Online đã trả phí, chưa xếp lịch: rút thì giữ một phần phí (backend trả tỷ lệ và số tiền)
  const paidWithdraw = policy?.after_fee_paid ? policy : null
  const retainPct = Math.round((policy?.retain_rate ?? 0) * 100)
  const st = CONSIGNMENT_STATUS[data.status]
  const premium = data.service_type === 'PREMIUM'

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
    <div className="flex flex-col gap-6">
      <nav aria-label="Vị trí" className="flex flex-wrap items-center gap-1 text-[11px] font-semibold uppercase tracking-[0.2em] text-luna-primary">
        <Link to="/seller/dashboard" className="hover:underline">Kênh người bán</Link>
        <Icon name="chevron_right" className="text-sm text-luna-muted" />
        <Link to="/seller/consignments" className="hover:underline">Ký gửi đấu giá</Link>
        <Icon name="chevron_right" className="text-sm text-luna-muted" />
        <span>{data.consignment_id}</span>
      </nav>

      {/* Hero */}
      <section className="relative flex flex-col gap-5 overflow-hidden rounded-luna border border-luna-line bg-gradient-to-br from-luna-elevated/80 via-luna-card to-luna-surface p-5 sm:p-6 lg:flex-row lg:items-center lg:justify-between">
        <div className="pointer-events-none absolute -right-20 -top-24 size-72 rounded-full bg-luna-primary/10 blur-3xl" aria-hidden="true" />
        <div className="relative flex min-w-0 flex-col gap-4 sm:flex-row sm:items-center sm:gap-5">
          <div className="size-24 shrink-0 overflow-hidden rounded-luna-sm bg-luna-elevated sm:size-28"><FallbackImg src={data.cover_url} categoryName="" alt="" /></div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="luna-num rounded-full bg-luna-elevated px-2.5 py-1 text-[11px] font-semibold text-luna-text">{data.consignment_id}</span>
              <Pill tone="cyan" icon={premium ? 'star' : 'public'}>{premium ? 'Premium · gửi kho Luna Cyana' : 'Online · bạn tự giữ hàng'}</Pill>
              <Pill tone={st.tone}>{st.label}</Pill>
            </div>
            <h1 className="mt-2 line-clamp-2 text-2xl font-semibold text-luna-text sm:text-3xl">{data.product_name}</h1>
            <p className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-xs text-luna-body">
              <span>Gửi yêu cầu {relativeDay(data.created_at, true)}</span>
              <span>Giá sàn bạn mong muốn: <span className="luna-num text-luna-text">{data.desired_reserve != null ? money(data.desired_reserve) : 'Không đề nghị'}</span></span>
            </p>
            <Link to={`/seller/inventory/${encodeURIComponent(data.product_id)}`} className="mt-2 inline-flex items-center gap-1 text-sm text-luna-primary hover:underline"><Icon name="visibility" className="text-base" />Xem hồ sơ sản phẩm</Link>
          </div>
        </div>
        {deadline && <div className="relative"><Deadline until={deadline} /></div>}
      </section>

      {notice && <Banner tone="ok" icon="check_circle" action={<button type="button" onClick={() => setNotice(null)} className={btnGhost}>Đóng</button>}>{notice}</Banner>}
      {error && <Banner tone="alert" icon="error">{error}</Banner>}

      {data.status === 'REJECTED' ? (
        <Banner tone="alert" icon="cancel" title="Bộ phận đấu giá không nhận ký gửi">{data.reject_reason || 'Hồ sơ không đạt điều kiện ký gửi.'} Sản phẩm vẫn nằm trong kho ký gửi của bạn.</Banner>
      ) : data.status !== 'WITHDRAWN' ? <ConsignmentStepper c={data} /> : <Banner tone="info" icon="block" title="Hồ sơ đã được rút">Yêu cầu ký gửi này đã dừng. Sản phẩm vẫn nằm trong kho ký gửi của bạn.{data.fee_refund_amount != null && ` Đã hoàn ${money(data.fee_refund_amount)} vào ví, giữ lại ${money(data.fee_retained_amount ?? 0)} phí dịch vụ.`}</Banner>}
      {data.premium_check && (
        <Banner tone={data.premium_check.decision === 'MATCH' ? 'ok' : data.premium_check.decision === 'REJECT' ? 'alert' : 'warn'} icon="fact_check"
          title={PREMIUM_CHECK_TITLE[data.premium_check.decision]}>
          {data.premium_check.note ?? ''}{data.premium_check.decision === 'ADJUST' ? ' Xem báo giá điều chỉnh bên dưới; đồng ý lại không phải trả phí lần hai.' : ''}
        </Banner>
      )}
      {data.return_shipment && (
        <Banner
          tone={data.return_shipment.status === 'RECEIVED' ? 'ok' : 'info'}
          icon="keyboard_return"
          title={RETURN_TITLE[data.return_shipment.status]}
          action={<Link to={`${consignmentHref(data.consignment_id)}/return`} className={btnGhost}><Icon name="local_shipping" className="text-base" />Theo dõi trả hàng</Link>}
        >
          {data.return_shipment.shipping_paid_by === 'SELLER' ? 'Bạn chịu phí ship trả hàng.' : 'Luna Cyana chịu phí ship trả hàng.'}
          {data.return_shipment.tracking_code ? ` Mã vận đơn: ${data.return_shipment.tracking_code}.` : ''}
        </Banner>
      )}

      {/* Đề xuất */}
      <section className="rounded-luna border border-luna-primary/30 bg-luna-elevated/50 p-5 shadow-[0_12px_32px_-8px_rgb(1_10_17/0.65)] sm:p-6">
        <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <span className="grid size-11 shrink-0 place-items-center rounded-full bg-luna-primary/15 text-luna-primary"><Icon name="gavel" className="text-2xl" /></span>
            <div>
              <h2 className="text-lg font-semibold text-luna-text">Đề xuất của bộ phận đấu giá Luna Cyana</h2>
              <p className="text-sm text-luna-body">{shown ? `Phiên bản ${shown.version} · ${relativeDay(shown.created_at, true)}` : SERVICE_DESC[data.service_type]}</p>
            </div>
          </div>
          {shown && <Pill tone="mute" icon="sell">Phân tầng: {shown.market_value_tier}</Pill>}
        </div>

        {!shown ? (
          <p className="flex items-center gap-2 rounded-luna-sm border border-luna-line bg-luna-surface/50 p-4 text-sm text-luna-body">
            <Icon name="hourglass_top" className="text-lg text-luna-primary-soft" />
            {data.status === 'WITHDRAWN' ? 'Yêu cầu đã được rút trước khi có đề xuất.' : 'Bộ phận đấu giá đang thẩm định và chuẩn bị đề xuất. Trang tự cập nhật khi có kết quả.'}
          </p>
        ) : (
          <>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              <PriceTile icon="query_stats" label="Giá thị trường ước tính" value={shown.assessed_market_value} note="Căn cứ tính phí ký gửi: dưới 5 triệu, 5 đến dưới 20 triệu, từ 20 triệu." />
              <PriceTile icon="flag" label="Giá khởi điểm" value={shown.starting_price} note="Tối thiểu 100.000 đ. Cọc của người mua bằng 10% mức này." />
              {data.relist_request ? (
                <PriceTile icon="lock" label="Giá sàn bảo lưu (đấu giá lại)" value={data.relist_request.reserve_price} note={`Theo yêu cầu đấu giá lại của bạn; báo giá gốc là ${money(shown.reserve_price)}. Không công khai.`} accent />
              ) : (
                <PriceTile icon="lock" label="Giá sàn bảo lưu" value={shown.reserve_price} note="Bắt buộc, không công khai. Giá cao nhất chưa đạt mức này thì phiên không bán." accent />
              )}
              <PriceTile icon="shopping_cart_checkout" label="Giá Mua ngay" value={shown.buy_now_price} note="Tùy chọn, cao hơn giá sàn bảo lưu. Người mua bấm Mua ngay là phiên kết thúc ngay." />
              <PriceTile icon="receipt_long" label="Phí dịch vụ ký gửi" value={shown.service_fee} note="Trả toàn bộ sau khi bạn đồng ý; phiên chỉ được xếp lịch sau khi trả phí." />
              <PriceTile icon="percent" label="Hoa hồng khi bán được" valueText={shown.commission_rate != null ? `${(shown.commission_rate * 100).toLocaleString('vi-VN')}% giá gõ búa` : '6% giá chốt'} note="Chỉ thu khi phiên bán được; hoàn 100% nếu người mua trả hàng thành công." />
            </div>
            {shown.note && <p className="mt-4 rounded-luna-sm border border-luna-line bg-luna-surface/50 p-4 text-sm italic leading-relaxed text-luna-body">“{shown.note}”</p>}

            {data.status === 'PROPOSED' && active && (
              <div className="mt-5 flex flex-col gap-3 border-t border-luna-line pt-5">
                <div className="flex flex-col gap-2 sm:flex-row">
                  <button
                    type="button"
                    disabled={busy !== null}
                    onClick={() => void run('accept', () => consignmentService.acceptProposal(data.consignment_id, active.proposal_id), 'Đã đồng ý đề xuất. Hãy thanh toán phí dịch vụ để tiếp tục.')}
                    className={`${btnPrimary} flex-1 justify-center !py-3`}
                  >
                    <Icon name="check_circle" className="text-lg" />{busy === 'accept' ? 'Đang xử lý…' : 'Đồng ý'}
                  </button>
                  <button type="button" disabled={busy !== null} aria-expanded={revisionOpen} onClick={() => setRevisionOpen((v) => !v)} className={`${btnGhost} flex-1 justify-center !py-3`}>
                    <Icon name="tune" className="text-lg" />Xem xét lại giá sàn bảo lưu
                  </button>
                  {/* Lựa chọn thứ ba của Seller khi nhận báo giá (Đặc tả v0.8, mục 5.1); dùng chung hộp xác nhận rút ở cột bên */}
                  <button type="button" disabled={busy !== null} onClick={() => { setConfirmWithdraw(true); document.getElementById('consignment-withdraw')?.scrollIntoView({ behavior: 'smooth', block: 'center' }) }} className="inline-flex flex-1 items-center justify-center gap-2 rounded-full border border-luna-danger/40 px-5 py-3 text-xs font-bold uppercase tracking-wider text-luna-danger transition-colors hover:bg-luna-danger/10 disabled:opacity-40">
                    <Icon name="close" className="text-lg" />Rút sản phẩm
                  </button>
                </div>
                <p className="text-xs leading-relaxed text-luna-body">Yêu cầu xem xét lại tạo báo giá mới, báo giá này hết hiệu lực. Phiên chỉ được xếp lịch sau khi bạn đồng ý và trả phí ký gửi.</p>
                {revisionOpen && (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault()
                      void run('revision', () => consignmentService.requestRevision(data.consignment_id, active.proposal_id, reason), 'Đã gửi yêu cầu xem lại. Việc này không phát sinh phí.').then((ok) => {
                        if (ok) { setRevisionOpen(false); setReason('') }
                      })
                    }}
                    className="flex flex-col gap-3 rounded-luna-sm border border-luna-line bg-luna-surface/50 p-4"
                  >
                    <div>
                      <h3 className="text-sm font-semibold text-luna-text">Lý do muốn xem lại giá sàn</h3>
                      <p className="text-xs text-luna-body">Không phát sinh chi phí. Mức hiện tại: <span className="luna-num text-luna-text">{money(active.reserve_price)}</span></p>
                    </div>
                    <textarea rows={3} maxLength={500} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Ví dụ: Giá sàn thấp hơn giá giao dịch gần đây của mẫu này, tôi mong muốn khoảng…" className={`${inputCls} resize-y leading-relaxed`} />
                    <div className="flex justify-end gap-2">
                      <button type="button" onClick={() => setRevisionOpen(false)} className={btnGhost}>Huỷ</button>
                      <button type="submit" disabled={!reason.trim() || busy !== null} className={btnPrimary}>Gửi yêu cầu xem lại</button>
                    </div>
                  </form>
                )}
              </div>
            )}
          </>
        )}
      </section>

      <div className="grid items-start gap-6 lg:grid-cols-12">
        <div className="flex min-w-0 flex-col gap-6 lg:col-span-7">
          {data.status === 'REVISION_REQUESTED' && (
            <Card icon="hourglass_top" title="Đang chờ xem lại đề xuất">
              <p className="text-sm leading-relaxed text-luna-body">Bạn đã yêu cầu xem lại: <span className="text-luna-text">“{data.revision_reason}”</span>. Bộ phận đấu giá sẽ gửi phiên bản đề xuất mới.</p>
            </Card>
          )}

          {data.status === 'ACCEPTED' && accepted && (
            <Card step={3} icon="payments" title={`Thanh toán phí dịch vụ ${premium ? 'Premium' : 'Online'}`} badge={<span className="luna-num text-lg font-bold text-luna-primary">{money(accepted.service_fee)}</span>}>
              <dl className="divide-y divide-luna-line/60 rounded-luna-sm border border-luna-line bg-luna-surface/50 px-4">
                <Line label="Khoản mục">Phí dịch vụ ký gửi · {accepted.market_value_tier}</Line>
                <Line label="Tổng thanh toán" strong>{money(accepted.service_fee)}</Line>
              </dl>
              <p className="mt-3 flex items-start gap-2 text-xs leading-relaxed text-luna-body">
                <Icon name={premium ? 'local_shipping' : 'event'} className="shrink-0 text-base text-luna-primary" />
                {premium ? 'Sau khi VNPAY xác nhận, hệ thống tạo đơn gửi hàng về kho Luna Cyana. Bạn chưa cần gửi hàng trước khi trả phí.' : 'Sau khi VNPAY xác nhận, bộ phận đấu giá hoàn thiện thông tin và lên lịch phiên.'}
              </p>
              {!premium && retainPct > 0 && (
                <p className="mt-2 flex items-start gap-2 text-xs leading-relaxed text-luna-body">
                  <Icon name="info" className="shrink-0 text-base text-luna-warning" />
                  Nếu rút sau khi đã trả phí (trước khi phiên được xếp lịch), Luna Cyana giữ {retainPct}% phí và hoàn {100 - retainPct}% vào ví của bạn. Phiên đã xếp lịch thì không tự rút được.
                </p>
              )}
              <button type="button" onClick={payFee} disabled={busy !== null} className={`${btnPrimary} mt-4 w-full justify-center !py-3`}>
                <Icon name="qr_code_scanner" className="text-lg" />{busy === 'fee' ? 'Đang chuyển tới VNPAY…' : `Thanh toán qua VNPAY · ${money(accepted.service_fee)}`}
              </button>
              <p className="mt-2 text-center text-xs text-luna-body">Hỗ trợ VNPAY-QR, thẻ ATM nội địa và thẻ quốc tế.</p>
            </Card>
          )}

          {data.inbound && (
            <Card step={4} icon="local_shipping" title="Vận chuyển hiện vật về kho" tone={data.inbound.status === 'DISCREPANCY' ? 'alert' : undefined} badge={<Pill tone={data.inbound.status === 'DISCREPANCY' ? 'alert' : data.inbound.status === 'RECEIVED' ? 'ok' : 'warn'}>{INBOUND_TEXT[data.inbound.status]}</Pill>}>
              <dl className="divide-y divide-luna-line/60 rounded-luna-sm border border-luna-line bg-luna-surface/50 px-4">
                <Line label="Mã vận đơn"><span className="luna-num">{data.inbound.tracking_code}</span></Line>
                {data.inbound.received_at && <Line label="Kho nhận lúc">{relativeDay(data.inbound.received_at, true)}</Line>}
              </dl>
              {data.inbound.status === 'DISCREPANCY' && data.inbound.discrepancy_report && (
                <p className="mt-3 flex items-start gap-2 rounded-luna-sm border border-luna-danger/40 bg-luna-danger-fill/40 p-3 text-sm leading-relaxed text-luna-body">
                  <Icon name="warning" className="shrink-0 text-lg text-luna-danger" />{data.inbound.discrepancy_report}
                </p>
              )}
              {data.inbound.status !== 'RECEIVED' && data.inbound.status !== 'DISCREPANCY' && <p className="mt-3 text-xs text-luna-body">Hàng chỉ được ghi nhận vào kho khi bộ phận vận hành xác nhận đã nhận thực tế.</p>}
              <Link to={consignmentHref(data.consignment_id, '/inbound')} className={`${data.inbound.status === 'DISCREPANCY' ? btnPrimary : btnGhost} mt-4`}>
                {data.inbound.status === 'DISCREPANCY' ? 'Xem biên bản & phản hồi' : 'Theo dõi hành trình gửi kho'}<Icon name="arrow_forward" className="text-base" />
              </Link>
            </Card>
          )}

          {history.length > 0 && (
            <Card icon="history" title="Lịch sử phiên bản đề xuất" badge={<span className="text-xs text-luna-body"><span className="luna-num">{history.length}</span> phiên bản</span>}>
              <ol className="flex flex-col gap-3">
                {history.map((p) => {
                  const live = p.status !== 'SUPERSEDED'
                  return (
                    <li key={p.proposal_id} className={`rounded-luna-sm border p-4 ${live ? 'border-luna-primary/30 bg-luna-primary/5' : 'border-luna-line bg-luna-surface/40 opacity-75'}`}>
                      <p className="flex flex-wrap items-center justify-between gap-2">
                        <span className="flex items-center gap-2 text-sm font-semibold text-luna-text">
                          Phiên bản {p.version}
                          <Pill tone={p.status === 'ACCEPTED' ? 'ok' : p.status === 'ACTIVE' ? 'cyan' : 'mute'}>{p.status === 'ACCEPTED' ? 'Đã đồng ý' : p.status === 'ACTIVE' ? 'Hiện hành' : 'Lưu trữ'}</Pill>
                        </span>
                        <span className="text-xs text-luna-body">{relativeDay(p.created_at, true)}</span>
                      </p>
                      <dl className="mt-3 grid grid-cols-3 gap-2 text-sm">
                        {([['Khởi điểm', p.starting_price], ['Giá sàn', p.reserve_price], ['Phí ký gửi', p.service_fee]] as const).map(([k, v]) => (
                          <div key={k}>
                            <dt className="text-xs text-luna-body">{k}</dt>
                            <dd className="luna-num font-semibold text-luna-text">{money(v)}</dd>
                          </div>
                        ))}
                      </dl>
                      {p.note && <p className="mt-2 text-xs leading-relaxed text-luna-body">{p.note}</p>}
                    </li>
                  )
                })}
              </ol>
            </Card>
          )}
        </div>

        <aside className="flex min-w-0 flex-col gap-6 lg:col-span-5">
          {data.status === 'SCHEDULED' && (
            <Card icon="event_available" title="Đã lên lịch phiên">
              <dl className="divide-y divide-luna-line/60 rounded-luna-sm border border-luna-line bg-luna-surface/50 px-4">
                <Line label="Bắt đầu">{data.auction_start_at ? relativeDay(data.auction_start_at, true) : 'Đang cập nhật'}</Line>
                {data.auction_id && <Line label="Mã phiên"><span className="luna-num">{data.auction_id}</span></Line>}
              </dl>
              {data.auction_id && <Link to={`/seller/auction/${encodeURIComponent(data.auction_id)}`} className={`${btnPrimary} mt-4 w-full justify-center`}>Xem phiên đấu giá<Icon name="arrow_forward" className="text-base" /></Link>}
            </Card>
          )}

          {data.status === 'UNSOLD' && (
            <Card icon="history" title="Phiên kết thúc chưa bán được" tone="alert">
              <p className="text-sm leading-relaxed text-luna-body">
                {data.last_auction?.highest_bid != null
                  ? <>Giá cao nhất đạt <span className="luna-num font-semibold text-luna-text">{money(data.last_auction.highest_bid)}</span>, chưa chạm giá sàn <span className="luna-num font-semibold text-luna-text">{money(data.last_auction.reserve_price)}</span>.</>
                  : 'Phiên không đạt giá sàn.'}{' '}
                Bạn có thể đăng ký đấu giá lại mà không trả thêm phí ký gửi.
              </p>
              <Link to={consignmentHref(data.consignment_id, '/relist')} className={`${btnPrimary} mt-4 w-full justify-center`}><Icon name="restart_alt" className="text-lg" />Yêu cầu đấu giá lại</Link>
            </Card>
          )}

          {data.relist_request && (
            <Card icon="published_with_changes" title="Yêu cầu đấu giá lại">
              <dl className="divide-y divide-luna-line/60 rounded-luna-sm border border-luna-line bg-luna-surface/50 px-4">
                <Line label="Gửi lúc">{relativeDay(data.relist_request.submitted_at, true)}</Line>
                <Line label="Giá sàn đề nghị" strong>{money(data.relist_request.reserve_price)}</Line>
              </dl>
              {data.relist_request.note && <p className="mt-2 text-xs italic text-luna-body">“{data.relist_request.note}”</p>}
              <p className="mt-2 text-xs text-luna-body">
                Bộ phận đấu giá đang thẩm định và xếp lịch;{' '}
                {data.relist_request.relist_fee ? <>phí ký gửi lần này {money(data.relist_request.relist_fee)} đã trừ vào ví.</> : 'lần này không thu phí ký gửi.'}
              </p>
              {/* A09: chưa lên lịch thì rút được; rút thì trả lại quyền miễn phí hoặc hoàn phí đã trừ */}
              {confirmRelistWithdraw ? (
                <div className="mt-3 rounded-luna-sm border border-luna-line bg-luna-surface/50 p-3 text-xs text-luna-body">
                  <p>
                    Rút yêu cầu đấu giá lại?{' '}
                    {data.relist_request.relist_fee
                      ? <>Phí {money(data.relist_request.relist_fee)} được hoàn vào ví.</>
                      : 'Quyền đấu giá lại miễn phí được trả lại cho bạn.'}{' '}
                    Sau đó bạn có thể gửi lại yêu cầu hoặc chọn không đấu giá lại.
                  </p>
                  <div className="mt-3 flex gap-2">
                    <button type="button" disabled={busy !== null} onClick={() => setConfirmRelistWithdraw(false)} className={`${btnGhost} flex-1 justify-center`}>Giữ yêu cầu</button>
                    <button
                      type="button"
                      disabled={busy !== null}
                      onClick={async () => {
                        const charged = !!data.relist_request?.relist_fee
                        const done = await run('relist-withdraw', () => accountV08Service.withdrawRelist(data.consignment_id),
                          charged ? 'Đã rút yêu cầu đấu giá lại và hoàn phí vào ví.' : 'Đã rút yêu cầu đấu giá lại, quyền miễn phí được giữ lại.')
                        if (done) {
                          setConfirmRelistWithdraw(false)
                          if (charged) notifyWalletChanged()
                        }
                      }}
                      className={`${btnPrimary} flex-1 justify-center`}
                    >
                      {busy === 'relist-withdraw' ? 'Đang rút…' : 'Rút yêu cầu'}
                    </button>
                  </div>
                </div>
              ) : (
                <button type="button" disabled={busy !== null} onClick={() => setConfirmRelistWithdraw(true)} className={`${btnGhost} mt-3 w-full justify-center`}>
                  <Icon name="undo" className="text-lg" />Rút yêu cầu đấu giá lại
                </button>
              )}
            </Card>
          )}

          <Card icon="info" title={SERVICE_LABEL[data.service_type]}>
            <p className="text-sm leading-relaxed text-luna-body">{SERVICE_DESC[data.service_type]}</p>
            {data.fee_paid_at && <p className="mt-3 flex items-center gap-2 text-xs text-luna-success"><Icon name="check_circle" className="text-base" />Đã trả phí dịch vụ {relativeDay(data.fee_paid_at, true)}</p>}
          </Card>

          {canWithdraw && (
            <section id="consignment-withdraw" className="rounded-luna border border-luna-danger/30 bg-luna-danger-fill/20 p-5">
              {!confirmWithdraw ? (
                <button type="button" onClick={() => setConfirmWithdraw(true)} disabled={busy !== null} className="flex w-full items-center justify-center gap-2 rounded-luna-sm border border-luna-danger/40 px-4 py-2.5 text-sm font-semibold text-luna-danger transition-colors hover:bg-luna-danger/10 disabled:opacity-50">
                  <Icon name="close" className="text-lg" />Rút sản phẩm ký gửi
                </button>
              ) : (
                <div className="flex flex-col gap-3">
                  <p className="text-sm text-luna-text">Rút hồ sơ ký gửi này? Sản phẩm vẫn nằm trong kho ký gửi, bạn có thể đăng ký lại sau.</p>
                  {paidWithdraw && (
                    <dl className="divide-y divide-luna-line/60 rounded-luna-sm border border-luna-line bg-luna-surface/50 px-3 text-sm">
                      <Line label="Phí đã trả">{money((paidWithdraw.retained_amount ?? 0) + (paidWithdraw.refund_amount ?? 0))}</Line>
                      <Line label={`Phí giữ lại (${retainPct}%)`}>{money(paidWithdraw.retained_amount ?? 0)}</Line>
                      <Line label="Hoàn vào ví" strong>{money(paidWithdraw.refund_amount ?? 0)}</Line>
                    </dl>
                  )}
                  <div className="flex gap-2">
                    <button type="button" onClick={() => setConfirmWithdraw(false)} disabled={busy !== null} className={`${btnGhost} flex-1 justify-center`}>Giữ lại</button>
                    <button type="button" onClick={() => void run('withdraw', () => consignmentService.withdrawConsignment(data.consignment_id), 'Đã rút yêu cầu ký gửi.').then(() => setConfirmWithdraw(false))} disabled={busy !== null} className="flex-1 rounded-luna-sm bg-luna-danger px-4 py-2.5 text-sm font-semibold text-luna-on-primary hover:brightness-110 disabled:opacity-50">
                      {busy === 'withdraw' ? 'Đang rút…' : 'Rút hồ sơ'}
                    </button>
                  </div>
                </div>
              )}
              <p className="mt-2 text-xs leading-relaxed text-luna-body">
                {paidWithdraw
                  ? `Bạn đã trả phí nên khi rút, Luna Cyana giữ ${retainPct}% phí và hoàn ${100 - retainPct}% vào ví. Sau khi phiên được xếp lịch thì không tự rút được.`
                  : premium
                    ? 'Rút miễn phí khi chưa trả phí dịch vụ.'
                    : `Rút miễn phí khi chưa trả phí dịch vụ. Đã trả phí mà chưa xếp lịch: giữ ${retainPct}% phí, hoàn ${100 - retainPct}% vào ví.`}
              </p>
            </section>
          )}
        </aside>
      </div>
    </div>
  )
}
