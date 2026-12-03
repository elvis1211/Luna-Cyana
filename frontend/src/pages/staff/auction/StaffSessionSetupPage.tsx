import { useCallback, useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { Icon } from '../../../components/common/Icon'
import { auctionCard } from '../../../components/staff/auction/auctionOpsStyles'
import { FinanceSection, GeneralSection, LotPickerDialog, LotsSection, ScheduleSection } from '../../../components/staff/auction/SessionSetupSections'
import { getErrorMessage } from '../../../services/apiError'
import { staffAuctionService } from '../../../services/staffAuctionService'
import { useAuth } from '../../../state/authStore'
import type { EligibleLot, SessionDraft, SessionSaveResult, SessionSetup } from '../../../types/staffAuction'
import { formatCount, formatDong } from '../../../utils/format'
import { STAFF_AUCTION_PATHS } from '../../../utils/staffPaths'
import { backToMyTasks } from '../../../components/staff/common/backToMyTasks'

const savedTime = new Intl.DateTimeFormat('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit', hour12: false })
const longTime = new Intl.DateTimeFormat('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', weekday: 'long', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false })

/** Kiểm tra trước khi xuất bản; trả về danh sách vấn đề còn thiếu */
function publishIssues(d: SessionDraft): string[] {
  const issues: string[] = []
  if (!d.name.trim()) issues.push('Chưa nhập tên phiên đấu giá.')
  if (!d.categories.length) issues.push('Chưa chọn danh mục chủ đạo.')
  const start = Date.parse(d.starts_at)
  const end = Date.parse(d.ends_at)
  if (!start || !end) issues.push('Chưa đặt đủ ngày giờ mở và đóng phiên.')
  else {
    if (start <= Date.now()) issues.push('Thời gian mở phiên phải ở tương lai.')
    if (end <= start) issues.push('Thời gian đóng phiên phải sau thời gian mở.')
  }
  if (!d.lot_ids.length) issues.push('Phiên cần ít nhất một lô.')
  return issues
}

/**
 * Cấu hình & lên lịch phiên đấu giá (Staff nhóm AUCTION).
 * - Không tham số: phiên mới trống. ?draft=SES-xx: mở lại một bản nháp của mình (giữ được nhiều bản nháp cùng lúc).
 * - ?session=SES-xx: sửa đúng phiên đã lên lịch đó (giữ nguyên thông tin phiên), lưu bằng PUT, không qua bản nháp.
 */

const focusRing = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-luna-primary'
/** Nút hành động của trang: cùng cao 40px; chỉ "Xuất bản" (hoặc "Lưu thay đổi") là nút cyan đặc */
const ghostButton = `inline-flex h-10 items-center justify-center gap-2 whitespace-nowrap rounded-lg border border-white/10 bg-luna-card px-4 text-sm font-semibold text-luna-text transition hover:border-luna-primary/40 hover:text-luna-primary disabled:cursor-not-allowed disabled:opacity-50 ${focusRing}`
const dangerButton = `inline-flex h-10 items-center justify-center gap-2 whitespace-nowrap rounded-lg border border-luna-danger/40 px-4 text-sm font-semibold text-luna-danger transition hover:bg-luna-danger-fill disabled:cursor-not-allowed disabled:opacity-50 ${focusRing}`
/** Màn nhỏ: nút vuông chỉ có biểu tượng */
const compact = 'w-10 px-0 sm:w-auto sm:px-4'
const primaryButton = `nx-gold inline-flex h-10 items-center justify-center gap-2 whitespace-nowrap px-4 ${focusRing}`
export function StaffSessionSetupPage() {
  const [params] = useSearchParams()
  const sessionParam = params.get('session') ?? undefined
  return <SessionSetup key={sessionParam ?? 'new'} sessionId={sessionParam} draftParam={params.get('draft') ?? undefined} />
}

