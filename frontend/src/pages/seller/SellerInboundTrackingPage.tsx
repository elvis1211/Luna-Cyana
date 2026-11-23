import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { SellerLayout } from '../../components/seller/SellerLayout'
import { Banner, PageHeader, Pill } from '../../components/buyer/BuyerUi'
import { btnGhost, btnPrimary, relativeDay } from '../../components/buyer/buyerStyles'
import { FallbackImg } from '../../components/guest/LunaCards'
import { EmptyBlock } from '../../components/guest/LunaUi'
import { money } from '../../components/guest/lunaFormat'
import { Icon } from '../../components/common/Icon'
import { NoteDialog } from '../../components/seller/consignment/ConsignmentParts'
import { consignmentHref } from '../../components/seller/dashboard/dashboardData'
import { getErrorMessage } from '../../services/apiError'
import { consignmentService } from '../../services/consignmentService'
import type { ConsignmentDetail, InboundOrder } from '../../types/consignment'

const POLL_MS = 15_000

const STAGES = [
  { icon: 'receipt_long', title: 'Đã tạo đơn gửi kho', desc: 'Tự động tạo sau khi bạn trả phí dịch vụ ký gửi.' },
  { icon: 'local_shipping', title: 'Đang vận chuyển', desc: 'Đơn vị vận chuyển lấy hàng và đưa kiện về kho.' },
  { icon: 'warehouse', title: 'Đã đến kho', desc: 'Kiện được bàn giao tại cửa nhập kho Luna Cyana.' },
  { icon: 'fact_check', title: 'Xác nhận nhận thực tế', desc: 'Kho mở niêm phong dưới camera, đối chiếu với hồ sơ.' },
]

/** Bước hiện tại 0–3; bước 3 có thể dừng khi có sai lệch */
function stageOf(inb: InboundOrder): number {
  if (inb.status === 'RECEIVED' || inb.status === 'DISCREPANCY') return 3
  if (inb.status === 'ARRIVED') return 2
  return inb.status === 'IN_TRANSIT' ? 1 : 0
}

/** Theo dõi đơn gửi hàng về kho của ký gửi Premium; phản hồi khi kho báo sai lệch (BR-CON-04). */
export function SellerInboundTrackingPage() {
  const { consignmentId = '' } = useParams()
  return (
    <SellerLayout title="Gửi hàng về kho">
      <Inbound key={consignmentId} consignmentId={consignmentId} />
    </SellerLayout>
  )
}

