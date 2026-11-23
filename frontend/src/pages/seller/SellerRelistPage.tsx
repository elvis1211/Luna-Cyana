import { useEffect, useState } from 'react'
import type { FormEvent, ReactNode } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { SellerLayout } from '../../components/seller/SellerLayout'
import { Banner, PageHeader, Pill } from '../../components/buyer/BuyerUi'
import { btnGhost, btnPrimary, inputCls, labelCls, relativeDay } from '../../components/buyer/buyerStyles'
import { FallbackImg } from '../../components/guest/LunaCards'
import { EmptyBlock } from '../../components/guest/LunaUi'
import { money } from '../../components/guest/lunaFormat'
import { Icon } from '../../components/common/Icon'
import { consignmentHref } from '../../components/seller/dashboard/dashboardData'
import { SERVICE_LABEL } from '../../components/seller-product/consignmentLabels'
import { getErrorMessage } from '../../services/apiError'
import { consignmentService } from '../../services/consignmentService'
import type { ConsignmentDetail, RelistPolicy, RelistReserveOption, RelistSchedule } from '../../types/consignment'
import { accountV08Service } from '../../services/accountV08Service'
import { notifyWalletChanged } from '../../components/buyer/buyerShell'

const SCHEDULES: { value: RelistSchedule; label: string }[] = [
  { value: 'NEXT_FIT', label: 'Phiên gần nhất phù hợp (bộ phận đấu giá đề xuất)' },
  { value: 'WEEKEND_EVENING', label: 'Ưu tiên khung tối cuối tuần' },
  { value: 'THEMED', label: 'Ưu tiên phiên chuyên đề cùng danh mục' },
]

/** Sau UNSOLD hoặc Winner bùng (v0.8 mục 6.7): tái đấu giá (lần đầu miễn phí, sau đó tính phí) hoặc không tái đấu giá (đóng, hoàn phí một lần). */
export function SellerRelistPage() {
  const { consignmentId = '' } = useParams()
  return (
    <SellerLayout title="Yêu cầu đấu giá lại">
      <Relist key={consignmentId} consignmentId={consignmentId} />
    </SellerLayout>
  )
}

function Fact({ label, children, tone }: { label: ReactNode; children: ReactNode; tone?: string }) {
  return (
    <div className="flex items-start justify-between gap-3 py-2.5 text-sm">
      <dt className="flex items-center gap-1 text-luna-body">{label}</dt>
      <dd className={`luna-num text-right font-medium ${tone ?? 'text-luna-text'}`}>{children}</dd>
    </div>
  )
}