function SessionSetup({ sessionId, draftParam }: { sessionId?: string; draftParam?: string }) {
  const { user } = useAuth()
  const navigate = useNavigate()
  const [, setParams] = useSearchParams()
  /** Bản nháp đang soạn (null = chưa lưu lần nào); lưu lần đầu thì đưa mã lên URL để tải lại vẫn mở đúng bản */
  const [draftId, setDraftId] = useState<string | null>(null)
  const draftIdRef = useRef<string | null>(null)
  const [setup, setSetup] = useState<SessionSetup | null>(null)
  const [draft, setDraft] = useState<SessionDraft | null>(null)
  const [savedAt, setSavedAt] = useState<string | null>(null)
  const [dirty, setDirty] = useState(false)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [busy, setBusy] = useState<'save' | 'publish' | null>(null)
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null)
  const [triedPublish, setTriedPublish] = useState(false)
  const [picker, setPicker] = useState(false)
  const [done, setDone] = useState<{ result: SessionSaveResult; draft: SessionDraft } | null>(null)

  useEffect(() => {
    // URL vừa được cập nhật sau khi lưu bản nháp mới: dữ liệu trên màn hình đã đúng, không tải lại
    if (draftParam && draftParam === draftIdRef.current) return
    let active = true
    staffAuctionService
      .getSessionSetup(sessionId, draftParam)
      .then((s) => {
        if (!active) return
        setSetup(s)
        setDraft(s.draft ?? s.defaults)
        setSavedAt(s.saved_at)
        const id = !s.editing && s.draft ? s.draft_id : null
        draftIdRef.current = id
        setDraftId(id)
        setDirty(false)
        setMessage(null)
        setTriedPublish(false)
      })
      .catch((cause) => active && setLoadError(getErrorMessage(cause)))
    return () => {
      active = false
    }
  }, [sessionId, draftParam])

  // Cảnh báo khi đóng tab lúc còn thay đổi chưa lưu
  useEffect(() => {
    if (!dirty) return
    const onUnload = (e: BeforeUnloadEvent) => e.preventDefault()
    window.addEventListener('beforeunload', onUnload)
    return () => window.removeEventListener('beforeunload', onUnload)
  }, [dirty])

  const patch = useCallback((p: Partial<SessionDraft>) => {
    setDraft((d) => (d ? { ...d, ...p } : d))
    setDirty(true)
    setMessage(null)
  }, [])

  if (loadError) {
    return (
      <section className={`${auctionCard} p-6`}>
        <h1 className="text-2xl font-semibold text-luna-text">Không tải được dữ liệu khởi tạo phiên</h1>
        <p className="mt-2 text-sm text-luna-danger">{loadError}</p>
      </section>
    )
  }
  if (!setup || !draft) {
    return (
      <div className="flex flex-col gap-6">
        <div className={`${auctionCard} h-40 animate-pulse`} />
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
          <div className={`${auctionCard} h-96 animate-pulse`} />
          <div className={`${auctionCard} h-96 animate-pulse`} />
        </div>
      </div>
    )
  }
  if (done) return <PublishedCard result={done.result} draft={done.draft} />

  const byId = new Map(setup.eligible_lots.map((l) => [l.consignment_id, l]))
  const lots = draft.lot_ids.map((id) => byId.get(id)).filter((l): l is EligibleLot => !!l)
  const available = setup.eligible_lots.filter((l) => !draft.lot_ids.includes(l.consignment_id))
  const totalOpening = lots.reduce((s, l) => s + l.opening_bid, 0)
  const minutes = Math.max(0, Math.round((Date.parse(draft.ends_at) - Date.parse(draft.starts_at)) / 60_000)) || 0
  const issues = publishIssues(draft)
  const editing = setup.editing ?? null
  const locked = !!editing && !editing.editable

  function move(index: number, delta: -1 | 1) {
    const ids = [...draft!.lot_ids]
    const target = index + delta
    ;[ids[index], ids[target]] = [ids[target], ids[index]]
    patch({ lot_ids: ids })
  }

  async function save() {
    setBusy('save')
    setMessage(null)
    try {
      const res = await staffAuctionService.saveSessionDraft(draft!, draftId)
      setSavedAt(res.saved_at)
      setDirty(false)
      if (res.draft_id !== draftId) {
        draftIdRef.current = res.draft_id
        setDraftId(res.draft_id)
        setParams({ draft: res.draft_id }, { replace: true })
      }
      setMessage({ ok: true, text: `Đã lưu bản nháp ${res.draft_id} lúc ${savedTime.format(new Date(res.saved_at))}. Bạn có thể soạn phiên khác và mở lại bản này ở tab Bản nháp.` })
    } catch (cause) {
      setMessage({ ok: false, text: getErrorMessage(cause) })
    } finally {
      setBusy(null)
    }
  }

  /** Sửa phiên đã lên lịch: lưu thẳng vào phiên (không có bản nháp riêng) */
  async function saveEdit() {
    setTriedPublish(true)
    if (issues.length || !editing) {
      setMessage(null)
      return
    }
    setBusy('publish')
    setMessage(null)
    try {
      const res = await staffAuctionService.updateSession(editing.session_id, draft!)
      setSavedAt(res.saved_at)
      setDirty(false)
      setMessage({ ok: true, text: `Đã lưu thay đổi của phiên lúc ${savedTime.format(new Date(res.saved_at))}.` })
    } catch (cause) {
      setMessage({ ok: false, text: getErrorMessage(cause) })
    } finally {
      setBusy(null)
    }
  }

  async function publish() {
    setTriedPublish(true)
    if (issues.length) {
      setMessage(null)
      return
    }
    setBusy('publish')
    setMessage(null)
    try {
      const result = await staffAuctionService.publishSession(draft!, draftId)
      setDirty(false)
      setDone({ result, draft: draft! })
      window.scrollTo({ top: 0 })
      backToMyTasks(`Đã xuất bản và lên lịch phiên "${draft!.name}".`)
    } catch (cause) {
      setMessage({ ok: false, text: getErrorMessage(cause) })
    } finally {
      setBusy(null)
    }
  }

  /** Soạn phiên khác: bản đang mở giữ nguyên ở tab Bản nháp (nếu đã lưu) */
  function startNew() {
    if (dirty && !window.confirm('Bản đang soạn có thay đổi chưa lưu. Bỏ các thay đổi này và soạn phiên mới?')) return
    draftIdRef.current = null
    setDraftId(null)
    setDraft(setup!.defaults)
    setSavedAt(null)
    setDirty(false)
    setTriedPublish(false)
    setMessage(null)
    navigate(STAFF_AUCTION_PATHS.schedule, { replace: true })
  }

  async function removeDraft() {
    if (!draftId || !window.confirm(`Xoá bản nháp ${draftId}? Không khôi phục được.`)) return
    setBusy('save')
    try {
      await staffAuctionService.deleteSessionDraft(draftId)
      setDirty(false)
      navigate(STAFF_AUCTION_PATHS.sessions)
    } catch (cause) {
      setMessage({ ok: false, text: getErrorMessage(cause) })
      setBusy(null)
    }
  }

  function leave() {
    if (dirty && !window.confirm('Bạn có thay đổi chưa lưu. Rời trang và bỏ các thay đổi này?')) return
    setDirty(false)
    navigate(editing ? STAFF_AUCTION_PATHS.sessions : '/staff/home')
  }

  // Hành động chỉ nằm ở thanh dính cuối trang (luôn nhìn thấy), không lặp lại ở đầu trang
  const actionButtons = editing ? (
    <button
      type="button"
      onClick={() => void saveEdit()}
      disabled={busy != null || locked}
      className={primaryButton}
    >
      <Icon name="save" className="text-lg" /> {busy === 'publish' ? 'Đang lưu…' : 'Lưu thay đổi phiên'}
    </button>
  ) : (
    <>
      {/* Màn nhỏ: nút phụ chỉ còn biểu tượng để thanh dính không che nội dung */}
      <button type="button" onClick={startNew} disabled={busy != null} aria-label="Phiên mới" title="Phiên mới" className={`${ghostButton} ${compact}`}>
        <Icon name="add" className="text-lg" /> <span className="hidden sm:inline">Phiên mới</span>
      </button>
      {draftId && (
        <button type="button" onClick={() => void removeDraft()} disabled={busy != null} aria-label="Xoá nháp" title="Xoá nháp" className={`${dangerButton} ${compact}`}>
          <Icon name="delete" className="text-lg" /> <span className="hidden sm:inline">Xoá nháp</span>
        </button>
      )}
      <button type="button" onClick={() => void save()} disabled={busy != null} aria-label="Lưu nháp" title="Lưu nháp" className={`${ghostButton} ${compact}`}>
        <Icon name="save" className="text-lg" /> <span className="hidden sm:inline">{busy === 'save' ? 'Đang lưu…' : 'Lưu nháp'}</span>
      </button>
      <button type="button" onClick={() => void publish()} disabled={busy != null} className={`${primaryButton} flex-1 sm:flex-none`}>
        <Icon name="send" className="text-lg" />
        {busy === 'publish' ? (
          'Đang xuất bản…'
        ) : (
          <>
            <span className="sm:hidden">Xuất bản</span>
            <span className="hidden sm:inline">Xuất bản & Lên lịch phiên</span>
          </>
        )}
      </button>
    </>
  )

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-col gap-3">
        <button
          type="button"
          onClick={leave}
          className="inline-flex w-fit items-center gap-1.5 rounded-md text-sm font-semibold text-luna-body transition hover:text-luna-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-luna-primary"
        >
          <Icon name="arrow_back" className="text-lg" /> {editing ? 'Danh sách phiên' : 'Quay lại'}
        </button>
        <div className="min-w-0">
          <h1 className="text-3xl font-semibold leading-tight text-luna-text sm:text-4xl">
            {editing ? 'Cập nhật phiên đấu giá đã lên lịch' : 'Cấu hình & Lên lịch phiên đấu giá mới'}
          </h1>
          <p className="mt-2 flex flex-wrap items-center gap-3 text-sm">
            <span className="inline-flex items-center gap-1.5 text-luna-body">
              <span aria-hidden className={`size-1.5 rounded-full ${dirty ? 'bg-luna-warning' : 'bg-luna-primary'}`} />
              {dirty ? 'Có thay đổi chưa lưu' : editing ? `Phiên ${editing.session_id} đã lên lịch${savedAt ? ` · cập nhật lúc ${savedTime.format(new Date(savedAt))}` : ''}`
                : draftId && savedAt ? `Bản nháp ${draftId} · lưu lúc ${savedTime.format(new Date(savedAt))}` : 'Phiên mới, chưa lưu'}
            </span>
          </p>
          <p className="mt-1 max-w-2xl text-sm leading-relaxed text-luna-body">
            {editing
              ? 'Sửa thông tin, thời gian và danh sách lô của phiên này. Thay đổi được áp dụng ngay cho phiên đã lên lịch.'
              : 'Thiết lập thông tin phiên, thời gian kích hoạt, quy chế đặt cọc, bước giá và phân bổ danh mục hiện vật tham gia sàn.'}
          </p>
          {locked && (
            <p role="alert" className="mt-3 flex items-start gap-2 rounded-lg border border-luna-danger/40 bg-luna-danger-fill p-3 text-sm text-luna-danger">
              <Icon name="lock" className="text-lg" />Phiên đã khóa danh mục (mở trong vòng 24 giờ hoặc đã bắt đầu) nên không sửa được nữa.
            </p>
          )}
          {editing && !locked && editing.registered_bidders > 0 && (
            <p className="mt-3 flex items-start gap-2 rounded-lg border border-white/10 bg-white/5 p-3 text-sm text-luna-body">
              <Icon name="info" className="text-lg text-luna-primary" />
              Đã có {editing.registered_bidders} người đặt cọc: không đổi được giờ mở/đóng và không gỡ được lô đã có cọc. Vẫn đổi tên, giới thiệu và thêm lô được.
            </p>
          )}
        </div>
      </header>

      <section aria-label="Tóm tắt phiên" className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4 xl:grid-cols-4">
        <Summary icon="edit_document" label="Trạng thái" value={editing ? (dirty ? 'Chưa lưu thay đổi' : 'Đã lên lịch') : savedAt && !dirty ? 'Bản nháp đã lưu' : 'Chưa lưu'} />
        <Summary icon="inventory_2" label="Số lô phân bổ" value={formatCount(lots.length)} />
        <Summary icon="payments" label="Tổng khởi điểm tích lũy" value={formatDong(totalOpening)} accent />
        <Summary icon="timer" label="Thời lượng dự kiến" value={`${minutes} phút`} unit={minutes >= 60 ? `(${(minutes / 60).toFixed(1).replace('.0', '').replace('.', ',')} giờ)` : undefined} />
      </section>

      <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-2">
        <div className="flex min-w-0 flex-col gap-6">
          <GeneralSection draft={draft} onChange={patch} categories={setup.categories} host={user?.full_name || user?.user_name || 'Chuyên viên'} />
          <ScheduleSection draft={draft} onChange={patch} />
        </div>
        <FinanceSection lots={lots} />
      </div>

      <LotsSection
        lots={lots}
        available={available.length}
        onMove={move}
        onRemove={(id) => patch({ lot_ids: draft.lot_ids.filter((x) => x !== id) })}
        onSort={() => patch({ lot_ids: [...lots].sort((a, b) => b.opening_bid - a.opening_bid).map((l) => l.consignment_id) })}
        onAdd={() => setPicker(true)}
      />

      <section
        aria-label="Xuất bản"
        className="sticky bottom-4 z-10 flex flex-col gap-3 rounded-lg border border-luna-line bg-luna-surface px-4 py-3 shadow-[0_12px_32px_rgb(1_10_17/0.4)] sm:px-5 lg:flex-row lg:items-center lg:justify-between"
      >
        <div
          className={`min-w-0 items-start gap-3 ${triedPublish && issues.length ? 'flex' : message ? 'flex' : 'hidden sm:flex'}`}
        >
          <Icon name={triedPublish && issues.length ? 'error' : 'task_alt'} className={`mt-0.5 text-xl ${triedPublish && issues.length ? 'text-luna-danger' : 'text-luna-primary'}`} />
          <div className="min-w-0">
            {triedPublish && issues.length ? (
              <>
                <p className="font-bold text-luna-danger">Chưa thể xuất bản — còn {issues.length} mục cần hoàn thiện</p>
                <ul className="mt-1 list-disc pl-5 text-sm text-luna-body">
                  {issues.map((i) => (
                    <li key={i}>{i}</li>
                  ))}
                </ul>
              </>
            ) : (
              <div>
                <p className="text-sm font-bold text-luna-text">Sẵn sàng xuất bản lên hệ thống công khai?</p>
                <p className="text-xs text-luna-muted">Phiên chuyển sang trạng thái "Chuẩn bị diễn ra" và phát sinh đếm ngược trên cổng khách hàng.</p>
              </div>
            )}
            {message && (
              <p role={message.ok ? 'status' : 'alert'} className={`mt-1 text-sm ${message.ok ? 'text-luna-primary' : 'text-luna-danger'}`}>
                {message.text}
              </p>
            )}
          </div>
        </div>
        <div className="flex flex-nowrap gap-2 lg:shrink-0">{actionButtons}</div>
      </section>

      {picker && (
        <LotPickerDialog
          lots={available}
          onClose={() => setPicker(false)}
          onConfirm={(ids) => {
            patch({ lot_ids: [...draft.lot_ids, ...ids] })
            setPicker(false)
          }}
        />
      )}
    </div>
  )
}