function Inbound({ consignmentId }: { consignmentId: string }) {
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
    let alive = true
    consignmentService.getConsignment(consignmentId).then((d) => alive && setData(d), (c) => alive && setLoadError(getErrorMessage(c)))
    return () => { alive = false }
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
      // v0.8 mục 5.6: ý kiến của Seller chỉ để bộ phận đấu giá tham khảo; AUCTION quyết định khớp / điều chỉnh / rút / từ chối
      setNotice('Đã gửi ý kiến. Bộ phận đấu giá sẽ kiểm tra hàng và quyết định: khớp hồ sơ, gửi báo giá điều chỉnh, rút hoặc từ chối.')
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
      <EmptyBlock icon="cloud_off" title="Không tải được hồ sơ ký gửi" text={loadError}>
        <Link to="/seller/consignments" className={btnPrimary}>Về danh sách ký gửi</Link>
      </EmptyBlock>
    )
  }
  if (!data) return <div className="h-96 rounded-luna bg-luna-elevated/50 motion-safe:animate-pulse" aria-busy="true" />

  const back = consignmentHref(consignmentId)
  const inb = data.inbound
  if (!inb) {
    return (
      <EmptyBlock icon="local_shipping" title="Chưa có đơn gửi kho" text="Đơn gửi kho chỉ được tạo cho dịch vụ ký gửi Premium sau khi bạn thanh toán phí dịch vụ.">
        <Link to={back} className={btnPrimary}>Về hồ sơ ký gửi</Link>
      </EmptyBlock>
    )
  }

  const stage = stageOf(inb)
  const flagged = inb.status === 'DISCREPANCY'
  const disc = inb.discrepancy ?? null
  const proposal = data.proposals.find((p) => p.status === 'ACCEPTED') ?? data.proposals[data.proposals.length - 1]

  return (
    <div className="flex flex-col gap-6">
      <Link to={back} className="flex items-center gap-1.5 self-start text-sm text-luna-body hover:text-luna-primary"><Icon name="arrow_back" className="text-base" />Hồ sơ ký gửi {data.consignment_id}</Link>
      <PageHeader
        trail={['Kênh người bán', 'Ký gửi đấu giá', 'Gửi hàng về kho']}
        title="Vận chuyển hiện vật về kho"
        text={
          <span className="flex flex-wrap items-center gap-2">
            Mã vận đơn <span className="luna-num font-semibold text-luna-text">{inb.tracking_code}</span>
            <button type="button" onClick={() => void copy(inb.tracking_code)} className="inline-flex items-center gap-1 rounded-full border border-luna-line px-2 py-0.5 text-xs text-luna-body hover:text-luna-primary">
              <Icon name={copied ? 'check' : 'content_copy'} className="text-sm" />{copied ? 'Đã chép' : 'Sao chép'}
            </button>
          </span>
        }
        aside={
          <div className="flex flex-wrap gap-2">
            {inb.insured_value != null && <Pill tone="cyan" icon="verified_user">Bảo hiểm {money(inb.insured_value)}</Pill>}
            <Pill tone="mute" dot>Tự cập nhật mỗi 15 giây</Pill>
          </div>
        }
      />

      {notice && <Banner tone="ok" icon="check_circle" action={<button type="button" onClick={() => setNotice(null)} className={btnGhost}>Đóng</button>}>{notice}</Banner>}

      <Banner tone="info" icon="info" title="Nhập kho gồm 2 bước">
        Kiện đến kho chưa phải là đã nhập kho. Hiện vật chỉ được ghi nhận sau khi nhân viên kho mở niêm phong dưới camera và đối chiếu với hồ sơ đã duyệt.
      </Banner>

      {flagged && disc && (
        <section aria-labelledby="disc-title" className="flex flex-col gap-4 rounded-luna border border-luna-danger/40 bg-luna-danger-fill/40 p-5 sm:p-6 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex gap-4">
            <span className="grid size-11 shrink-0 place-items-center rounded-full bg-luna-danger/15 text-luna-danger"><Icon name="warning" className="text-2xl" /></span>
            <div>
              <h2 id="disc-title" className="flex flex-wrap items-center gap-2 text-lg font-semibold text-luna-text">Phát hiện sai khác khi nhận hàng<Pill tone="alert">Chờ bộ phận đấu giá kiểm tra</Pill></h2>
              <p className="mt-1 text-sm leading-relaxed text-luna-body">{inb.discrepancy_report}</p>
              <p className="mt-2 text-xs text-luna-muted">Người lập biên bản: {disc.inspector} · {relativeDay(disc.reported_at, true)}</p>
            </div>
          </div>
          {disc.seller_response ? (
            <p className="text-sm text-luna-text lg:max-w-xs">Bạn đã gửi ý kiến ({disc.seller_response === 'ACCEPT' ? 'đồng ý với biên bản' : 'không đồng ý với biên bản'}){disc.responded_at ? ` ${relativeDay(disc.responded_at, true)}` : ''}. Bộ phận đấu giá sẽ quyết định.</p>
          ) : (
            <div className="flex shrink-0 flex-wrap gap-2">
              {disc.photos.length > 0 && <button type="button" onClick={() => setPreview(disc.photos[0])} className={btnGhost}><Icon name="visibility" className="text-base" />Xem ảnh đối chiếu</button>}
              <button type="button" onClick={() => { setActionError(null); setDialog('DISPUTE') }} className="inline-flex items-center gap-2 rounded-luna-sm border border-luna-danger/50 px-4 py-2.5 text-sm font-semibold text-luna-danger hover:bg-luna-danger/10">Không đồng ý</button>
              <button type="button" onClick={() => { setActionError(null); setDialog('ACCEPT') }} className={btnPrimary}>Đồng ý với biên bản</button>
            </div>
          )}
        </section>
      )}

      <section aria-labelledby="stages-title" className="rounded-luna border border-luna-line bg-luna-elevated/50 p-5 sm:p-6">
        <h2 id="stages-title" className="mb-4 text-lg font-semibold text-luna-text">Hành trình gửi kho</h2>
        <ol className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {STAGES.map((s, i) => {
            const done = i < stage || (i === stage && inb.status === 'RECEIVED')
            const current = i === stage && inb.status !== 'RECEIVED'
            const stopped = current && flagged
            return (
              <li key={s.title} className={`flex flex-col gap-2 rounded-luna-sm border p-4 ${stopped ? 'border-luna-danger/50 bg-luna-danger-fill/30' : current ? 'border-luna-primary/50 bg-luna-primary/5' : done ? 'border-luna-line bg-luna-surface/50' : 'border-luna-line opacity-60'}`}>
                <span className="flex items-center justify-between">
                  <span className={`grid size-8 place-items-center rounded-full ${stopped ? 'bg-luna-danger text-luna-on-primary' : done ? 'bg-luna-primary text-luna-on-primary' : current ? 'text-luna-primary ring-2 ring-luna-primary' : 'bg-luna-elevated text-luna-body'}`}>
                    <Icon name={stopped ? 'priority_high' : done ? 'check' : s.icon} className="text-base" />
                  </span>
                  <span className={`text-[11px] font-semibold uppercase tracking-wider ${stopped ? 'text-luna-danger' : current ? 'text-luna-primary' : 'text-luna-body'}`}>{stopped ? 'Tạm dừng' : current ? 'Hiện tại' : done ? 'Xong' : `Bước ${i + 1}`}</span>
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
              <p className="text-[11px] font-semibold uppercase tracking-wider text-luna-body">Hiện vật ký gửi</p>
              <h2 className="mt-1 text-lg font-semibold text-luna-text">{data.product_name}</h2>
              {proposal && (
                <dl className="mt-3 grid grid-cols-2 gap-2 text-sm">
                  <div className="rounded-luna-sm bg-luna-surface/50 px-3 py-2"><dt className="text-xs text-luna-body">Giá trị thị trường</dt><dd className="luna-num font-semibold text-luna-primary">{money(proposal.assessed_market_value)}</dd></div>
                  <div className="rounded-luna-sm bg-luna-surface/50 px-3 py-2"><dt className="text-xs text-luna-body">Giá sàn</dt><dd className="luna-num font-semibold text-luna-text">{money(proposal.reserve_price)}</dd></div>
                </dl>
              )}
            </div>
          </section>

          {(inb.sender || inb.warehouse) && (
            <section className="rounded-luna border border-luna-line bg-luna-elevated/50 p-5">
              <h2 className="flex items-center gap-2 text-base font-semibold text-luna-text"><Icon name="route" className="text-xl text-luna-primary" />Tuyến giao nhận</h2>
              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                {inb.sender && (
                  <div className="rounded-luna-sm border border-luna-line bg-luna-surface/50 p-4">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-luna-body">Điểm gửi</p>
                    <p className="mt-1 text-sm leading-relaxed text-luna-text">{inb.sender.address}</p>
                    <p className="luna-num mt-1 text-xs text-luna-body">SĐT: {inb.sender.phone_masked}</p>
                  </div>
                )}
                {inb.warehouse && (
                  <div className="rounded-luna-sm border border-luna-primary/30 bg-luna-primary/5 p-4">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-luna-primary">Điểm nhận</p>
                    <p className="mt-1 text-sm font-semibold text-luna-text">{inb.warehouse.name}</p>
                    <p className="mt-0.5 text-sm leading-relaxed text-luna-body">{inb.warehouse.address}</p>
                  </div>
                )}
              </div>
            </section>
          )}
        </div>

        <section className="rounded-luna border border-luna-line bg-luna-elevated/50 p-5 lg:col-span-5">
          <h2 className="flex items-center gap-2 text-base font-semibold text-luna-text"><Icon name="timeline" className="text-xl text-luna-primary" />Nhật ký vận hành</h2>
          {inb.events?.length ? (
            <ol className="mt-4 flex flex-col gap-4 border-l border-luna-line pl-5">
              {inb.events.map((e) => (
                <li key={e.at + e.title} className="relative">
                  <span aria-hidden className={`absolute -left-[26px] top-1.5 size-2.5 rounded-full ${e.tone === 'bad' ? 'bg-luna-danger' : e.tone === 'ok' ? 'bg-luna-primary' : 'bg-luna-body'}`} />
                  <p className="flex flex-wrap justify-between gap-2 text-sm font-semibold">
                    <span className={e.tone === 'bad' ? 'text-luna-danger' : 'text-luna-text'}>{e.title}</span>
                    <span className="text-xs font-normal text-luna-body">{relativeDay(e.at, true)}</span>
                  </p>
                  <p className="mt-0.5 text-xs leading-relaxed text-luna-body">{e.detail}</p>
                </li>
              ))}
            </ol>
          ) : (
            <p className="mt-3 text-sm text-luna-body">{inb.status === 'RECEIVED' ? `Kho đã nhận${inb.received_at ? ` ${relativeDay(inb.received_at, true)}` : ''}.` : inb.status === 'ARRIVED' ? 'GHN đã giao kiện tới kho, chờ kho mở kiện và kiểm tra.' : inb.status === 'IN_TRANSIT' ? 'Đang vận chuyển.' : 'Chờ bạn gửi hàng.'}</p>
          )}
        </section>
      </div>

      {dialog && (
        <NoteDialog
          busy={busy}
          error={actionError}
          onCancel={() => setDialog(null)}
          onConfirm={(note) => void respond(dialog, note)}
          title={dialog === 'ACCEPT' ? 'Đồng ý với biên bản' : 'Không đồng ý với biên bản'}
          description="Ý kiến của bạn được gửi tới bộ phận đấu giá để tham khảo khi kiểm tra hàng. Bộ phận đấu giá quyết định: khớp hồ sơ, gửi báo giá điều chỉnh (đồng ý lại không mất phí lần hai), rút (hoàn 80% phí) hoặc từ chối."
          label={dialog === 'ACCEPT' ? 'Ghi chú cho bộ phận đấu giá' : 'Lý do không đồng ý'}
          placeholder={dialog === 'ACCEPT' ? 'Ví dụ: Đồng ý cập nhật mô tả vết mẻ, giữ nguyên giá sàn nếu được…' : 'Ví dụ: Video đóng kiện cho thấy hiện vật nguyên vẹn trước khi giao cho bưu tá…'}
          submitLabel="Gửi ý kiến"
          danger={dialog === 'DISPUTE'}
        />
      )}
      {preview && (
        <div className="luna fixed inset-0 z-[60] flex items-center justify-center bg-luna-bg/90 p-4" role="dialog" aria-modal="true" aria-label="Ảnh sai lệch" onClick={() => setPreview(null)}>
          <img src={preview} alt="Ảnh sai lệch do kho chụp" className="max-h-[80vh] rounded-luna object-contain" />
          <button type="button" aria-label="Đóng" className="absolute right-4 top-4 grid size-10 place-items-center rounded-full bg-luna-card text-luna-text"><Icon name="close" className="text-xl" /></button>
        </div>
      )}
    </div>
  )
}