function Relist({ consignmentId }: { consignmentId: string }) {
  const navigate = useNavigate()
  const [data, setData] = useState<ConsignmentDetail | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [option, setOption] = useState<RelistReserveOption | null>(null)
  const [custom, setCustom] = useState('')
  const [schedule, setSchedule] = useState<RelistSchedule>('NEXT_FIT')
  const [note, setNote] = useState('')
  const [agree, setAgree] = useState(false)
  const [touched, setTouched] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let alive = true
    consignmentService.getConsignment(consignmentId).then((d) => alive && setData(d), (c) => alive && setLoadError(getErrorMessage(c)))
    return () => { alive = false }
  }, [consignmentId])

  if (loadError && !data) {
    return (
      <EmptyBlock icon="cloud_off" title="Không tải được hồ sơ ký gửi" text={loadError}>
        <Link to="/seller/consignments" className={btnPrimary}>Về danh sách ký gửi</Link>
      </EmptyBlock>
    )
  }
  if (!data) return <div className="h-96 rounded-luna bg-luna-elevated/50 motion-safe:animate-pulse" aria-busy="true" />

  const back = consignmentHref(consignmentId)
  const last = data.last_auction ?? null
  const proposal = data.proposals.find((p) => p.status === 'ACCEPTED') ?? data.proposals[data.proposals.length - 1]
  const oldReserve = last?.reserve_price ?? proposal?.reserve_price ?? 0
  const minReserve = last?.starting_price ?? proposal?.starting_price ?? 1
  const recommended = last?.recommended_reserve ?? null
  const customValue = Number(custom || 0)
  const reserve = option === 'KEEP' ? oldReserve : option === 'RECOMMENDED' ? (recommended ?? 0) : customValue
  const errors = {
    option: !option ? 'Chọn một phương án giá sàn.' : null,
    custom: option === 'CUSTOM' && (!customValue || customValue < minReserve) ? `Nhập giá sàn từ ${money(minReserve)} trở lên (không thấp hơn giá khởi điểm).` : null,
    agree: !agree ? 'Vui lòng xác nhận trước khi gửi.' : null,
  }
  const show = (k: keyof typeof errors) => (touched ? errors[k] : null)
  // v0.8 mục 6.7: sau UNSOLD hoặc Winner bùng (NOT_COMPLETED), Seller chọn tái đấu giá hoặc không
  const unsold = (data.status === 'UNSOLD' || data.status === 'NOT_COMPLETED') && !data.relist_request
  const policy = data.relist_policy ?? null
  const gap = last?.highest_bid != null && last.reserve_price ? (last.highest_bid - last.reserve_price) / last.reserve_price : null

  async function submit(e: FormEvent) {
    e.preventDefault()
    setTouched(true)
    if (Object.values(errors).some(Boolean) || !option) return
    setBusy(true)
    setError(null)
    try {
      await consignmentService.requestRelist(consignmentId, { reserve_option: option, reserve_price: reserve, schedule_preference: schedule, note: note.trim() || null })
      if (policy && !policy.free_relist && policy.relist_fee > 0) notifyWalletChanged()
      navigate(back, { state: { notice: 'Đã gửi yêu cầu đấu giá lại. Bộ phận đấu giá sẽ thẩm định và phản hồi lịch phiên trong 24 giờ làm việc.' } })
    } catch (c) {
      setError(getErrorMessage(c))
      setBusy(false)
    }
  }

  const radio = (value: RelistReserveOption, title: string, desc: string, price: ReactNode, badge?: string) => (
    <label className={`flex cursor-pointer items-start gap-3 rounded-luna-sm border p-4 transition-colors ${option === value ? 'border-luna-primary bg-luna-primary/5' : 'border-luna-line hover:border-luna-primary/40'}`}>
      <input type="radio" name="reserve-option" checked={option === value} onChange={() => setOption(value)} className="mt-1 size-4 shrink-0 accent-luna-primary" />
      <span className="min-w-0 flex-1">
        <span className="flex flex-wrap items-center justify-between gap-2">
          <span className="flex flex-wrap items-center gap-2 text-sm font-semibold text-luna-text">
            {title}
            {badge && <span className="rounded-full bg-luna-primary/15 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-luna-primary">{badge}</span>}
          </span>
          {price}
        </span>
        <span className="mt-1 block text-xs leading-relaxed text-luna-body">{desc}</span>
      </span>
    </label>
  )

  return (
    <div className="flex flex-col gap-6">
      <Link to={back} className="flex items-center gap-1.5 self-start text-sm text-luna-body hover:text-luna-primary"><Icon name="arrow_back" className="text-base" />Hồ sơ ký gửi {data.consignment_id}</Link>
      <PageHeader
        trail={['Kênh người bán', 'Ký gửi đấu giá', 'Đấu giá lại']}
        title="Yêu cầu đấu giá lại"
        text={data.status === 'NOT_COMPLETED' ? 'Người thắng không thanh toán. Chọn tái đấu giá hoặc đóng hồ sơ.' : 'Phiên trước chưa đạt giá sàn. Chọn tái đấu giá hoặc đóng hồ sơ.'}
        aside={<Pill tone={unsold ? 'alert' : 'mute'} dot>{unsold ? (data.status === 'NOT_COMPLETED' ? 'Người thắng bùng' : 'Chưa bán được') : 'Không khả dụng'}</Pill>}
      />
      {unsold && policy && <DeclineCard consignmentId={consignmentId} policy={policy} onDone={() => navigate(back, { state: { notice: 'Đã đóng hồ sơ ký gửi.' } })} />}

      {!unsold && (
        <Banner tone="info" icon="info">
          {data.relist_request
            ? <>Bạn đã gửi yêu cầu đấu giá lại {relativeDay(data.relist_request.submitted_at, true)} với giá sàn <span className="luna-num font-semibold text-luna-text">{money(data.relist_request.reserve_price)}</span>. Bộ phận đấu giá đang xếp lịch.</>
            : 'Chỉ đăng ký đấu giá lại được khi phiên trước không bán được.'}
        </Banner>
      )}

      <div className="grid items-start gap-6 lg:grid-cols-12">
        <div className="flex min-w-0 flex-col gap-6 lg:col-span-5">
          <section className="overflow-hidden rounded-luna border border-luna-line bg-luna-elevated/50">
            <div className="aspect-[16/10] bg-luna-elevated"><FallbackImg src={data.cover_url} categoryName="" alt="" /></div>
            <div className="p-5">
              <h2 className="text-lg font-semibold text-luna-text">{data.product_name}</h2>
              <p className="mt-1 text-xs text-luna-body">{SERVICE_LABEL[data.service_type]} · {data.consignment_id}</p>
              {last && (
                <>
                  <dl className="mt-4 divide-y divide-luna-line/60 rounded-luna-sm border border-luna-line bg-luna-surface/50 px-4">
                    <Fact label="Phiên vừa qua"><span className="font-sans">{last.title}</span></Fact>
                    <Fact label="Kết thúc">{relativeDay(last.ended_at, true)}</Fact>
                    <Fact label="Giá khởi điểm">{money(last.starting_price)}</Fact>
                    <Fact label={<><Icon name="lock" className="text-sm" />Giá sàn</>}>{money(last.reserve_price)}</Fact>
                  </dl>
                  <div className="mt-3 flex items-start justify-between gap-3 rounded-luna-sm border border-luna-danger/40 bg-luna-danger-fill/30 p-4">
                    <div>
                      <p className="text-[11px] font-semibold uppercase tracking-wider text-luna-danger">Giá cao nhất ghi nhận</p>
                      <p className="mt-0.5 text-xs text-luna-body"><span className="luna-num">{last.bid_count}</span> lượt từ <span className="luna-num">{last.bidder_count}</span> người</p>
                    </div>
                    <div className="text-right">
                      <p className="luna-num text-xl font-bold text-luna-danger">{last.highest_bid != null ? money(last.highest_bid) : 'Không có'}</p>
                      {gap != null && <p className="luna-num text-xs text-luna-danger/80">Thiếu {Math.abs(gap * 100).toLocaleString('vi-VN', { maximumFractionDigits: 1 })}% so với sàn</p>}
                    </div>
                  </div>
                </>
              )}
            </div>
          </section>

          <section className="rounded-luna border border-luna-line bg-luna-elevated/50 p-5">
            <h2 className="flex items-center gap-2 text-base font-semibold text-luna-text"><Icon name="verified" className="text-xl text-luna-primary" />Hồ sơ ký gửi đã thanh toán</h2>
            <dl className="mt-3 divide-y divide-luna-line/60">
              <Fact label="Gói dịch vụ"><span className="font-sans">{SERVICE_LABEL[data.service_type]}</span></Fact>
              {proposal && <Fact label="Phí ký gửi đã trả" tone="text-luna-primary">{money(proposal.service_fee)}</Fact>}
              {data.fee_paid_at && <Fact label="Thanh toán">{relativeDay(data.fee_paid_at, true)}</Fact>}
            </dl>
            {data.inbound?.status === 'RECEIVED' && (
              <p className="mt-3 flex items-start gap-2 rounded-luna-sm bg-luna-surface/50 p-3 text-xs leading-relaxed text-luna-body">
                <Icon name="warehouse" className="shrink-0 text-base text-luna-primary" />Hiện vật đang được lưu tại kho Luna Cyana, giữ nguyên niêm phong.
              </p>
            )}
          </section>
        </div>

        <div className="flex min-w-0 flex-col gap-6 lg:col-span-7">
          <Banner tone="info" icon="gavel" title="Không thu lại phí ký gửi">
            Bạn không phải trả lại phí dịch vụ{proposal ? <> (<span className="luna-num">{money(proposal.service_fee)}</span>)</> : ''} cho cùng hiện vật. Bộ phận đấu giá sẽ thẩm định lại và xếp vào phiên phù hợp; hệ thống không tự lên lịch ngay.
          </Banner>

          <form onSubmit={(e) => void submit(e)} noValidate className="flex flex-col gap-6 rounded-luna border border-luna-line bg-luna-elevated/50 p-5 sm:p-6">
            <fieldset disabled={!unsold} className="flex flex-col gap-3">
              <legend className="mb-3 text-sm font-semibold uppercase tracking-wider text-luna-text">1. Giá sàn cho phiên sau</legend>
              {radio('KEEP', 'Giữ nguyên giá sàn cũ', 'Giữ định giá và chờ thêm người mua ở phiên sau.', <span className="luna-num font-semibold text-luna-text">{money(oldReserve)}</span>)}
              {recommended != null && radio('RECOMMENDED', 'Hạ giá sàn theo khuyến nghị', last?.recommended_note ?? 'Mức bộ phận đấu giá đề xuất dựa trên kết quả phiên trước.', <span className="luna-num font-semibold text-luna-primary">{money(recommended)}</span>, 'Khuyên dùng')}
              {radio('CUSTOM', 'Đề xuất mức giá sàn khác', 'Mức kỳ vọng tối thiểu của bạn; bộ phận đấu giá sẽ thẩm định tính khả thi.', null)}
              {option === 'CUSTOM' && (
                <div className="pl-7">
                  <div className="relative max-w-xs">
                    <input
                      inputMode="numeric"
                      aria-label="Giá sàn mong muốn"
                      value={custom ? Number(custom).toLocaleString('vi-VN') : ''}
                      onChange={(e) => setCustom(e.target.value.replace(/\D/g, '').slice(0, 12))}
                      placeholder={`Ví dụ: ${(oldReserve * 0.97).toLocaleString('vi-VN', { maximumFractionDigits: 0 })}`}
                      className={`${inputCls} luna-num !pr-10 text-right ${show('custom') ? '!border-luna-danger' : ''}`}
                    />
                    <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-luna-input-ink/60">₫</span>
                  </div>
                  {show('custom') && <p className="mt-1 text-xs text-luna-danger">{show('custom')}</p>}
                </div>
              )}
              {show('option') && <p className="text-xs text-luna-danger">{show('option')}</p>}
            </fieldset>

            <label>
              <span className={labelCls}>2. Nguyện vọng xếp phiên</span>
              <select value={schedule} disabled={!unsold} onChange={(e) => setSchedule(e.target.value as RelistSchedule)} className={`${inputCls} cursor-pointer`}>
                {SCHEDULES.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
              </select>
            </label>

            <label>
              <span className={labelCls}>3. Ghi chú cho bộ phận đấu giá<span className="normal-case tracking-normal text-luna-muted">Tuỳ chọn</span></span>
              <textarea rows={3} maxLength={500} value={note} disabled={!unsold} onChange={(e) => setNote(e.target.value)} placeholder="Ví dụ: Muốn giữ ảnh chụp cận cảnh khoá cài; ưu tiên mở phiên khung tối…" className={`${inputCls} resize-y leading-relaxed`} />
            </label>

            <label className={`flex cursor-pointer items-start gap-3 rounded-luna-sm border p-4 text-sm leading-relaxed ${show('agree') ? 'border-luna-danger/60' : 'border-luna-line'} bg-luna-surface/50`}>
              <input type="checkbox" checked={agree} disabled={!unsold} onChange={(e) => setAgree(e.target.checked)} className="mt-0.5 size-4 shrink-0 accent-luna-primary" />
              <span className="text-luna-body">Tôi hiểu yêu cầu này được bộ phận đấu giá xem xét thủ công và phản hồi lịch phiên trong <strong className="text-luna-text">24 giờ làm việc</strong>; không tự động mở bán lại ngay.</span>
            </label>
            {show('agree') && <p className="-mt-4 text-xs text-luna-danger">{show('agree')}</p>}

            {option && unsold && (
              <p className="flex items-center justify-between gap-3 rounded-luna-sm border border-luna-primary/30 bg-luna-primary/5 px-4 py-3 text-sm">
                <span className="text-luna-body">Giá sàn đề nghị cho phiên sau</span>
                <span className="luna-num text-lg font-bold text-luna-primary">{reserve ? money(reserve) : '—'}</span>
              </p>
            )}
            {error && <Banner tone="alert" icon="error">{error}</Banner>}
            <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-between">
              <Link to={back} className={`${btnGhost} justify-center`}><Icon name="arrow_back" className="text-base" />Quay lại hồ sơ</Link>
              <button type="submit" disabled={!unsold || busy} className={`${btnPrimary} justify-center`}>
                <Icon name="published_with_changes" className="text-lg" />{busy ? 'Đang gửi…' : 'Gửi yêu cầu đấu giá lại'}
              </button>
            </div>
          </form>

          <p className="flex items-start gap-2 rounded-luna-sm border border-luna-line bg-luna-card/70 p-4 text-xs leading-relaxed text-luna-body">
            <Icon name="policy" className="shrink-0 text-base text-luna-danger" />
            Đấu giá lại chỉ áp dụng cho lô không bán được ở phiên trước. Không áp dụng khi người thắng không thanh toán; trường hợp đó được xử lý theo quy định giữ cọc của người thắng.
          </p>
        </div>
      </div>
    </div>
  )
}

