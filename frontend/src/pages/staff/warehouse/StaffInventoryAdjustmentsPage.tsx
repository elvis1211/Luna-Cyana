import { useEffect, useState } from 'react'
import { Icon } from '../../../components/common/Icon'
import { Pagination } from '../../../components/common/Pagination'
import { RejectReviewDialog } from '../../../components/staff/common/RejectReviewDialog'
import { AdjustmentForm } from '../../../components/staff/warehouse/AdjustmentForm'
import { ADJ_TYPE } from '../../../components/staff/warehouse/adjustmentConfig'
import { getErrorMessage } from '../../../services/apiError'
import { inventoryAdjustmentService } from '../../../services/inventoryAdjustmentService'
import type { AdjustmentInput, AdjustmentList, AdjustmentStatus, InventoryAdjustment, VaultItem } from '../../../types/inventoryAdjustment'
import { formatViDateTime, pad2 } from '../../../utils/format'

const card = 'rounded-2xl border border-white/5 bg-luna-surface'
const vnd = new Intl.NumberFormat('vi-VN')
const money = (n: number) => `${vnd.format(n)} đ`

const STATUS: Record<AdjustmentStatus, { label: string; cls: string }> = {
  PENDING_L1: { label: 'Chờ duyệt L1', cls: 'border-white/10 bg-luna-card text-luna-text' },
  PENDING_L2: { label: 'Cần người duyệt thứ hai', cls: 'border-luna-warning/50 bg-luna-warning/10 text-luna-warning' },
  APPROVED: { label: 'Đã duyệt', cls: 'border-luna-primary/40 bg-luna-primary/10 text-luna-primary' },
  REJECTED: { label: 'Từ chối', cls: 'border-luna-danger/40 bg-luna-danger-fill/60 text-luna-danger' },
}
const TABS: { id?: AdjustmentStatus; label: string }[] = [
  { label: 'Tất cả' },
  { id: 'PENDING_L1', label: 'Chờ duyệt L1' },
  { id: 'PENDING_L2', label: 'Cần duyệt L2' },
  { id: 'APPROVED', label: 'Đã duyệt' },
  { id: 'REJECTED', label: 'Từ chối' },
]

function Kpi({ label, icon, count, unit, amount, amountLabel, tone }: { label: string; icon: string; count: number | undefined; unit: string; amount: number | undefined; amountLabel: string; tone: 'plain' | 'orange' | 'cyan' | 'coral' }) {
  const color = { plain: 'text-luna-text', orange: 'text-luna-warning', cyan: 'text-luna-primary', coral: 'text-luna-danger' }[tone]
  return (
    <div className={`${card} flex flex-col gap-3 p-5 ${tone === 'orange' ? 'border-luna-warning/30' : ''}`}>
      <div className="flex items-start justify-between gap-3">
        <p className="text-xs font-semibold uppercase tracking-[0.08em] text-luna-text">{label}</p>
        <Icon name={icon} className={`text-xl ${color}`} />
      </div>
      <p className="flex items-baseline gap-2">
        <span className={`text-[2.25rem] font-bold leading-none tabular-nums ${color}`}>{count === undefined ? '–' : pad2(count)}</span>
        <span className="text-sm text-luna-body">{unit}</span>
      </p>
      <p className="flex items-baseline justify-between gap-2 border-t border-white/5 pt-3 text-xs text-luna-muted">
        {amountLabel}
        <b className={`font-mono text-sm ${color}`}>{amount === undefined ? '…' : money(amount)}</b>
      </p>
    </div>
  )
}

function rule(a: InventoryAdjustment) {
  if (a.status === 'APPROVED') {
    if (a.l2) return `Đã duyệt 2 cấp: ${a.l1?.name}, ${a.l2.name}`
    // Không còn bước duyệt (v0.8): điều chỉnh áp dụng ngay bởi người tạo
    return a.l1 ? `Đã duyệt bởi ${a.l1.name}` : `Áp dụng bởi ${a.created_by.name}`
  }
  if (a.status === 'REJECTED') return a.reject_reason ?? 'Bị từ chối'
  if (a.status === 'PENDING_L2') return `L1: ${a.l1?.name} · chờ người thứ hai`
  return a.requires_l2 ? 'Cần 2 người duyệt' : 'Duyệt 1 cấp'
}

