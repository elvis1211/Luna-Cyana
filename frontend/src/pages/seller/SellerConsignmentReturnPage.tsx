import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { SellerLayout } from '../../components/seller/SellerLayout'
import { Banner, PageHeader, Pill } from '../../components/buyer/BuyerUi'
import { btnGhost, btnPrimary, relativeDay } from '../../components/buyer/buyerStyles'
import { FallbackImg } from '../../components/guest/LunaCards'
import { EmptyBlock } from '../../components/guest/LunaUi'
import { Icon } from '../../components/common/Icon'
import { consignmentHref } from '../../components/seller/dashboard/dashboardData'
import { getErrorMessage } from '../../services/apiError'
import { consignmentService } from '../../services/consignmentService'
import type { ConsignmentReturnDetail, ConsignmentReturnStatus } from '../../types/consignment'

const POLL_MS = 15_000

const REASON: Record<string, string> = {
  WITHDRAWN: 'Hồ sơ ký gửi đã rút',
  REJECTED: 'Bộ phận đấu giá từ chối sau khi kiểm tra hàng',
  CLOSED: 'Bạn không đấu giá lại',
}

const STAGES: { status: ConsignmentReturnStatus; icon: string; title: string; desc: string }[] = [
  { status: 'PENDING', icon: 'inventory_2', title: 'Kho chuẩn bị hàng', desc: 'Kho lấy hiện vật khỏi vị trí lưu, đóng gói và niêm phong.' },
  { status: 'HANDED_OVER', icon: 'local_shipping', title: 'Đã giao cho GHN', desc: 'Kho bàn giao kiện cho GHN, có mã vận đơn để theo dõi.' },
  { status: 'DELIVERED', icon: 'home_pin', title: 'GHN đã giao tới bạn', desc: 'GHN báo đã giao kiện tới địa chỉ của bạn.' },
  { status: 'RECEIVED', icon: 'task_alt', title: 'Bạn đã nhận hàng', desc: 'Bạn xác nhận đã nhận lại hiện vật, đơn trả hàng đóng.' },
]

const ORDER: ConsignmentReturnStatus[] = ['PENDING', 'HANDED_OVER', 'DELIVERED', 'RECEIVED']

const STATUS_LABEL: Record<ConsignmentReturnStatus, string> = {
  PENDING: 'Kho đang chuẩn bị',
  HANDED_OVER: 'Đang vận chuyển',
  DELIVERED: 'Đã giao tới bạn',
  RECEIVED: 'Đã nhận hàng',
}

/** Theo dõi trả hàng ký gửi Premium về người bán: rút hồ sơ, bị từ chối sau kiểm tra, hoặc không đấu giá lại. */
export function SellerConsignmentReturnPage() {
  const { consignmentId = '' } = useParams()
  return (
    <SellerLayout title="Trả hàng ký gửi">
      <ReturnTracking key={consignmentId} consignmentId={consignmentId} />
    </SellerLayout>
  )
}

