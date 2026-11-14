import { useEffect, useState } from 'react'
import type { FormEvent, ReactNode } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { Icon } from '../components/common/Icon'
import { Footer } from '../components/layout/Footer'
import { Navbar } from '../components/layout/Navbar'
import { SERVICE_LABEL } from '../components/seller-product/consignmentLabels'
import { getErrorMessage } from '../services/apiError'
import { consignmentService } from '../services/consignmentService'
import type { ConsignmentDetail, RelistReserveOption, RelistSchedule } from '../types/consignment'
import { formatDong, formatViDateTime } from '../utils/format'

const panel = 'rounded-2xl border border-white/5 bg-[#061b2a]'
const SCHEDULES: { value: RelistSchedule; label: string }[] = [
  { value: 'NEXT_FIT', label: 'Phiên gần nhất phù hợp (bộ phận đấu giá đề xuất)' },
  { value: 'WEEKEND_EVENING', label: 'Ưu tiên khung tối cuối tuần' },
  { value: 'THEMED', label: 'Ưu tiên phiên chuyên đề cùng danh mục' },
]

function Shell({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-screen">
      <Navbar />
      <main className="mx-auto flex w-full max-w-[1280px] flex-col gap-6 px-4 py-10 sm:px-8 lg:px-16">{children}</main>
      <Footer />
    </div>
  )
}