/** Chính sách và nút "Không tái đấu giá" (v0.8 mục 5.2, 6.7): quyền lợi một lần là tái đấu giá miễn phí hoặc hoàn phí */
function DeclineCard({ consignmentId, policy, onDone }: { consignmentId: string; policy: RelistPolicy; onDone: () => void }) {
  const [confirm, setConfirm] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const decline = async () => {
    setBusy(true)
    setError(null)
    try {
      await accountV08Service.declineRelist(consignmentId)
      notifyWalletChanged()
      onDone()
    } catch (c) {
      setError(getErrorMessage(c))
      setBusy(false)
    }
  }
  return (
    <section className="grid gap-4 rounded-luna border border-luna-line bg-luna-elevated/50 p-5 md:grid-cols-2">
      <div>
        <h2 className="flex items-center gap-2 text-sm font-semibold text-luna-text"><Icon name="replay" className="text-lg text-luna-primary" />Tái đấu giá</h2>
        <p className="mt-1 text-sm text-luna-body">
          {policy.free_relist ? 'Lần này miễn phí ký gửi (quyền lợi một lần).' : <>Phí ký gửi lần này: <span className="luna-num font-semibold text-luna-text">{money(policy.relist_fee)}</span>, trừ vào ví khi gửi yêu cầu.</>}
          {' '}Bán được vẫn chịu hoa hồng 6%.
        </p>
      </div>
      <div className="flex flex-col gap-2">
        <h2 className="flex items-center gap-2 text-sm font-semibold text-luna-text"><Icon name="block" className="text-lg text-luna-body" />Không tái đấu giá</h2>
        <p className="text-sm text-luna-body">
          Đóng hồ sơ{policy.decline_refund > 0 ? <>, hoàn <span className="luna-num font-semibold text-luna-text">{money(policy.decline_refund)}</span> vào ví</> : ' (đã dùng quyền lợi nên không hoàn phí)'}
          {policy.decline_returns_goods ? '. Hàng ở kho được trả về bạn (bạn chịu phí ship).' : '.'}
        </p>
        {confirm ? (
          <div className="flex gap-2">
            <button type="button" onClick={() => setConfirm(false)} disabled={busy} className={btnGhost}>Huỷ</button>
            <button type="button" onClick={() => void decline()} disabled={busy} className={btnPrimary}>Xác nhận đóng hồ sơ</button>
          </div>
        ) : (
          <button type="button" onClick={() => setConfirm(true)} className={`${btnGhost} self-start`}>Không tái đấu giá</button>
        )}
        {error && <p role="alert" className="text-xs text-luna-danger">{error}</p>}
      </div>
    </section>
  )
}