function ReturnTracking({ consignmentId }: { consignmentId: string }) {
  const [data, setData] = useState<ConsignmentReturnDetail | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [tick, setTick] = useState(0)
  const [busy, setBusy] = useState(false)
  const [confirming, setConfirming] = useState(false)
  const [actionError, setActionError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    let alive = true
    consignmentService.getConsignmentReturn(consignmentId).then((d) => alive && setData(d), (c) => alive && setLoadError(getErrorMessage(c)))
    return () => { alive = false }
  }, [consignmentId, tick])

  // Đơn đã đóng thì thôi tự cập nhật
  useEffect(() => {
    if (data?.status === 'RECEIVED') return
    const id = window.setInterval(() => setTick((t) => t + 1), POLL_MS)
    return () => window.clearInterval(id)
  }, [data?.status])

  async function confirm() {
    setBusy(true)
    setActionError(null)
    try {
      setData(await consignmentService.confirmReturnReceived(consignmentId))
      setConfirming(false)
      setNotice('Đã xác nhận nhận lại hàng. Đơn trả hàng đã đóng.')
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

  const back = consignmentHref(consignmentId)
  if (loadError && !data) {
    return (
      <EmptyBlock icon="keyboard_return" title="Chưa có đơn trả hàng" text="Đơn trả hàng chỉ có khi hàng ký gửi Premium đã ở kho và được trả về bạn (rút hồ sơ, bị từ chối, hoặc không đấu giá lại).">
        <Link to={back} className={btnPrimary}>Về hồ sơ ký gửi</Link>
      </EmptyBlock>
    )
  }
  if (!data) return <div className="h-96 rounded-luna bg-luna-elevated/50 motion-safe:animate-pulse" aria-busy="true" />

  const stage = ORDER.indexOf(data.status)
  const canConfirm = data.status === 'HANDED_OVER' || data.status === 'DELIVERED'
  const events = [
    { at: data.created_at, title: 'Tạo đơn trả hàng', detail: REASON[data.reason] ?? data.reason },
    data.handed_over_at && { at: data.handed_over_at, title: 'Kho bàn giao cho GHN', detail: data.tracking_code ? `Mã vận đơn ${data.tracking_code}` : 'Đã bàn giao' },
    data.delivered_at && { at: data.delivered_at, title: 'GHN đã giao tới bạn', detail: data.to_address?.line ?? 'Giao tới địa chỉ của bạn' },
    data.received_at && { at: data.received_at, title: 'Bạn xác nhận đã nhận hàng', detail: 'Đơn trả hàng đã đóng' },
  ].filter(Boolean) as { at: string; title: string; detail: string }[]

  return (
    <div className="flex flex-col gap-6">
      <Link to={back} className="flex items-center gap-1.5 self-start text-sm text-luna-body hover:text-luna-primary"><Icon name="arrow_back" className="text-base" />Hồ sơ ký gửi {data.consignment_id}</Link>
      <PageHeader
        trail={['Kênh người bán', 'Ký gửi đấu giá', 'Trả hàng']}
        title="Trả hàng ký gửi về bạn"
        text={
          data.tracking_code ? (
            <span className="flex flex-wrap items-center gap-2">
              Mã vận đơn {data.carrier} <span className="luna-num font-semibold text-luna-text">{data.tracking_code}</span>
              <button type="button" onClick={() => void copy(data.tracking_code!)} className="inline-flex items-center gap-1 rounded-full border border-luna-line px-2 py-0.5 text-xs text-luna-body hover:text-luna-primary">
                <Icon name={copied ? 'check' : 'content_copy'} className="text-sm" />{copied ? 'Đã chép' : 'Sao chép'}
              </button>
            </span>
          ) : 'Kho sẽ nhập mã vận đơn khi bàn giao kiện cho GHN.'
        }
        aside={
          <div className="flex flex-wrap gap-2">
            <Pill tone={data.status === 'RECEIVED' ? 'cyan' : 'mute'} icon={data.status === 'RECEIVED' ? 'task_alt' : 'local_shipping'}>{STATUS_LABEL[data.status]}</Pill>
            {data.status !== 'RECEIVED' && <Pill tone="mute" dot>Tự cập nhật mỗi 15 giây</Pill>}
          </div>
        }
      />

      {notice && <Banner tone="ok" icon="check_circle" action={<button type="button" onClick={() => setNotice(null)} className={btnGhost}>Đóng</button>}>{notice}</Banner>}

      {canConfirm && (
        <section className="flex flex-col gap-4 rounded-luna border border-luna-primary/40 bg-luna-primary/5 p-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex gap-4">
            <span className="grid size-11 shrink-0 place-items-center rounded-full bg-luna-primary/15 text-luna-primary"><Icon name="inventory" className="text-2xl" /></span>
            <div>
              <h2 className="text-lg font-semibold text-luna-text">{data.status === 'DELIVERED' ? 'GHN báo đã giao kiện tới bạn' : 'Kiện đang trên đường về'}</h2>
              <p className="mt-1 text-sm leading-relaxed text-luna-body">Khi đã nhận và kiểm tra hiện vật, bấm xác nhận để đóng đơn trả hàng.</p>
            </div>
          </div>
          <button type="button" onClick={() => { setActionError(null); setConfirming(true) }} className={`${btnPrimary} shrink-0`}><Icon name="task_alt" className="text-base" />Tôi đã nhận được hàng</button>
        </section>
      )}

      <section aria-labelledby="stages-title" className="rounded-luna border border-luna-line bg-luna-elevated/50 p-5 sm:p-6">
        <h2 id="stages-title" className="mb-4 text-lg font-semibold text-luna-text">Hành trình trả hàng</h2>
        <ol className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {STAGES.map((s, i) => {
            const done = i < stage || (i === stage && data.status === 'RECEIVED')
            const current = i === stage && data.status !== 'RECEIVED'
            return (
              <li key={s.status} aria-current={current ? 'step' : undefined} className={`flex flex-col gap-2 rounded-luna-sm border p-4 ${current ? 'border-luna-primary/50 bg-luna-primary/5' : done ? 'border-luna-line bg-luna-surface/50' : 'border-luna-line opacity-60'}`}>
                <span className="flex items-center justify-between">
                  <span className={`grid size-8 place-items-center rounded-full ${done ? 'bg-luna-primary text-luna-on-primary' : current ? 'text-luna-primary ring-2 ring-luna-primary' : 'bg-luna-elevated text-luna-body'}`}>
                    <Icon name={done ? 'check' : s.icon} className="text-base" />
                  </span>
                  <span className={`text-[11px] font-semibold uppercase tracking-wider ${current ? 'text-luna-primary' : 'text-luna-body'}`}>{current ? 'Hiện tại' : done ? 'Xong' : `Bước ${i + 1}`}</span>
                </span>
                <span className="font-semibold text-luna-text">{s.title}</span>
                <span className="text-xs leading-relaxed text-luna-body">{s.desc}</span>
              </li>
            )
          })}
        </ol>
      </section>

      <div className="grid items-start gap-6 lg:grid-cols-12">
        <div className="flex min-w-0 flex-col gap-6 lg:col-span-7">
          <section className="flex flex-col gap-4 rounded-luna border border-luna-line bg-luna-elevated/50 p-5 sm:flex-row">
            <div className="aspect-square w-full shrink-0 overflow-hidden rounded-luna-sm bg-luna-elevated sm:w-36"><FallbackImg src={data.cover_url} categoryName="" alt="" /></div>
            <div className="min-w-0">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-luna-body">Hiện vật trả về</p>
              <h2 className="mt-1 text-lg font-semibold text-luna-text">{data.product_name}</h2>
              <dl className="mt-3 grid gap-2 text-sm sm:grid-cols-2">
                <div className="rounded-luna-sm bg-luna-surface/50 px-3 py-2"><dt className="text-xs text-luna-body">Lý do trả</dt><dd className="font-semibold text-luna-text">{REASON[data.reason] ?? data.reason}</dd></div>
                <div className="rounded-luna-sm bg-luna-surface/50 px-3 py-2"><dt className="text-xs text-luna-body">Phí vận chuyển</dt><dd className="font-semibold text-luna-text">{data.shipping_paid_by === 'SELLER' ? 'Bạn chịu phí ship' : 'Luna Cyana chịu phí ship'}</dd></div>
              </dl>
            </div>
          </section>

          <section className="rounded-luna border border-luna-line bg-luna-elevated/50 p-5">
            <h2 className="flex items-center gap-2 text-base font-semibold text-luna-text"><Icon name="route" className="text-xl text-luna-primary" />Tuyến giao nhận</h2>
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <div className="rounded-luna-sm border border-luna-line bg-luna-surface/50 p-4">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-luna-body">Điểm gửi</p>
                <p className="mt-1 text-sm font-semibold text-luna-text">{data.from_warehouse ?? 'Kho Luna Cyana'}</p>
                <p className="mt-0.5 text-xs text-luna-body">Đơn vị vận chuyển: {data.carrier}</p>
              </div>
              <div className="rounded-luna-sm border border-luna-primary/30 bg-luna-primary/5 p-4">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-luna-primary">Điểm nhận</p>
                {data.to_address ? (
                  <>
                    <p className="mt-1 text-sm font-semibold text-luna-text">{data.to_address.receiver_name}</p>
                    <p className="mt-0.5 text-sm leading-relaxed text-luna-body">{data.to_address.line}</p>
                    <p className="luna-num mt-1 text-xs text-luna-body">SĐT: {data.to_address.receiver_phone}</p>
                  </>
                ) : (
                  <p className="mt-1 text-sm text-luna-body">Bạn chưa có địa chỉ mặc định. <Link to="/seller/profile" className="font-semibold text-luna-primary hover:underline">Thêm địa chỉ</Link> để kho gửi trả đúng nơi.</p>
                )}
              </div>
            </div>
          </section>
        </div>

        <section className="rounded-luna border border-luna-line bg-luna-elevated/50 p-5 lg:col-span-5">
          <h2 className="flex items-center gap-2 text-base font-semibold text-luna-text"><Icon name="timeline" className="text-xl text-luna-primary" />Cập nhật trạng thái</h2>
          <ol className="mt-4 flex flex-col gap-4 border-l border-luna-line pl-5">
            {[...events].reverse().map((e, i) => (
              <li key={e.at + e.title} className="relative">
                <span aria-hidden className={`absolute -left-[26px] top-1.5 size-2.5 rounded-full ${i === 0 ? 'bg-luna-primary' : 'bg-luna-body'}`} />
                <p className="flex flex-wrap justify-between gap-2 text-sm font-semibold">
                  <span className="text-luna-text">{e.title}</span>
                  <span className="text-xs font-normal text-luna-body">{relativeDay(e.at, true)}</span>
                </p>
                <p className="mt-0.5 text-xs leading-relaxed text-luna-body">{e.detail}</p>
              </li>
            ))}
          </ol>
        </section>
      </div>

      {confirming && (
        <div className="luna fixed inset-0 z-[60] flex items-center justify-center bg-luna-scrim/80 p-4" role="dialog" aria-modal="true" aria-labelledby="confirm-title">
          <div className="w-full max-w-md rounded-luna border border-luna-line bg-luna-card p-6">
            <h2 id="confirm-title" className="text-lg font-semibold text-luna-text">Xác nhận đã nhận lại hàng?</h2>
            <p className="mt-2 text-sm leading-relaxed text-luna-body">Chỉ xác nhận khi bạn đã nhận và kiểm tra hiện vật <b className="text-luna-text">{data.product_name}</b>. Sau khi xác nhận, đơn trả hàng sẽ đóng.</p>
            {actionError && <p role="alert" className="mt-3 rounded-luna-sm border border-luna-danger/40 bg-luna-danger-fill/40 px-3 py-2 text-sm text-luna-danger">{actionError}</p>}
            <div className="mt-5 flex justify-end gap-2">
              <button type="button" onClick={() => setConfirming(false)} disabled={busy} className={btnGhost}>Huỷ</button>
              <button type="button" onClick={() => void confirm()} disabled={busy} className={btnPrimary}>{busy ? 'Đang xác nhận…' : 'Đã nhận hàng'}</button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
