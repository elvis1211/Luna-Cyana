import { useEffect, useMemo, useState } from 'react'
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { SellerLayout } from '../../components/seller/SellerLayout'
import { Banner, PageHeader, Pager, Pill, Select, StatTile } from '../../components/buyer/BuyerUi'
import { btnGhost, btnPrimary, inputCls, relativeDay } from '../../components/buyer/buyerStyles'
import { FallbackImg } from '../../components/guest/LunaCards'
import { EmptyBlock } from '../../components/guest/LunaUi'
import { Icon } from '../../components/common/Icon'
import { consignmentHref } from '../../components/seller/dashboard/dashboardData'
import { CONSIGNMENT_STATUS } from '../../components/seller-product/consignmentLabels'
import { getErrorMessage } from '../../services/apiError'
import { consignmentService } from '../../services/consignmentService'
import type { ConsignmentServiceType, ConsignmentStatus, ConsignmentSummary } from '../../types/consignment'

const PAGE_SIZE = 10
const STATUS_ORDER: ConsignmentStatus[] = ['SUBMITTED', 'PROPOSED', 'REVISION_REQUESTED', 'ACCEPTED', 'FEE_PAID', 'INBOUND_CREATED', 'RECEIVED', 'DISCREPANCY', 'SCHEDULED', 'UNSOLD', 'WITHDRAWN', 'REJECTED']
/** Trạng thái cần người bán ra tay */
const ACTION: ConsignmentStatus[] = ['PROPOSED', 'ACCEPTED', 'INBOUND_CREATED', 'DISCREPANCY', 'UNSOLD', 'NOT_COMPLETED']
const AT_WAREHOUSE: ConsignmentStatus[] = ['INBOUND_CREATED', 'RECEIVED', 'DISCREPANCY']

/** Gợi ý tiến độ + nút thao tác kế tiếp theo trạng thái */
const NEXT: Record<ConsignmentStatus, { hint: string; action: string; sub?: string; icon?: string }> = {
  SUBMITTED: { hint: 'Bộ phận đấu giá đang thẩm định', action: 'Chi tiết' },
  PROPOSED: { hint: 'Hãy xem giá khởi điểm, giá sàn và phí', action: 'Xem & duyệt đề xuất' },
  REVISION_REQUESTED: { hint: 'Chờ chuyên viên rà soát lại giá sàn', action: 'Chi tiết' },
  ACCEPTED: { hint: 'Thanh toán phí để tiếp tục', action: 'Thanh toán phí', icon: 'payments' },
  FEE_PAID: { hint: 'Chờ bộ phận đấu giá lên lịch', action: 'Chi tiết' },
  INBOUND_CREATED: { hint: 'Đóng gói và bàn giao cho đơn vị vận chuyển', action: 'Gửi hàng về kho', sub: '/inbound', icon: 'local_shipping' },
  RECEIVED: { hint: 'Kho đã nhận, bộ phận đấu giá đang kiểm tra hàng', action: 'Chi tiết' },
  VERIFIED: { hint: 'Hàng khớp hồ sơ, chờ xếp lịch phiên', action: 'Chi tiết' },
  DISCREPANCY: { hint: 'Kho phát hiện sai khác so với hồ sơ', action: 'Xem biên bản', sub: '/inbound', icon: 'find_in_page' },
  SCHEDULED: { hint: 'Phiên đã được xếp lịch', action: 'Xem phiên', icon: 'gavel' },
  UNSOLD: { hint: 'Không đạt giá sàn: chọn tái đấu giá hoặc đóng hồ sơ', action: 'Quyết định', sub: '/relist', icon: 'replay' },
  NOT_COMPLETED: { hint: 'Người thắng không thanh toán: chọn tái đấu giá hoặc đóng hồ sơ', action: 'Quyết định', sub: '/relist', icon: 'replay' },
  CLOSED: { hint: 'Bạn chọn không tái đấu giá, hồ sơ đã đóng', action: 'Chi tiết' },
  WITHDRAWN: { hint: 'Bạn đã rút hồ sơ', action: 'Đã đóng' },
  REJECTED: { hint: 'Bộ phận đấu giá không nhận ký gửi, xem lý do trong chi tiết', action: 'Xem lý do' },
}

const SORTS = {
  updated: { label: 'Mới cập nhật nhất', cmp: (a: ConsignmentSummary, b: ConsignmentSummary) => Date.parse(b.updated_at) - Date.parse(a.updated_at) },
  created: { label: 'Ngày tạo mới nhất', cmp: (a: ConsignmentSummary, b: ConsignmentSummary) => Date.parse(b.created_at) - Date.parse(a.created_at) },
} as const
type SortKey = keyof typeof SORTS