/** Điều chỉnh giá trị tồn kho hiện vật (OPERATIONS): tạo yêu cầu có bằng chứng, duyệt 1 hoặc 2 cấp với khoá chéo. */
export function StaffInventoryAdjustmentsPage() {
  const [status, setStatus] = useState<AdjustmentStatus | undefined>()
  const [keyword, setKeyword] = useState('')
  const [page, setPage] = useState(1)
  const [data, setData] = useState<AdjustmentList | null>(null)
  const [items, setItems] = useState<VaultItem[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [tick, setTick] = useState(0)
  const [creating, setCreating] = useState(false)
  const [createError, setCreateError] = useState<string | null>(null)
  const [acting, setActing] = useState<string | null>(null)
  const [rejecting, setRejecting] = useState<InventoryAdjustment | null>(null)
  const [rejectError, setRejectError] = useState<string | null>(null)
  const [notice, setNotice] = useState<{ text: string; error?: boolean } | null>(null)

  useEffect(() => {
    let active = true
    inventoryAdjustmentService
      .listAdjustments({ status, keyword: keyword.trim() || undefined, page })
      .then((d) => {
        if (!active) return
        setData(d)
        setError(null)
      })
      .catch((c) => active && setError(getErrorMessage(c)))
    return () => {
      active = false
    }
  }, [status, keyword, page, tick])

  useEffect(() => {
    inventoryAdjustmentService
      .listVaultItems()
      .then(setItems)
      .catch(() => setItems([]))
  }, [tick])

  useEffect(() => {
    if (!notice) return
    const id = window.setTimeout(() => setNotice(null), 6000)
    return () => window.clearTimeout(id)
  }, [notice])

  async function create(input: AdjustmentInput) {
    setCreating(true)
    setCreateError(null)
    try {
      const res = await inventoryAdjustmentService.createAdjustment(input)
      setNotice({ text: res.status === 'APPROVED'
        ? `Đã điều chỉnh giá trị "${res.item.name}". Thay đổi có hiệu lực ngay và được ghi nhật ký audit.`
        : `Đã gửi yêu cầu điều chỉnh "${res.item.name}". ${res.requires_l2 ? 'Cần 2 người duyệt khác bạn.' : 'Chờ một người khác duyệt.'}` })
      setTick((t) => t + 1)
      return true
    } catch (c) {
      setCreateError(getErrorMessage(c))
      return false
    } finally {
      setCreating(false)
    }
  }

  async function approve(a: InventoryAdjustment) {
    setActing(a.adjustment_id)
    try {
      const res = await inventoryAdjustmentService.approveAdjustment(a.adjustment_id)
      setNotice({ text: res.status === 'PENDING_L2' ? `Đã duyệt L1 "${res.item.name}", chuyển cho người duyệt thứ hai.` : `Đã duyệt điều chỉnh "${res.item.name}" và ghi sổ kho.` })
      setTick((t) => t + 1)
    } catch (c) {
      setNotice({ text: getErrorMessage(c), error: true })
    } finally {
      setActing(null)
    }
  }

  async function reject(reason: string) {
    if (!rejecting) return
    setActing(rejecting.adjustment_id)
    setRejectError(null)
    try {
      await inventoryAdjustmentService.rejectAdjustment(rejecting.adjustment_id, reason)
      setNotice({ text: `Đã từ chối yêu cầu "${rejecting.item.name}".` })
      setRejecting(null)
      setTick((t) => t + 1)
    } catch (c) {
      setRejectError(getErrorMessage(c))
    } finally {
      setActing(null)
    }
  }

  const s = data?.summary
  /** Backend trả ngưỡng null: không có bước duyệt (Đặc tả v0.8 bỏ duyệt kép), ẩn cột và tab L1/L2 */
  const dual = data?.l2_threshold != null
  const pg = data?.pagination

  return (
    <div className="flex flex-col gap-6">
      <header>
        <p className="font-mono text-[11px] uppercase tracking-[0.12em] text-luna-primary">Kho bảo mật Luna Cyana · Vận hành</p>
        <h1 className="bm-ui-title mt-2 text-[2rem] text-luna-text sm:text-[2.5rem]">Điều chỉnh tồn kho hiện vật</h1>
        <p className="mt-1 max-w-3xl text-base text-luna-body">Ghi nhận biến động giá trị do hư hại, phục chế, xuất huỷ hoặc sai lệch kiểm kê của hiện vật trong kho bảo mật.</p>
      </header>

      <section className={`${card} flex items-start gap-4 p-5`}>
        <span aria-hidden className="grid size-11 shrink-0 place-items-center rounded-xl bg-luna-primary/10 text-luna-primary">
          <Icon name="shield" className="text-2xl" />
        </span>
        <div>
          <h2 className="flex flex-wrap items-center gap-2 text-base font-bold text-luna-text">
            Quy tắc kiểm soát rủi ro kho
            {dual && <span className="rounded border border-white/10 bg-luna-card px-1.5 py-0.5 text-[11px] font-semibold text-luna-body">Mức đề xuất</span>}
          </h2>
          {data && data.l2_threshold == null ? (
            // Đặc tả v0.7 bỏ duyệt kép (Sprint 5 mục 3): backend áp dụng điều chỉnh ngay
            <p className="mt-1 text-sm leading-6 text-luna-body">
              Điều chỉnh <b className="text-luna-primary">có hiệu lực ngay</b> khi gửi, không qua bước duyệt. Bắt buộc lý do và bằng chứng; mọi thay đổi được ghi
              nhật ký audit kèm người thực hiện.
            </p>
          ) : (
            <p className="mt-1 text-sm leading-6 text-luna-body">
              Điều chỉnh từ <b className="text-luna-text">{data && data.l2_threshold != null ? money(data.l2_threshold) : '…'}</b> bắt buộc <b className="text-luna-primary">2 người duyệt khác nhau</b>. Người tạo yêu cầu không được
              duyệt; người đã duyệt L1 không được duyệt L2. Giá trị kho chỉ thay đổi khi duyệt đủ cấp.
            </p>
          )}
        </div>
      </section>

      {error && (
        <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-luna-danger/40 bg-luna-danger-fill/70 px-4 py-3 text-sm text-luna-danger">
          <span>Không tải được yêu cầu điều chỉnh. {error}</span>
          <button type="button" onClick={() => setTick((t) => t + 1)} className="font-semibold underline underline-offset-4">
            Thử lại
          </button>
        </div>
      )}

      <section aria-label="Tổng quan" className={`grid grid-cols-1 gap-4 sm:grid-cols-2 ${dual ? 'xl:grid-cols-4' : ''}`}>
        {dual && <Kpi label="Chờ duyệt L1" icon="hourglass_top" tone="plain" count={s?.pending_l1.count} unit="yêu cầu" amount={s?.pending_l1.amount} amountLabel="Tổng giá trị" />}
        {dual && <Kpi label="Cần người duyệt thứ hai" icon="group" tone="orange" count={s?.pending_l2.count} unit="yêu cầu" amount={s?.pending_l2.amount} amountLabel="Giá trị rủi ro cao" />}
        <Kpi label={dual ? 'Đã duyệt hôm nay' : 'Đã áp dụng hôm nay'} icon="verified" tone="cyan" count={s?.approved_today.count} unit="biến động" amount={s?.approved_today.amount} amountLabel="Đã ghi sổ kho" />
        <Kpi label="Từ chối / cần làm lại" icon="cancel" tone="coral" count={s?.rejected.count} unit="yêu cầu" amount={s?.rejected.amount} amountLabel="Thiếu chứng từ" />
      </section>

      <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-[400px_minmax(0,1fr)]">
        <section aria-labelledby="form-title" className={`${card} p-5`}>
          <h2 id="form-title" className="mb-4 flex items-center gap-2 text-lg font-bold text-luna-text">
            <Icon name="edit_note" className="text-xl text-luna-primary" /> Tạo yêu cầu điều chỉnh
          </h2>
          <AdjustmentForm items={items} threshold={data?.l2_threshold ?? null} busy={creating} serverError={createError} onSubmit={create} />
        </section>

        <section aria-labelledby="list-title" className={`${card} min-w-0 overflow-hidden`}>
          <div className="flex flex-col gap-3 border-b border-white/5 p-4">
            <h2 id="list-title" className="sr-only">
              Danh sách yêu cầu
            </h2>
            <div role="tablist" aria-label="Trạng thái" className="flex flex-wrap gap-1.5">
              {TABS.filter((t) => dual || (t.id !== 'PENDING_L1' && t.id !== 'PENDING_L2')).map((t) => (
                <button
                  key={t.label}
                  type="button"
                  role="tab"
                  aria-selected={status === t.id}
                  onClick={() => {
                    setStatus(t.id)
                    setPage(1)
                  }}
                  className={`min-h-9 rounded-lg px-3 text-sm font-semibold ${status === t.id ? 'bg-luna-primary text-luna-on-primary' : 'bg-luna-bg text-luna-body hover:text-luna-text'}`}
                >
                  {t.label} ({data ? data.counts[t.id ?? 'all'] : '…'})
                </button>
              ))}
            </div>
            <div className="relative sm:max-w-sm">
              <Icon name="search" className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-lg text-luna-muted" />
              <input
                type="search"
                value={keyword}
                onChange={(e) => {
                  setKeyword(e.target.value)
                  setPage(1)
                }}
                aria-label="Tìm theo hiện vật hoặc người tạo"
                placeholder="Tìm theo hiện vật, người tạo…"
                className="h-10 w-full rounded-lg border border-white/10 bg-luna-bg pl-10 pr-3 text-sm text-luna-text placeholder:text-luna-muted focus:border-luna-primary/60 focus:outline-none"
              />
            </div>
          </div>

          {!data && !error && <div className="m-4 h-64 animate-pulse rounded-lg bg-white/[0.03]" />}
          {data && data.data.length === 0 && <p className="py-14 text-center text-sm text-luna-muted">Không có yêu cầu nào.</p>}
          <ul className="flex flex-col">
            {data?.data.map((a) => {
              const pending = a.status === 'PENDING_L1' || a.status === 'PENDING_L2'
              const blocked = a.created_by_me ? 'Bạn là người tạo' : a.status === 'PENDING_L2' && a.l1_by_me ? 'Bạn đã duyệt L1' : null
              return (
                <li key={a.adjustment_id} className="grid gap-3 border-b border-white/5 p-4 last:border-b-0 md:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)_minmax(0,1fr)_auto] md:items-center">
                  <div className="flex min-w-0 items-center gap-3">
                    {a.item.image_url && <img src={a.item.image_url} alt="" className="size-11 shrink-0 rounded-lg object-cover" />}
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-luna-text">{a.item.name}</p>
                      <p className="flex items-center gap-1 text-xs text-luna-muted">
                        <Icon name={ADJ_TYPE[a.type].icon} className="text-sm!" /> {ADJ_TYPE[a.type].label}
                      </p>
                      <p className="mt-0.5 line-clamp-1 text-xs text-luna-muted" title={a.reason}>
                        {a.reason}
                      </p>
                    </div>
                  </div>
                  <div className="text-xs">
                    <p className="font-semibold text-luna-text">
                      {a.created_by.name}
                      {a.created_by_me && <span className="text-luna-primary"> (bạn)</span>}
                    </p>
                    <p className="text-luna-muted">{formatViDateTime(a.created_by.at)}</p>
                    <p className="text-luna-muted">{a.evidence.length} tệp bằng chứng</p>
                  </div>
                  <div className="md:text-right">
                    <p className={`font-mono text-lg font-bold ${a.delta < 0 ? 'text-luna-danger' : 'text-luna-success'}`}>
                      {a.delta < 0 ? '−' : '+'}
                      {money(Math.abs(a.delta))}
                    </p>
                    <p className="text-xs text-luna-muted">{rule(a)}</p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 md:flex-col md:items-end">
                    <span className={`inline-flex whitespace-nowrap rounded-full border px-2.5 py-0.5 text-xs font-semibold ${STATUS[a.status].cls}`}>{STATUS[a.status].label}</span>
                    {pending &&
                      (blocked ? (
                        <span className="inline-flex items-center gap-1 text-xs text-luna-muted">
                          <Icon name="lock" className="text-sm!" /> {blocked}
                        </span>
                      ) : (
                        <span className="flex gap-2">
                          <button
                            type="button"
                            disabled={acting !== null}
                            onClick={() => {
                              setRejectError(null)
                              setRejecting(a)
                            }}
                            className="min-h-9 rounded-lg border border-white/10 bg-luna-card px-3 text-sm font-semibold text-luna-text hover:text-luna-danger disabled:opacity-50"
                          >
                            Từ chối
                          </button>
                          <button type="button" disabled={acting !== null} onClick={() => void approve(a)} className="nx-gold min-h-9 whitespace-nowrap px-3 text-sm disabled:opacity-50">
                            {acting === a.adjustment_id ? 'Đang duyệt…' : a.status === 'PENDING_L2' ? 'Duyệt L2' : 'Duyệt L1'}
                          </button>
                        </span>
                      ))}
                  </div>
                </li>
              )
            })}
          </ul>
          {pg && pg.total_items > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/5 px-4 py-3">
              <p className="font-mono text-xs text-luna-muted">
                Hiển thị {(pg.page - 1) * pg.size + 1} – {Math.min(pg.page * pg.size, pg.total_items)} / {pg.total_items} yêu cầu
              </p>
              <Pagination page={pg.page} totalPages={pg.total_pages} onChange={setPage} />
            </div>
          )}
        </section>
      </div>

      <section className={`${card} flex items-start gap-3 p-5 text-sm leading-6 text-luna-body`}>
        <Icon name="gpp_good" className="text-xl text-luna-primary" />
        <p>
          {dual ? (
            <>
              <b className="text-luna-text">Trách nhiệm hiện vật:</b> mọi thay đổi giá trị chỉ được ghi sổ kho sau khi duyệt đủ cấp và cập nhật ngay vào giá trị bảo hiểm của hiện vật. Người duyệt chịu
              trách nhiệm giải trình trước bộ phận giám định.
            </>
          ) : (
            <>
              <b className="text-luna-text">Trách nhiệm hiện vật:</b> điều chỉnh được ghi sổ kho và cập nhật vào giá trị bảo hiểm ngay khi gửi. Người tạo chịu trách nhiệm về lý do và bằng chứng;
              mọi điều chỉnh được lưu nhật ký kèm người làm, thời điểm và giá trị trước sau.
            </>
          )}
        </p>
      </section>

      {notice && (
        <div
          role={notice.error ? 'alert' : 'status'}
          className={`fixed bottom-6 right-6 z-40 flex max-w-sm items-start gap-2 rounded-xl border px-4 py-3 text-sm shadow-[0_16px_40px_rgb(1_10_17/0.6)] ${
            notice.error ? 'border-luna-danger/40 bg-luna-danger-fill text-luna-danger' : 'border-luna-primary/30 bg-luna-card text-luna-text'
          }`}
        >
          <Icon name={notice.error ? 'error' : 'check_circle'} className={`mt-px text-lg ${notice.error ? 'text-luna-danger' : 'text-luna-primary'}`} />
          {notice.text}
        </div>
      )}
      {rejecting && (
        <RejectReviewDialog
          busy={acting !== null}
          error={rejectError}
          onCancel={() => setRejecting(null)}
          onConfirm={(r) => void reject(r)}
          title="Từ chối yêu cầu điều chỉnh"
          description={`${rejecting.item.name}: ${rejecting.delta < 0 ? '−' : '+'}${money(Math.abs(rejecting.delta))}. Người tạo nhận phản hồi để bổ sung và gửi lại.`}
          label="Lý do từ chối"
          placeholder="Ví dụ: Thiếu ảnh niêm phong lúc nhập kho để đối chiếu…"
          requiredMessage="Vui lòng nhập lý do từ chối."
          submitLabel="Từ chối"
        />
      )}
    </div>
  )
}