function Summary({ icon, label, value, unit, accent = false }: { icon: string; label: string; value: ReactNode; unit?: string; accent?: boolean }) {
  return (
    <div className={`${auctionCard} flex items-center gap-3 p-4`}>
      <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-luna-card text-luna-primary">
        <Icon name={icon} className="text-xl" />
      </span>
      <div className="min-w-0">
        <p className="text-xs font-medium uppercase tracking-wider text-luna-body">{label}</p>
        <p className="mt-0.5 flex flex-wrap items-baseline gap-x-1.5">
          <span className={`text-lg font-bold luna-num ${accent ? 'text-luna-primary' : 'text-luna-text'}`}>{value}</span>
          {unit && <span className="text-xs text-luna-muted">{unit}</span>}
        </p>
      </div>
    </div>
  )
}

/** Màn sau khi xuất bản thành công */
function PublishedCard({ draft }: { result: SessionSaveResult; draft: SessionDraft }) {
  return (
    <section role="status" className={`${auctionCard} mx-auto w-full max-w-2xl p-6 text-center sm:p-10`}>
      <span className="mx-auto grid size-16 place-items-center rounded-full bg-luna-primary/15 text-luna-primary">
        <Icon name="event_available" className="text-4xl" />
      </span>
      <h1 className="mt-5 text-3xl font-semibold text-luna-text sm:text-4xl">Đã lên lịch phiên đấu giá</h1>
      <p className="mt-2 text-base text-luna-body">{draft.name}</p>
      <p className="mt-1 text-sm text-luna-muted">
        Mở phiên {longTime.format(new Date(draft.starts_at))} · {draft.lot_ids.length} lô
      </p>
      <p className="mt-4 text-sm text-luna-muted">Phiên đang ở trạng thái "Chuẩn bị diễn ra" và đã hiển thị đếm ngược trên cổng khách hàng.</p>
      <div className="mt-6 flex flex-wrap justify-center gap-3">
        <Link to={STAFF_AUCTION_PATHS.sessions} className={primaryButton}>
          Xem danh sách phiên <Icon name="arrow_forward" className="text-lg!" />
        </Link>
        <Link to="/staff/home" className={ghostButton}>
          Về bảng điều khiển
        </Link>
      </div>
    </section>
  )
}