/** Quản lý ký gửi đấu giá (Quản_lí_đấu_giá_seller.html) */
export function SellerConsignmentsPage() {
  return (
    <SellerLayout title="Ký gửi đấu giá">
      <Consignments />
    </SellerLayout>
  )
}

function Consignments() {
  const location = useLocation()
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const service = (['ONLINE', 'PREMIUM'] as const).find((s) => s === params.get('goi')) ?? ''
  const rawStatus = params.get('trang-thai')
  const status = rawStatus === 'action' || STATUS_ORDER.includes(rawStatus as ConsignmentStatus) ? rawStatus! : (params.get('loc') === 'action' ? 'action' : '')
  const keyword = (params.get('q') ?? '').trim().toLowerCase()
  const sort: SortKey = params.get('sx') === 'created' ? 'created' : 'updated'
  const page = Math.max(1, Number(params.get('page')) || 1)
  const [draft, setDraft] = useState(params.get('q') ?? '')
  const [rows, setRows] = useState<ConsignmentSummary[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [reload, setReload] = useState(0)
  const [notice, setNotice] = useState<string | null>(() => (location.state as { notice?: string } | null)?.notice ?? null)

  useEffect(() => {
    if ((location.state as { notice?: string } | null)?.notice) navigate(`${location.pathname}${location.search}`, { replace: true, state: null })
  }, [location, navigate])

  useEffect(() => {
    let alive = true
    consignmentService.listConsignments().then(
      (res) => { if (alive) { setRows(res.data); setError(null) } },
      (cause) => alive && setError(getErrorMessage(cause)),
    )
    return () => { alive = false }
  }, [reload])

  const byService = useMemo(() => (rows ?? []).filter((r) => !service || r.service_type === service), [rows, service])
  const filtered = useMemo(
    () => byService
      .filter((r) => (!status ? true : status === 'action' ? ACTION.includes(r.status) : r.status === status))
      .filter((r) => !keyword || r.consignment_id.toLowerCase().includes(keyword) || r.product_name.toLowerCase().includes(keyword))
      .sort(SORTS[sort].cmp),
    [byService, status, keyword, sort],
  )
  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE))
  const current = Math.min(page, totalPages)
  const shown = filtered.slice((current - 1) * PAGE_SIZE, current * PAGE_SIZE)
  const count = (pred: (r: ConsignmentSummary) => boolean, list = rows ?? []) => list.filter(pred).length

  function update(changes: Record<string, string | undefined>) {
    const next = new URLSearchParams(params)
    next.delete('loc')
    Object.entries(changes).forEach(([k, v]) => (v ? next.set(k, v) : next.delete(k)))
    if (!('page' in changes)) next.delete('page')
    setParams(next)
  }
  const reset = () => { setDraft(''); setParams({}) }

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        trail={['Kênh người bán', 'Ký gửi đấu giá']}
        title="Quản lý ký gửi đấu giá"
        text="Theo dõi thẩm định, phản hồi đề xuất giá và điều phối hành trình hiện vật về kho tới khi lên phiên."
        aside={
          <div className="flex flex-wrap gap-2">
            <Link to="/huong-dan/nguoi-ban" className={btnGhost}>Quy định & biểu phí<Icon name="arrow_forward" className="text-base" /></Link>
            <Link to="/seller/inventory?kho=CONSIGNMENT" className={btnPrimary}><Icon name="add" className="text-base" />Đăng ký ký gửi mới</Link>
          </div>
        }
      />

      {notice && <Banner tone="ok" icon="check_circle" action={<button type="button" onClick={() => setNotice(null)} className={btnGhost}>Đóng</button>}>{notice}</Banner>}

      {error ? (
        <EmptyBlock icon="cloud_off" title="Không tải được hồ sơ ký gửi" text={error}>
          <button type="button" onClick={() => { setError(null); setReload((k) => k + 1) }} className={btnPrimary}>Thử lại</button>
        </EmptyBlock>
      ) : !rows ? (
        <div className="flex flex-col gap-3">{Array.from({ length: 4 }, (_, i) => <div key={i} className="h-20 rounded-luna bg-luna-elevated/50 motion-safe:animate-pulse" />)}</div>
      ) : rows.length === 0 ? (
        <EmptyBlock icon="auto_awesome_motion" title="Bạn chưa có yêu cầu ký gửi nào" text="Đưa hiện vật tiếp cận người sưu tầm qua đấu giá: chọn sản phẩm đã duyệt trong kho ký gửi rồi bấm Đăng ký ký gửi.">
          <Link to="/seller/inventory?kho=CONSIGNMENT" className={btnPrimary}><Icon name="add" className="text-base" />Tạo yêu cầu ký gửi đầu tiên</Link>
        </EmptyBlock>
      ) : (
        <>
          <section aria-label="Tổng quan ký gửi" className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
            <StatTile label="Tổng yêu cầu" icon="inventory_2" value={rows.length} sub="hiện vật ký gửi" />
            <StatTile label="Cần phản hồi ngay" icon="gavel" tone={count((r) => r.status === 'PROPOSED') ? 'alert' : 'cyan'} value={count((r) => r.status === 'PROPOSED')} sub="Đề xuất mới chờ bạn duyệt" action={count((r) => ACTION.includes(r.status)) ? <button type="button" onClick={() => update({ 'trang-thai': 'action' })} className="shrink-0 text-luna-primary hover:underline">Lọc</button> : undefined} />
            <StatTile label="Ở kho & vận chuyển" icon="local_shipping" value={count((r) => AT_WAREHOUSE.includes(r.status))} sub="Gói Premium" />
            <StatTile label="Đã lên lịch phiên" icon="event_available" value={count((r) => r.status === 'SCHEDULED')} sub="Sắp hoặc đang đấu giá" />
          </section>

          <div className="flex flex-col gap-3">
            <div role="tablist" aria-label="Gói dịch vụ" className="flex flex-wrap gap-2">
              {([['', 'Tất cả'], ['ONLINE', 'Online · bạn giữ hàng'], ['PREMIUM', 'Premium · gửi kho Luna Cyana']] as [ConsignmentServiceType | '', string][]).map(([k, label]) => (
                <button
                  key={k || 'all'}
                  type="button"
                  role="tab"
                  aria-selected={service === k}
                  onClick={() => update({ goi: k || undefined })}
                  className={`flex items-center gap-2 rounded-full border px-4 py-1.5 text-sm font-medium transition-colors ${service === k ? 'border-luna-primary bg-luna-primary/10 text-luna-primary' : 'border-luna-line text-luna-body hover:text-luna-text'}`}
                >
                  {label}<span className="luna-num rounded-full bg-luna-elevated px-1.5 text-[11px]">{k ? count((r) => r.service_type === k) : rows.length}</span>
                </button>
              ))}
            </div>
            <div className="flex flex-col gap-2 lg:flex-row">
              <form role="search" onSubmit={(e) => { e.preventDefault(); update({ q: draft.trim() || undefined }) }} className="relative min-w-0 flex-1">
                <Icon name="search" className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-lg text-luna-input-ink/60" />
                <input type="search" value={draft} onChange={(e) => setDraft(e.target.value)} aria-label="Tìm hồ sơ ký gửi" placeholder="Tìm theo mã ký gửi (KG-…) hoặc tên hiện vật…" className={`${inputCls} !pl-10`} />
              </form>
              <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] gap-2 sm:flex">
                <Select label="Trạng thái" value={status} onChange={(v) => update({ 'trang-thai': v || undefined })}>
                  <option value="">Tất cả trạng thái ({byService.length})</option>
                  <option value="action">Cần bạn xử lý ({count((r) => ACTION.includes(r.status), byService)})</option>
                  {STATUS_ORDER.map((s) => <option key={s} value={s}>{CONSIGNMENT_STATUS[s].label} ({count((r) => r.status === s, byService)})</option>)}
                </Select>
                <Select label="Sắp xếp" value={sort} onChange={(v) => update({ sx: v === 'created' ? v : undefined })}>
                  {(Object.keys(SORTS) as SortKey[]).map((k) => <option key={k} value={k}>{SORTS[k].label}</option>)}
                </Select>
                <button type="button" onClick={reset} aria-label="Đặt lại bộ lọc" title="Đặt lại bộ lọc" className={`${btnGhost} justify-center`}><Icon name="restart_alt" className="text-lg" /></button>
              </div>
            </div>
          </div>

          {shown.length === 0 ? (
            <EmptyBlock icon="filter_alt_off" title="Không có hồ sơ nào khớp bộ lọc" text="Thử đổi từ khoá, gói dịch vụ hoặc trạng thái.">
              <button type="button" onClick={reset} className={btnPrimary}>Đặt lại bộ lọc</button>
            </EmptyBlock>
          ) : (
            <>
              <div className="overflow-hidden rounded-luna border border-luna-line bg-luna-elevated/40">
                <div className="hidden grid-cols-[110px_minmax(0,2.2fr)_120px_minmax(0,1.8fr)_120px_190px] gap-4 border-b border-luna-line px-5 py-3 text-[11px] font-semibold uppercase tracking-wider text-luna-body lg:grid">
                  <span>Mã ký gửi</span><span>Hiện vật</span><span>Hình thức</span><span>Trạng thái & tiến độ</span><span>Cập nhật</span><span className="text-right">Thao tác kế tiếp</span>
                </div>
                <ul className="divide-y divide-luna-line/60">
                  {shown.map((r) => <Row key={r.consignment_id} r={r} />)}
                </ul>
              </div>
              <Pager page={current} totalPages={totalPages} total={filtered.length} shown={shown.length} size={PAGE_SIZE} unit="hồ sơ ký gửi" onChange={(p) => update({ page: String(p) })} />
            </>
          )}
        </>
      )}
    </div>
  )
}

