import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Icon } from '../../../components/common/Icon'
import { ComplaintTable, SupportFooter } from '../../../components/staff/support/SupportPanels'
import { STATUS_LABEL, supportCard } from '../../../components/staff/support/supportStyles'
import { useNow } from '../../../hooks/useNow'
import { ApiError, getErrorMessage } from '../../../services/apiError'
import { staffV08Service } from '../../../services/staffV08Service'
import { useAuth } from '../../../state/authStore'
import { hasPermission } from '../../../utils/permissions'
import { supportService } from '../../../services/supportService'
import type { Complaint, ComplaintListResponse, ComplaintStatus, ComplaintTask } from '../../../types/support'

const TABS: ComplaintStatus[] = ['NEW', 'AWAITING_RETURN', 'REJECTED', 'REFUNDED']
const isTab = (v: string | null): v is ComplaintStatus => TABS.includes(v as ComplaintStatus)

/** Danh sách khiếu nại của Staff nhóm SUPPORT, lọc theo trạng thái (tab) và từ khóa (?q= từ ô tìm kiếm trên cùng). */
export function StaffSupportComplaintsPage() {
  const now = useNow(30_000)
  const [params, setParams] = useSearchParams()
  const status: ComplaintStatus = isTab(params.get('status')) ? (params.get('status') as ComplaintStatus) : 'NEW'
  const q = params.get('q') ?? ''
  const [data, setData] = useState<ComplaintListResponse | null>(null)
  const [error, setError] = useState<string | null>(null)
  /** Bộ lọc của lần tải gần nhất đã xong — khác bộ lọc hiện tại nghĩa là đang tải */
  const [doneKey, setDoneKey] = useState<string | null>(null)
  const loading = doneKey !== `${status}|${q}`
  const { user } = useAuth()
  const canClaim = hasPermission(user, 'TASK.CLAIM')
  const [tick, setTick] = useState(0)
  const [claiming, setClaiming] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [claimError, setClaimError] = useState<string | null>(null)

  /** Nhận ngay trên danh sách rồi ở lại nhận tiếp; mở chi tiết bằng nút Xử lý */
  async function claim(task: ComplaintTask, complaint: Complaint) {
    setClaiming(task.task_id)
    setNotice(null)
    setClaimError(null)
    try {
      await staffV08Service.claimTask(task.task_id)
      setNotice(`Đã nhận khiếu nại "${complaint.product_name}". Bạn có thể nhận tiếp hoặc bấm Xử lý để mở hồ sơ.`)
    } catch (e) {
      setClaimError(e instanceof ApiError && e.code === 'TASK_LIMIT_REACHED' ? 'Bạn đang giữ đủ số task tối đa. Hoàn thành hoặc trả bớt một task trước khi nhận thêm.' : getErrorMessage(e))
    } finally {
      setClaiming(null)
      setTick((t) => t + 1)
    }
  }

  useEffect(() => {
    let active = true
    supportService
      .listComplaints({ status, q: q || undefined })
      .then((next) => {
        if (!active) return
        setData(next)
        setError(null)
      })
      .catch((cause) => active && setError(getErrorMessage(cause)))
      .finally(() => active && setDoneKey(`${status}|${q}`))
    return () => {
      active = false
    }
  }, [status, q, tick])

  function update(next: { status?: ComplaintStatus; q?: string }) {
    const p = new URLSearchParams(params)
    if (next.status) p.set('status', next.status)
    if (next.q !== undefined) {
      if (next.q) p.set('q', next.q)
      else p.delete('q')
    }
    setParams(p)
  }

  return (
    <div className="flex flex-col gap-8">
      <header>
        <h1 className="bm-ui-title text-[2rem] text-luna-text sm:text-[2.5rem]">Khiếu nại</h1>
        <p className="mt-1 max-w-2xl text-base text-luna-body">Tiếp nhận và theo dõi các yêu cầu trả hàng, hoàn tiền của người mua.</p>
      </header>

      {notice && <p role="status" className="rounded-xl border border-luna-success/40 bg-luna-success/10 px-4 py-3 text-sm text-luna-success">{notice}</p>}
      {claimError && <p role="alert" className="rounded-xl border border-luna-danger/40 bg-luna-danger-fill/70 px-4 py-3 text-sm text-luna-danger">{claimError}</p>}

      <section className={`${supportCard} flex flex-col gap-6 p-5 sm:p-8`}>
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div role="tablist" aria-label="Trạng thái khiếu nại" className="flex flex-wrap gap-2">
            {TABS.map((t) => {
              const active = t === status
              return (
                <button
                  key={t}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => update({ status: t })}
                  className={`inline-flex min-h-10 items-center gap-2 rounded-lg px-4 text-sm font-semibold transition ${
                    active ? 'bg-luna-primary/10 text-luna-primary' : 'bg-luna-card/70 text-luna-body hover:text-luna-text'
                  }`}
                >
                  {STATUS_LABEL[t]}
                  <span className={`rounded-full px-2 py-0.5 font-mono text-xs ${active ? 'bg-luna-primary/15' : 'bg-luna-bg'}`}>
                    {data ? data.counts[t] : '–'}
                  </span>
                </button>
              )
            })}
          </div>
          {/* key theo q để ô nhập đồng bộ lại khi tìm từ thanh trên cùng */}
          <SearchBox key={q} initial={q} onSearch={(next) => update({ q: next })} />
        </div>

        {error && (
          <div role="alert" className="rounded-xl border border-luna-danger/40 bg-luna-danger-fill/70 px-4 py-3 text-sm text-luna-danger">
            Không tải được danh sách khiếu nại. {error}
          </div>
        )}

        {!data ? (
          !error && <p className="text-sm text-luna-muted">Đang tải…</p>
        ) : data.data.length === 0 ? (
          <p className="rounded-xl bg-luna-card/70 px-5 py-4 text-sm text-luna-body">
            {q ? `Không có khiếu nại nào khớp "${q}" ở mục ${STATUS_LABEL[status].toLowerCase()}.` : 'Không có khiếu nại nào ở mục này.'}
          </p>
        ) : (
          <div className={loading ? 'opacity-60 transition' : 'transition'}>
            <ComplaintTable items={data.data} now={now} onClaim={canClaim ? (t, c) => void claim(t, c) : undefined} claiming={claiming} />
          </div>
        )}
      </section>

      <SupportFooter />
    </div>
  )
}

function SearchBox({ initial, onSearch }: { initial: string; onSearch: (q: string) => void }) {
  const [draft, setDraft] = useState(initial)
  function submit(e: FormEvent) {
    e.preventDefault()
    onSearch(draft.trim())
  }
  return (
    <form role="search" onSubmit={submit} className="relative w-full lg:max-w-xs">
      <Icon name="search" className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-lg text-luna-muted" />
      <input
        type="search"
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        maxLength={100}
        aria-label="Tìm khiếu nại"
        placeholder="Tìm sản phẩm, người mua…"
        className="h-10 w-full rounded-lg border border-white/5 bg-luna-bg pl-9 pr-3 text-sm text-luna-text placeholder:text-luna-muted focus:border-luna-primary/60 focus:outline-none"
      />
    </form>
  )
}