/** Yêu cầu đấu giá lại lô chưa bán được (UNSOLD): không thu lại phí ký gửi; bộ phận đấu giá xem xét và xếp lịch thủ công (BR-CON-03). */
export function SellerRelistPage() {
  const { consignmentId = '' } = useParams()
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
    let active = true
    consignmentService
      .getConsignment(consignmentId)
      .then((d) => active && setData(d))
      .catch((c) => active && setLoadError(getErrorMessage(c)))
    return () => {
      active = false
    }
  }, [consignmentId])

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

  const last = data.last_auction ?? null
  const proposal = data.proposals.find((p) => p.status === 'ACCEPTED') ?? data.proposals[data.proposals.length - 1]
  const oldReserve = last?.reserve_price ?? proposal?.reserve_price ?? 0
  const minReserve = last?.starting_price ?? proposal?.starting_price ?? 1
  const recommended = last?.recommended_reserve ?? null
  const customValue = Number(custom || 0)
  const reserve = option === 'KEEP' ? oldReserve : option === 'RECOMMENDED' ? (recommended ?? 0) : customValue
  const errors = {
    option: !option ? 'Chọn một phương án giá sàn.' : null,
    custom: option === 'CUSTOM' && (!customValue || customValue < minReserve) ? `Nhập giá sàn từ ${formatDong(minReserve)} trở lên (không thấp hơn giá khởi điểm).` : null,
    agree: !agree ? 'Vui lòng xác nhận điều khoản trước khi gửi.' : null,
  }
  const show = (k: keyof typeof errors) => (touched ? errors[k] : null)
  const unsold = data.status === 'UNSOLD'
  const gap = last?.highest_bid != null && last.reserve_price ? (last.highest_bid - last.reserve_price) / last.reserve_price : null

  async function submit(e: FormEvent) {
    e.preventDefault()
    setTouched(true)
    if (Object.values(errors).some(Boolean) || !option) return
    setBusy(true)
    setError(null)
    try {
      await consignmentService.requestRelist(consignmentId, { reserve_option: option, reserve_price: reserve, schedule_preference: schedule, note: note.trim() || null })
      navigate(`/seller/consignments/${encodeURIComponent(consignmentId)}`, {
        state: { notice: 'Đã gửi yêu cầu đấu giá lại. Bộ phận đấu giá sẽ thẩm định và phản hồi lịch phiên trong 24 giờ làm việc.' },
      })
    } catch (c) {
      setError(getErrorMessage(c))
    } finally {
      setBusy(false)
    }
  }

  const radio = (value: RelistReserveOption, title: ReactNode, desc: string, price: ReactNode, badge?: string) => (
    <label
      className={`flex cursor-pointer items-start gap-3 rounded-xl border p-4 transition ${
        option === value ? 'border-amber-300/60 bg-amber-300/[0.06]' : 'border-white/5 bg-[#03111c] hover:border-white/15'
      }`}
    >
      <input type="radio" name="reserve-option" checked={option === value} onChange={() => setOption(value)} className="mt-1 size-4 accent-[#74dce5]" />
      <span className="min-w-0 flex-1">
        <span className="flex flex-wrap items-center justify-between gap-2">
          <span className="flex flex-wrap items-center gap-2 text-sm font-semibold text-stone-50">
            {title}
            {badge && <span className="rounded bg-amber-300/15 px-1.5 py-0.5 text-[10px] font-bold uppercase text-amber-300">{badge}</span>}
          </span>
          {price}
        </span>
        <span className="mt-1 block text-xs leading-5 text-stone-400">{desc}</span>
      </span>
    </label>
  )

  return (
    <Shell>
      <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-1.5 text-xs text-stone-400">
        <Link to="/seller/consignments" className="hover:text-amber-300">
          Ký gửi của tôi
        </Link>
        <Icon name="chevron_right" className="text-sm!" />
        <Link to={`/seller/consignments/${encodeURIComponent(consignmentId)}`} className="hover:text-amber-300">
          Hồ sơ ký gửi
        </Link>
        <Icon name="chevron_right" className="text-sm!" />
        <span className="text-amber-300">Yêu cầu đấu giá lại</span>
      </nav>

      <header className="flex flex-wrap items-center gap-3 border-b border-white/5 pb-5">
        <h1 className="bm-ui-title text-[1.75rem] text-stone-50 sm:text-[2.25rem]">Yêu cầu đấu giá lại hiện vật</h1>
        <span className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-bold uppercase ${unsold ? 'border-red-400/40 bg-red-900/40 text-red-300' : 'border-white/10 bg-[#0a2537] text-stone-300'}`}>
          <span aria-hidden className="size-1.5 rounded-full bg-current" />
          {unsold ? 'Chưa bán được' : 'Không khả dụng'}
        </span>
      </header>

      {!unsold && (
        <p className={`${panel} flex items-start gap-3 p-5 text-sm text-stone-300`}>
          <Icon name="info" className="text-xl text-amber-300" />
          {data.relist_request
            ? `Bạn đã gửi yêu cầu đấu giá lại lúc ${formatViDateTime(data.relist_request.submitted_at)} với giá sàn ${formatDong(data.relist_request.reserve_price)}. Bộ phận đấu giá đang xếp lịch.`
            : 'Chỉ đăng ký đấu giá lại được khi phiên trước không bán được.'}
        </p>
      )}

      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.5fr)]">
        <div className="flex min-w-0 flex-col gap-6">
          <section className={`${panel} overflow-hidden`}>
            <div className="p-5">
              <h2 className="text-lg font-bold text-stone-50">{data.product_name}</h2>
              <p className="mt-1 text-xs text-stone-400">{SERVICE_LABEL[data.service_type]}</p>
            </div>
            {data.cover_url && <img src={data.cover_url} alt="" className="aspect-[16/10] w-full object-cover" />}
            {last && (
              <dl className="space-y-2.5 p-5 text-sm">
                <div className="flex justify-between gap-3">
                  <dt className="text-stone-400">Phiên vừa qua</dt>
                  <dd className="text-right text-stone-100">{last.title}</dd>
                </div>
                <div className="flex justify-between gap-3">
                  <dt className="text-stone-400">Kết thúc lúc</dt>
                  <dd className="font-mono text-stone-100">{formatViDateTime(last.ended_at)}</dd>
                </div>
                <div className="flex justify-between gap-3">
                  <dt className="text-stone-400">Giá khởi điểm</dt>
                  <dd className="text-stone-100">{formatDong(last.starting_price)}</dd>
                </div>
                <div className="flex justify-between gap-3">
                  <dt className="flex items-center gap-1 text-stone-400">
                    <Icon name="lock" className="text-sm!" /> Giá sàn (Reserve)
                  </dt>
                  <dd className="text-stone-100">{formatDong(last.reserve_price)}</dd>
                </div>
                <div className="mt-3 flex items-start justify-between gap-3 rounded-lg border-l-2 border-red-400 bg-[#03111c] p-3">
                  <div>
                    <dt className="text-xs font-bold uppercase text-red-300">Giá cao nhất ghi nhận</dt>
                    <dd className="mt-0.5 text-xs text-stone-400">
                      {last.bid_count} lượt đặt từ {last.bidder_count} người
                    </dd>
                  </div>
                  <dd className="text-right">
                    <span className="block text-xl font-bold text-red-300">{last.highest_bid != null ? formatDong(last.highest_bid) : 'Không có'}</span>
                    {gap != null && <span className="text-xs text-red-300/80">Chưa chạm sàn ({(gap * 100).toLocaleString('vi-VN', { maximumFractionDigits: 1 })}%)</span>}
                  </dd>
                </div>
              </dl>
            )}
          </section>

          <section className={`${panel} p-5`}>
            <h2 className="flex items-center gap-2 text-base font-bold text-stone-50">
              <Icon name="verified" className="text-lg text-amber-300" /> Hồ sơ ký gửi đã thanh toán
            </h2>
            <dl className="mt-3 space-y-2 text-sm">
              <div className="flex justify-between gap-3">
                <dt className="text-stone-400">Gói dịch vụ</dt>
                <dd className="text-stone-100">{SERVICE_LABEL[data.service_type]}</dd>
              </div>
              {proposal && (
                <div className="flex justify-between gap-3">
                  <dt className="text-stone-400">Phí ký gửi đã trả</dt>
                  <dd className="font-semibold text-amber-300">{formatDong(proposal.service_fee)}</dd>
                </div>
              )}
              {data.fee_paid_at && (
                <div className="flex justify-between gap-3">
                  <dt className="text-stone-400">Thanh toán lúc</dt>
                  <dd className="text-stone-100">{formatViDateTime(data.fee_paid_at)}</dd>
                </div>
              )}
            </dl>
            {data.inbound?.status === 'RECEIVED' && (
              <p className="mt-3 flex items-start gap-2 rounded-lg bg-[#03111c] p-3 text-xs leading-5 text-stone-300">
                <Icon name="warehouse" className="text-base text-amber-300" /> Hiện vật đang được lưu tại kho BLUEMOON, giữ nguyên niêm phong và bảo hiểm lưu kho.
              </p>
            )}
            <Link to={`/seller/consignments/${encodeURIComponent(consignmentId)}`} className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-amber-300 hover:text-amber-200">
              Xem chi tiết báo giá & phí đã trả <Icon name="arrow_forward" className="text-sm!" />
            </Link>
          </section>
        </div>

        <div className="flex min-w-0 flex-col gap-6">
          <section className="flex gap-4 rounded-2xl border border-amber-300/20 border-l-2 border-l-amber-300 bg-[#061b2a] p-5">
            <span aria-hidden className="grid size-10 shrink-0 place-items-center rounded-lg bg-amber-300/10 text-amber-300">
              <Icon name="gavel" className="text-xl" />
            </span>
            <div>
              <h2 className="text-base font-bold text-stone-50">Không thu lại phí ký gửi; bộ phận đấu giá xem xét và xếp lịch</h2>
              <p className="mt-1.5 text-sm leading-6 text-stone-300">
                Bạn <b className="text-stone-50">không phải trả lại phí dịch vụ ký gửi</b>{proposal ? ` (${formatDong(proposal.service_fee)})` : ''} cho cùng hiện vật. Sau khi gửi yêu cầu, bộ phận đấu giá thẩm
                định lại, tư vấn giá và xếp vào phiên phù hợp. Hệ thống <b className="text-amber-300">không tự động lên lịch</b> ngay.
              </p>
            </div>
          </section>

          <form onSubmit={(e) => void submit(e)} noValidate className={`${panel} flex flex-col gap-5 p-5 sm:p-6`}>
            <div>
              <h2 className="text-lg font-bold text-stone-50">Thiết lập đấu giá lại</h2>
              <p className="mt-1 text-sm text-stone-400">Chọn chiến lược giá cho phiên kế tiếp.</p>
            </div>

            <fieldset disabled={!unsold} className="flex flex-col gap-3">
              <legend className="mb-2 text-xs font-bold uppercase tracking-[0.08em] text-stone-300">1. Giá sàn (Reserve)</legend>
              {radio('KEEP', 'Giữ nguyên giá sàn cũ', 'Phù hợp nếu bạn muốn giữ định giá và chờ thêm người mua ở phiên sau.', <span className="font-semibold text-amber-300">{formatDong(oldReserve)}</span>)}
              {recommended != null &&
                radio(
                  'RECOMMENDED',
                  'Hạ giá sàn theo khuyến nghị',
                  last?.recommended_note ?? 'Mức do bộ phận đấu giá đề xuất dựa trên kết quả phiên trước.',
                  <span className="font-semibold text-orange-200">{formatDong(recommended)}</span>,
                  'Khuyến dùng',
                )}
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
                      className={`h-11 w-full rounded-lg border bg-[#03111c] px-3 pr-10 text-right font-mono text-sm text-stone-100 focus:outline-none ${show('custom') ? 'border-red-400' : 'border-stone-700 focus:border-amber-300'}`}
                    />
                    <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-stone-400">đ</span>
                  </div>
                  {show('custom') && <p className="mt-1 text-xs text-red-300">{show('custom')}</p>}
                </div>
              )}
              {show('option') && <p className="text-xs text-red-300">{show('option')}</p>}
            </fieldset>

            <label className="flex flex-col gap-1.5">
              <span className="text-xs font-bold uppercase tracking-[0.08em] text-stone-300">2. Nguyện vọng xếp phiên</span>
              <select
                value={schedule}
                disabled={!unsold}
                onChange={(e) => setSchedule(e.target.value as RelistSchedule)}
                className="h-11 rounded-lg border border-stone-700 bg-[#03111c] px-3 text-sm text-stone-100 focus:border-amber-300 focus:outline-none [color-scheme:dark]"
              >
                {SCHEDULES.map((s) => (
                  <option key={s.value} value={s.value}>
                    {s.label}
                  </option>
                ))}
              </select>
            </label>

            <label className="flex flex-col gap-1.5">
              <span className="flex justify-between text-xs font-bold uppercase tracking-[0.08em] text-stone-300">
                3. Ghi chú cho bộ phận đấu giá <span className="font-normal normal-case tracking-normal text-stone-500">Tuỳ chọn</span>
              </span>
              <textarea
                rows={3}
                maxLength={500}
                value={note}
                disabled={!unsold}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Ví dụ: Muốn giữ ảnh chụp cận cảnh khoá cài; ưu tiên mở phiên khung tối…"
                className="resize-y rounded-lg border border-stone-700 bg-[#03111c] px-3 py-2.5 text-sm leading-6 text-stone-100 placeholder:text-stone-500 focus:border-amber-300 focus:outline-none"
              />
            </label>

            <label className={`flex items-start gap-3 rounded-xl border p-4 text-sm leading-6 ${show('agree') ? 'border-red-400/60' : 'border-white/5'} bg-[#03111c]`}>
              <input type="checkbox" checked={agree} disabled={!unsold} onChange={(e) => setAgree(e.target.checked)} className="mt-1 size-4 accent-[#74dce5]" />
              <span className="text-stone-300">
                Tôi hiểu yêu cầu này được bộ phận đấu giá xem xét thủ công và phản hồi lịch phiên trong <b className="text-stone-50">24 giờ làm việc</b>; không có cam kết tự động mở bán lại ngay.
              </span>
            </label>
            {show('agree') && <p className="-mt-3 text-xs text-red-300">{show('agree')}</p>}

            {option && unsold && (
              <p className="flex items-center justify-between gap-3 rounded-lg bg-amber-300/[0.06] px-4 py-3 text-sm">
                <span className="text-stone-300">Giá sàn đề nghị cho phiên sau</span>
                <b className="text-lg text-amber-300">{reserve ? formatDong(reserve) : '—'}</b>
              </p>
            )}
            {error && (
              <p role="alert" className="flex items-center gap-2 text-sm text-red-300">
                <Icon name="error" className="text-base" /> {error}
              </p>
            )}
            <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-between">
              <Link to={`/seller/consignments/${encodeURIComponent(consignmentId)}`} className="nx-ghost inline-flex min-h-11 items-center justify-center gap-2 px-4">
                <Icon name="arrow_back" className="text-lg" /> Quay lại hồ sơ
              </Link>
              <button type="submit" disabled={!unsold || busy} className="nx-gold inline-flex min-h-11 items-center justify-center gap-2 px-5 disabled:opacity-50">
                <Icon name="published_with_changes" className="text-lg" />
                {busy ? 'Đang gửi…' : 'Gửi yêu cầu đấu giá lại'}
              </button>
            </div>
          </form>
        </div>
      </div>

      <section className="flex gap-3 rounded-2xl border border-red-400/20 bg-[#061b2a] p-5 text-sm leading-6 text-stone-300">
        <Icon name="policy" className="text-xl text-red-300" />
        <p>
          <b className="text-red-300">Lưu ý:</b> Đấu giá lại chỉ áp dụng cho lô <b className="text-stone-50">không bán được</b> ở phiên trước. Không áp dụng khi giao dịch không hoàn tất (người thắng
          không thanh toán); trường hợp đó được xử lý theo quy trình tịch thu cọc và chuyển lô cho người kế tiếp.
        </p>
      </section>
    </Shell>
  )
}