function Row({ r }: { r: ConsignmentSummary }) {
  const st = CONSIGNMENT_STATUS[r.status]
  const next = NEXT[r.status]
  const urgent = ACTION.includes(r.status)
  const closed = r.status === 'WITHDRAWN' || r.status === 'REJECTED'
  const href = consignmentHref(r.consignment_id, next.sub)
  return (
    <li className={`grid grid-cols-[56px_minmax(0,1fr)] gap-x-4 gap-y-3 px-4 py-4 sm:px-5 lg:grid-cols-[110px_minmax(0,2.2fr)_120px_minmax(0,1.8fr)_120px_190px] lg:items-center ${urgent ? 'bg-luna-primary/[0.03]' : ''} ${closed ? 'opacity-60' : ''}`}>
      <span className="luna-num hidden text-sm font-semibold text-luna-text lg:block">{r.consignment_id}</span>
      <div className="row-span-2 size-14 overflow-hidden rounded-luna-sm bg-luna-elevated lg:hidden"><FallbackImg src={r.cover_url} categoryName="" alt="" /></div>
      <div className="flex min-w-0 items-center gap-3">
        <div className="hidden size-12 shrink-0 overflow-hidden rounded-luna-sm bg-luna-elevated lg:block"><FallbackImg src={r.cover_url} categoryName="" alt="" /></div>
        <div className="min-w-0">
          <p className="luna-num text-xs text-luna-body lg:hidden">{r.consignment_id}</p>
          <Link to={consignmentHref(r.consignment_id)} className="line-clamp-2 font-semibold text-luna-text hover:text-luna-primary">{r.product_name}</Link>
          <p className="mt-0.5 text-xs text-luna-body">Gửi {relativeDay(r.created_at)}</p>
        </div>
      </div>
      <div className="col-start-2 flex flex-wrap items-center gap-2 lg:col-start-auto lg:block">
        <Pill tone="mute" icon={r.service_type === 'PREMIUM' ? 'shield' : 'cloud'}>{r.service_type === 'PREMIUM' ? 'Premium' : 'Online'}</Pill>
        <span className="lg:hidden"><Pill tone={st.tone}>{st.label}</Pill></span>
      </div>
      <div className="col-span-2 min-w-0 lg:col-span-1">
        <span className="hidden lg:inline"><Pill tone={st.tone}>{st.label}</Pill></span>
        <p className="mt-1 text-xs text-luna-body">{next.hint}</p>
      </div>
      <p className="hidden text-xs text-luna-body lg:block">{relativeDay(r.updated_at, true)}</p>
      <div className="col-span-2 flex items-center justify-between gap-3 border-t border-luna-line/60 pt-3 lg:col-span-1 lg:justify-end lg:border-0 lg:pt-0">
        <span className="text-xs text-luna-body lg:hidden">Cập nhật {relativeDay(r.updated_at, true)}</span>
        {closed ? (
          <span className="rounded-luna-sm border border-luna-line px-3 py-1.5 text-xs text-luna-body">Đã đóng</span>
        ) : (
          <Link to={href} className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-luna-sm px-3 py-1.5 text-xs font-semibold ${urgent ? 'bg-luna-primary text-luna-on-primary hover:brightness-110' : 'border border-luna-line text-luna-primary hover:border-luna-primary/50'}`}>
            {next.icon && <Icon name={next.icon} className="text-sm" />}{next.action}{!next.icon && <Icon name="chevron_right" className="text-sm" />}
          </Link>
        )}
      </div>
    </li>
  )
}
