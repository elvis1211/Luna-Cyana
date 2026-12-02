import { useCallback, useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { Eyebrow } from '../../../components/common/Eyebrow'
import { Icon } from '../../../components/common/Icon'
import { Pagination } from '../../../components/common/Pagination'
import { LeaseTimer } from '../../../components/staff/common/LeaseTimer'
import { Photo } from '../../../components/staff/review/ReviewGallery'
import { chipCyan, chipLight, chipMuted, reviewCard } from '../../../components/staff/review/reviewStyles'
import { getErrorMessage } from '../../../services/apiError'
import { reviewTaskService } from '../../../services/reviewTaskService'
import { useAuth } from '../../../state/authStore'
import type { InventoryType, ReviewQueueTask, ReviewRequestType } from '../../../types/reviewTask'
import { formatCount, formatViDateTime } from '../../../utils/format'
import { canViewReviewQueue, hasPermission } from '../../../utils/permissions'
import { INVENTORY_LABEL, REQUEST_TYPE_LABEL } from '../../../utils/reviewCriteria'
import { STAFF_REVIEW_PATH, staffReviewDetailPath } from '../../../utils/staffPaths'
import { sameUser } from '../../../utils/sameUser'

type Tab = 'OPEN' | 'IN_PROGRESS'
const PAGE_SIZE = 10

const selectCls =
  'h-10 rounded-lg border border-white/5 bg-luna-surface px-3 text-xs text-luna-text focus:border-luna-primary/60 focus:outline-none [color-scheme:dark]'

function readParams(params: URLSearchParams) {
  const tab: Tab = params.get('status') === 'IN_PROGRESS' ? 'IN_PROGRESS' : 'OPEN'
  const inventory = params.get('kho')
  const type = params.get('loai')
  return {
    tab,
    q: params.get('q') ?? '',
    inventory: inventory === 'DIRECT_SALE' || inventory === 'CONSIGNMENT' ? (inventory as InventoryType) : undefined,
    type: type === 'CREATE' || type === 'EDIT' ? (type as ReviewRequestType) : undefined,
    page: Math.max(1, Number(params.get('page')) || 1),
  }
}

export function StaffReviewQueuePage() {
  const { user } = useAuth()
  if (!canViewReviewQueue(user)) {
    return (
      <section className={reviewCard}>
        <h1 className="bm-ui-title text-2xl text-luna-text">Không có quyền truy cập</h1>
        <p className="mt-2 text-sm text-luna-muted">Hàng đợi kiểm duyệt chỉ dành cho nhân viên nhóm REVIEW (quyền TASK.VIEW và PRODUCT.REVIEW).</p>
      </section>
    )
  }
  return <ReviewQueue />
}

function ReviewQueue() {
  const { user } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const [params, setParams] = useSearchParams()
  const { tab, q, inventory, type, page } = readParams(params)
  const [draftQ, setDraftQ] = useState(q)
  const [rows, setRows] = useState<ReviewQueueTask[]>([])
  const [totalPages, setTotalPages] = useState(1)
  const [counts, setCounts] = useState<Record<Tab, number | null>>({ OPEN: null, IN_PROGRESS: null })
  const [mine, setMine] = useState<ReviewQueueTask[]>([])
  const [claimNotice, setClaimNotice] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)
  const [claiming, setClaiming] = useState<string | null>(null)
  const [reloadKey, setReloadKey] = useState(0)
  const [notice] = useState<string | null>(() => (location.state as { notice?: string } | null)?.notice ?? null)
  const canClaim = hasPermission(user, 'TASK.CLAIM')
  const returnTo = `${STAFF_REVIEW_PATH}${location.search}`

  // Xoá notice khỏi history để F5 không hiện lại
  useEffect(() => {
    if ((location.state as { notice?: string } | null)?.notice) navigate(`${location.pathname}${location.search}`, { replace: true, state: null })
  }, [location, navigate])

  useEffect(() => {
    let active = true
    const filters = { keyword: q || undefined, inventory_type: inventory, request_type: type }
    Promise.all([
      reviewTaskService.listReviewTasks({ status: tab, ...filters, page, size: PAGE_SIZE }),
      reviewTaskService.listReviewTasks({ status: 'OPEN', size: 1 }),
      // Số task đang xử lý của cả nhóm không nhiều nên lấy hết để tìm các task của mình
      reviewTaskService.listReviewTasks({ status: 'IN_PROGRESS', size: 100 }),
    ])
      .then(([list, open, inProgress]) => {
        if (!active) return
        setRows(list.data)
        setTotalPages(list.pagination.total_pages)
        setCounts({ OPEN: open.pagination.total_items, IN_PROGRESS: inProgress.pagination.total_items })
        setMine(inProgress.data.filter((t) => user && sameUser(t.assignee_id, user.user_id)))
        setError(null)
        setLoading(false)
      })
      .catch((cause) => {
        if (!active) return
        setError(getErrorMessage(cause))
        setLoading(false)
      })
    return () => {
      active = false
    }
  }, [tab, q, inventory, type, page, user, reloadKey])

  const update = useCallback(
    (changes: Record<string, string | undefined>) => {
      const next = new URLSearchParams(params)
      Object.entries(changes).forEach(([key, value]) => (value ? next.set(key, value) : next.delete(key)))
      if (!('page' in changes)) next.delete('page')
      setLoading(true)
      setParams(next)
    },
    [params, setParams],
  )

  function submitSearch(e: FormEvent) {
    e.preventDefault()
    update({ q: draftQ.trim() || undefined })
  }

  /** Nhận ngay trong hàng đợi rồi ở lại để nhận tiếp; mở hồ sơ từ thanh "Bạn đang giữ" hoặc tab Đang xử lý */
  async function claim(row: ReviewQueueTask) {
    setClaiming(row.task_id)
    setActionError(null)
    setClaimNotice(null)
    try {
      await reviewTaskService.claimTask(row.task_id)
      setClaimNotice(`Đã nhận "${row.review.product_name}". Bạn có thể nhận tiếp hoặc mở hồ sơ để thẩm định.`)
    } catch (cause) {
      setActionError(getErrorMessage(cause))
    } finally {
      setClaiming(null)
      setReloadKey((k) => k + 1)
    }
  }

  const tabs: { key: Tab; label: string }[] = [
    { key: 'OPEN', label: 'Chờ nhận' },
    { key: 'IN_PROGRESS', label: 'Đang xử lý' },
  ]

  return (
    <>
      <header className="flex flex-col gap-2">
        <Eyebrow>REVIEW · HÀNG ĐỢI CHUNG</Eyebrow>
        <h1 className="bm-ui-title text-3xl text-luna-text">Hàng đợi kiểm duyệt</h1>
        <p className="text-sm text-luna-muted">
          Hồ sơ thêm mới và chỉnh sửa sản phẩm vào kho người bán. Nộp trước xử lý trước; quyền xử lý 2 giờ bắt đầu khi bạn nhận task.
        </p>
      </header>

      {notice && (
        <div role="status" className="rounded-xl border border-luna-primary/30 bg-luna-primary/[0.07] px-4 py-3 text-sm text-luna-primary-soft">
          {notice}
        </div>
      )}
      {actionError && (
        <div role="alert" className="rounded-xl border border-luna-danger/40 bg-luna-danger-fill/70 px-4 py-3 text-sm text-luna-danger">
          {actionError}
        </div>
      )}

      {claimNotice && (
        <div role="status" className="rounded-xl border border-luna-success/40 bg-luna-success/10 px-4 py-3 text-sm text-luna-success">
          {claimNotice}
        </div>
      )}

      {mine.length === 1 && (
        <div className="flex flex-col gap-3 rounded-xl border border-luna-primary/30 bg-luna-surface px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-sm text-luna-text">
            Bạn đang giữ <span className="font-bold text-luna-text">{mine[0].review.product_name}</span>.
          </p>
          <div className="flex items-center gap-3">
            {mine[0].lease_expires_at && <LeaseTimer expiresAt={mine[0].lease_expires_at} compact />}
            <Link to={staffReviewDetailPath(mine[0].review.request_id)} state={{ returnTo }} className="nx-gold inline-flex min-h-9 items-center px-4 text-xs!">
              Tiếp tục xử lý
            </Link>
          </div>
        </div>
      )}
      {mine.length > 1 && (
        <div className="flex flex-col gap-3 rounded-xl border border-luna-primary/30 bg-luna-surface px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-sm text-luna-text">
            Bạn đang giữ <span className="luna-num font-bold text-luna-text">{mine.length}</span> hồ sơ. Mỗi hồ sơ có 2 giờ để thẩm định kể từ lúc nhận.
          </p>
          <button type="button" onClick={() => update({ status: 'IN_PROGRESS' })} className="nx-gold inline-flex min-h-9 items-center px-4 text-xs!">
            Xem hồ sơ đang giữ
          </button>
        </div>
      )}

      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div role="tablist" aria-label="Trạng thái task" className="flex gap-1 rounded-xl border border-white/5 bg-luna-surface p-1">
          {tabs.map((t) => (
            <button
              key={t.key}
              type="button"
              role="tab"
              aria-selected={tab === t.key}
              onClick={() => update({ status: t.key === 'OPEN' ? undefined : t.key })}
              className={`flex min-h-9 items-center gap-2 rounded-lg px-4 text-sm font-semibold transition ${
                tab === t.key ? 'bg-luna-primary/10 text-luna-primary' : 'text-luna-muted hover:text-luna-text'
              }`}
            >
              {t.label}
              <span className="rounded-full bg-white/5 px-2 text-[0.6875rem] tabular-nums">{counts[t.key] ?? '–'}</span>
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <form role="search" onSubmit={submitSearch} className="relative">
            <Icon name="search" className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-lg text-luna-muted" />
            <input
              type="search"
              value={draftQ}
              maxLength={100}
              onChange={(e) => setDraftQ(e.target.value)}
              aria-label="Tìm theo tên sản phẩm"
              placeholder="Tên sản phẩm…"
              className={`${selectCls} w-60 pl-9`}
            />
          </form>
          <select aria-label="Lọc theo kho" value={inventory ?? ''} onChange={(e) => update({ kho: e.target.value || undefined })} className={selectCls}>
            <option value="">Mọi kho</option>
            <option value="DIRECT_SALE">{INVENTORY_LABEL.DIRECT_SALE}</option>
            <option value="CONSIGNMENT">{INVENTORY_LABEL.CONSIGNMENT}</option>
          </select>
          <select aria-label="Lọc theo loại yêu cầu" value={type ?? ''} onChange={(e) => update({ loai: e.target.value || undefined })} className={selectCls}>
            <option value="">Mọi loại</option>
            <option value="CREATE">{REQUEST_TYPE_LABEL.CREATE}</option>
            <option value="EDIT">{REQUEST_TYPE_LABEL.EDIT}</option>
          </select>
        </div>
      </div>

      {error ? (
        <div role="alert" className={`flex flex-col items-start gap-3 ${reviewCard}`}>
          <p className="text-sm text-luna-danger">Không tải được hàng đợi. {error}</p>
          <button type="button" onClick={() => setReloadKey((k) => k + 1)} className="nx-ghost min-h-9 px-4 text-xs!">
            Thử lại
          </button>
        </div>
      ) : loading ? (
        <p className="text-sm text-luna-muted">Đang tải hàng đợi…</p>
      ) : rows.length === 0 ? (
        <div className={`text-center ${reviewCard}`}>
          <Icon name="inbox" className="text-4xl! text-luna-line" />
          <p className="mt-2 text-sm text-luna-muted">
            {tab === 'OPEN' ? 'Không có hồ sơ nào đang chờ nhận.' : 'Không có hồ sơ nào đang được xử lý.'}
          </p>
        </div>
      ) : (
        <ul className="flex flex-col gap-3">
          {rows.map((row, index) => {
            const isMine = user != null && sameUser(row.assignee_id, user.user_id)
            const position = (page - 1) * PAGE_SIZE + index + 1
            return (
              <li key={row.task_id} className="flex flex-col gap-4 rounded-xl border border-white/5 bg-luna-surface p-4 md:flex-row md:items-center">
                <div className="flex min-w-0 flex-1 items-center gap-4">
                  {tab === 'OPEN' && <span className="w-6 shrink-0 text-center text-xs font-bold text-luna-line tabular-nums">{position}</span>}
                  {row.review.cover_url ? (
                    <Photo url={row.review.cover_url} alt="" className="size-14 shrink-0 rounded-lg object-cover" />
                  ) : (
                    <span className="size-14 shrink-0 rounded-lg bg-luna-card" />
                  )}
                  <div className="min-w-0">
                    <Link
                      to={staffReviewDetailPath(row.review.request_id)}
                      state={{ returnTo }}
                      className="block truncate text-sm font-bold text-luna-text hover:text-luna-primary"
                    >
                      {row.review.product_name}
                    </Link>
                    <div className="mt-1.5 flex flex-wrap gap-1.5">
                      <span className={chipCyan}>{INVENTORY_LABEL[row.review.inventory_type]}</span>
                      <span className={chipLight}>{REQUEST_TYPE_LABEL[row.review.type]}</span>
                      <span className={chipMuted}>Lần gửi {formatCount(row.review.submission_no)}</span>
                    </div>
                  </div>
                </div>

                <dl className="grid grid-cols-2 gap-x-6 gap-y-1 text-xs md:w-[22rem] md:shrink-0">
                  <dt className="text-luna-muted">Người bán</dt>
                  <dd className="truncate text-right font-semibold text-luna-text md:text-left">{row.review.seller_name ?? '—'}</dd>
                  <dt className="text-luna-muted">Gửi lúc</dt>
                  <dd className="text-right text-luna-text md:text-left">{formatViDateTime(row.review.submitted_at)}</dd>
                  {row.review.sla_due_at && (
                    <>
                      <dt className="text-luna-muted">Hạn kiểm duyệt</dt>
                      <dd className="text-right text-luna-text md:text-left">{formatViDateTime(row.review.sla_due_at)}</dd>
                    </>
                  )}
                  {tab === 'IN_PROGRESS' && (
                    <>
                      <dt className="text-luna-muted">Người xử lý</dt>
                      <dd className="truncate text-right font-semibold text-luna-primary md:text-left">{isMine ? 'Bạn' : (row.assignee_name ?? '—')}</dd>
                    </>
                  )}
                </dl>

                <div className="flex shrink-0 items-center justify-end gap-3 md:w-44">
                  {tab === 'IN_PROGRESS' && row.lease_expires_at && <LeaseTimer expiresAt={row.lease_expires_at} compact />}
                  {tab === 'OPEN' && canClaim ? (
                    <button
                      type="button"
                      onClick={() => void claim(row)}
                      disabled={claiming !== null}
                      className="nx-gold inline-flex min-h-9 items-center px-4 text-xs!"
                    >
                      {claiming === row.task_id ? 'Đang nhận…' : 'Nhận xử lý'}
                    </button>
                  ) : (
                    <Link to={staffReviewDetailPath(row.review.request_id)} state={{ returnTo }} className="nx-ghost inline-flex min-h-9 items-center px-4 text-xs!">
                      {isMine ? 'Tiếp tục' : 'Xem'}
                    </Link>
                  )}
                </div>
              </li>
            )
          })}
        </ul>
      )}

      <Pagination page={page} totalPages={totalPages} onChange={(next) => update({ page: String(next) })} />
    </>
  )
}
