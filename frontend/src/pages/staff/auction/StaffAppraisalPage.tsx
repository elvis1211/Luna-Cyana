import { useCallback, useEffect, useState } from 'react'
import type { FormEvent, ReactNode } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { Icon } from '../../../components/common/Icon'
import { Photo } from '../../../components/staff/review/ReviewGallery'
import { RejectReviewDialog } from '../../../components/staff/common/RejectReviewDialog'
import { AppraisalGallery, OwnerSection, PriceHistoryCard, ProvenanceSection } from '../../../components/staff/auction/AppraisalSections'
import { auctionCard, auctionGhostButton } from '../../../components/staff/auction/auctionOpsStyles'
import { useCountdown } from '../../../hooks/useCountdown'
import { useNow } from '../../../hooks/useNow'
import { getErrorMessage } from '../../../services/apiError'
import { staffAuctionService } from '../../../services/staffAuctionService'
import { useAuth } from '../../../state/authStore'
import type { ConsignmentAppraisal, ConsignmentQueueItem, PricingProposal } from '../../../types/staffAuction'
import { formatDong, pad2 } from '../../../utils/format'
import { MISSING_CONSIGNMENT_MESSAGE, STAFF_AUCTION_PATHS, pricingPathAfterClaim, staffAuctionPricingPath } from '../../../utils/staffPaths'

const decimal1 = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 1 })
const grouped = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 0 })
const sessionTime = new Intl.DateTimeFormat('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', weekday: 'short', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })
const shortMoney = (n: number) => (n >= 1e9 ? `${decimal1.format(n / 1e9)} tỷ` : `${decimal1.format(n / 1e6)} tr`)
const MAX_NOTE = 1000

/** Xét duyệt yêu cầu ký gửi & đề xuất định giá. Không có `?consignment=` thì hiện các hồ sơ đang giữ. */
export function StaffAppraisalPage() {
  const [params] = useSearchParams()
  const consignmentId = params.get('consignment')
  return consignmentId ? <AppraisalDetail key={consignmentId} consignmentId={consignmentId} /> : <HeldPicker />
}

type Dialog = 'reject' | 'inspect' | null

function AppraisalDetail({ consignmentId }: { consignmentId: string }) {
  const { user } = useAuth()
  const navigate = useNavigate()
  const [data, setData] = useState<ConsignmentAppraisal | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [form, setForm] = useState<PricingProposal | null>(null)
  const [busy, setBusy] = useState<'submit' | 'claim' | 'dialog' | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)
  const [dialog, setDialog] = useState<Dialog>(null)
  const [tick, setTick] = useState(0)

  useEffect(() => {
    let active = true
    staffAuctionService
      .getConsignmentAppraisal(consignmentId)
      .then((next) => {
        if (!active) return
        setData(next)
        setLoadError(null)
        // Điền sẵn giá gợi ý; giữ nguyên những gì Staff đã nhập nếu chỉ tải lại
        setForm((prev) => prev ?? { ...next.suggestion, session_id: next.sessions[0]?.session_id ?? '', appraisal_note: '' })
      })
      .catch((cause) => active && setLoadError(getErrorMessage(cause)))
    return () => {
      active = false
    }
  }, [consignmentId, tick])

  const held = !!data && data.task_status === 'IN_PROGRESS' && !!user && String(data.assignee?.user_id) === String(user.user_id)

  async function claim() {
    if (!data) return
    setBusy('claim')
    setActionError(null)
    try {
      await staffAuctionService.claimConsignment(data.task_id)
    } catch (cause) {
      setActionError(getErrorMessage(cause))
    } finally {
      setBusy(null)
      setTick((t) => t + 1)
    }
  }

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!form || !data || validate(form, data).errors.length) return
    setBusy('submit')
    setActionError(null)
    try {
      setData(await staffAuctionService.submitPricingProposal(consignmentId, { ...form, appraisal_note: form.appraisal_note.trim() }))
      window.scrollTo({ top: 0, behavior: 'smooth' })
    } catch (cause) {
      setActionError(getErrorMessage(cause))
    } finally {
      setBusy(null)
    }
  }

  async function confirmDialog(text: string) {
    setBusy('dialog')
    setActionError(null)
    try {
      const next =
        dialog === 'reject'
          ? await staffAuctionService.rejectConsignment(consignmentId, text)
          : await staffAuctionService.requestWarehouseInspection(consignmentId, text)
      setData(next)
      setDialog(null)
      window.scrollTo({ top: 0, behavior: 'smooth' })
    } catch (cause) {
      setActionError(getErrorMessage(cause))
    } finally {
      setBusy(null)
    }
  }

  const closeDialog = useCallback(() => {
    setDialog(null)
    setActionError(null)
  }, [])

  if (loadError && !data) {
    return (
      <section className={`${auctionCard} p-6`}>
        <h1 className="bm-ui-title text-2xl text-luna-text">Không mở được hồ sơ</h1>
        <p className="mt-2 text-sm text-luna-danger">{loadError}</p>
        <div className="mt-5 flex gap-3">
          <button type="button" onClick={() => setTick((t) => t + 1)} className={auctionGhostButton}>
            Thử lại
          </button>
          <Link to={STAFF_AUCTION_PATHS.consignments} className={auctionGhostButton}>
            Về hàng đợi
          </Link>
        </div>
      </section>
    )
  }

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-col gap-4 border-b border-white/5 pb-6 lg:flex-row lg:items-start lg:justify-between">
        <div className="flex min-w-0 items-start gap-4">
          <button
            type="button"
            onClick={() => navigate(STAFF_AUCTION_PATHS.consignments)}
            aria-label="Về hàng đợi ký gửi"
            className="mt-1 grid size-11 shrink-0 place-items-center rounded-xl bg-luna-card text-luna-text transition hover:text-luna-primary"
          >
            <Icon name="arrow_back" className="text-xl" />
          </button>
          <div className="min-w-0">
            <p className="text-xs font-bold uppercase tracking-[0.16em] text-luna-muted">
              Hồ sơ thẩm định{data && <span className="normal-case tracking-normal text-luna-primary"> · {data.title}</span>}
            </p>
            <h1 className="bm-ui-title mt-1 text-[1.625rem] leading-tight text-luna-text sm:text-[2rem]">Xét duyệt yêu cầu ký gửi & Đề xuất định giá</h1>
            <p className="mt-1 max-w-3xl text-base text-luna-body">
              Thẩm định thông tin hiện vật, đối chiếu hồ sơ xuất xứ và thiết lập dải giá khởi điểm, bước giá cho phiên đấu giá.
            </p>
          </div>
        </div>
        {data && <HoldStatus appraisal={data} held={held} />}
      </header>

      {!data ? (
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1fr)_420px]">
          <div className={`${auctionCard} h-[520px] animate-pulse`} />
          <div className={`${auctionCard} h-[520px] animate-pulse`} />
        </div>
      ) : (
        <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-[minmax(0,1fr)_420px]">
          <div className="flex min-w-0 flex-col gap-6">
            <AppraisalGallery appraisal={data} />
            <ProvenanceSection appraisal={data} />
            <OwnerSection appraisal={data} />
          </div>
          <aside className="flex flex-col gap-6 xl:sticky xl:top-24">
            {data.outcome ? (
              <OutcomeCard appraisal={data} />
            ) : held && form ? (
              <PricingForm
                appraisal={data}
                form={form}
                onChange={(patch) => setForm((f) => (f ? { ...f, ...patch } : f))}
                onReset={() => setForm((f) => (f ? { ...f, ...data.suggestion } : f))}
                onSubmit={submit}
                onInspect={() => setDialog('inspect')}
                onReject={() => setDialog('reject')}
                busy={busy}
                error={dialog ? null : actionError}
              />
            ) : (
              <NotHeldCard appraisal={data} busy={busy === 'claim'} error={actionError} onClaim={() => void claim()} />
            )}
            <PriceHistoryCard appraisal={data} />
          </aside>
        </div>
      )}

      {dialog === 'reject' && (
        <RejectReviewDialog
          busy={busy === 'dialog'}
          error={actionError}
          onCancel={closeDialog}
          onConfirm={(text) => void confirmDialog(text)}
          title="Từ chối ký gửi"
          description="Lý do được gửi tới chủ hàng. Hồ sơ đóng lại và hiện vật được hoàn trả theo quy trình hàng trả về."
          label="Lý do từ chối"
          placeholder="Ví dụ: Không xác minh được nguồn gốc xuất xứ, giấy tờ giám định không khớp hiện vật…"
          requiredMessage="Vui lòng nhập lý do từ chối."
          submitLabel="Từ chối ký gửi"
        />
      )}
      {dialog === 'inspect' && (
        <RejectReviewDialog
          busy={busy === 'dialog'}
          error={actionError}
          onCancel={closeDialog}
          onConfirm={(text) => void confirmDialog(text)}
          title="Yêu cầu kiểm định tại kho"
          description="Nhóm kho sẽ kiểm tra trực tiếp hiện vật theo các hạng mục bạn ghi. Hồ sơ tạm đóng và được mở lại khi có kết quả."
          label="Hạng mục cần kiểm định"
          placeholder="Ví dụ: Soi lại vết rạn ở cổ bình dưới đèn UV, đo lại chiều cao và khối lượng…"
          requiredMessage="Vui lòng ghi rõ hạng mục cần kiểm định."
          submitLabel="Gửi yêu cầu"
          tone="primary"
        />
      )}
    </div>
  )
}

/** Trạng thái giữ hồ sơ: đếm ngược nếu hàng có lease, còn không thì người đang xử lý */
function HoldStatus({ appraisal, held }: { appraisal: ConsignmentAppraisal; held: boolean }) {
  const left = useCountdown(appraisal.lease_expires_at ?? undefined)
  const now = useNow(30_000)
  const minutes = appraisal.claimed_at ? Math.max(0, Math.floor((now - Date.parse(appraisal.claimed_at)) / 60_000)) : null
  return (
    <div className="flex flex-wrap gap-3 lg:justify-end">
      {held && appraisal.lease_expires_at && left ? (
        <span className="inline-flex items-center gap-3 rounded-xl border border-luna-primary/30 bg-luna-card px-4 py-2.5">
          <Icon name="schedule" className="text-xl text-luna-primary" />
          <span>
            <span className="block text-xs font-bold uppercase tracking-wider text-luna-muted">Hạn quyền thẩm định</span>
            <span className={`text-base font-bold tabular-nums ${left.done ? 'text-luna-danger' : 'text-luna-primary'}`}>
              {pad2(left.h)}:{pad2(left.m)}:{pad2(left.s)}
            </span>
          </span>
        </span>
      ) : held && minutes != null ? (
        <span className="inline-flex items-center gap-3 rounded-xl border border-luna-primary/30 bg-luna-card px-4 py-2.5">
          <Icon name="timelapse" className="text-xl text-luna-primary" />
          <span>
            <span className="block text-xs font-bold uppercase tracking-wider text-luna-muted">Đã nhận được</span>
            <span className="text-base font-bold tabular-nums text-luna-primary">
              {minutes < 60 ? `${minutes} phút` : `${Math.floor(minutes / 60)} giờ ${pad2(minutes % 60)}`}
            </span>
          </span>
        </span>
      ) : null}
      {appraisal.assignee && (
        <span className="inline-flex items-center gap-2 rounded-xl bg-luna-surface px-4 py-2.5 text-sm font-semibold text-luna-text">
          <span aria-hidden className="size-2 rounded-full bg-luna-primary" />
          Chuyên viên: {appraisal.assignee.full_name}
        </span>
      )}
    </div>
  )
}

type FieldErrors = Partial<Record<keyof PricingProposal, string>>

/** Kiểm tra thông số giá trước khi gửi */
function validate(form: PricingProposal, a: ConsignmentAppraisal): { errors: string[]; byField: FieldErrors; warnings: string[] } {
  const byField: FieldErrors = {}
  const warnings: string[] = []
  if (form.opening_bid <= 0) byField.opening_bid = 'Nhập giá khởi điểm.'
  if (form.estimate_low <= 0 || form.estimate_high <= 0) byField.estimate_low = 'Nhập đủ hai cận của dải giá.'
  else if (form.estimate_low >= form.estimate_high) byField.estimate_low = 'Cận dưới phải nhỏ hơn cận trên.'
  if (form.reserve_price < a.seller_reserve) byField.reserve_price = `Không thấp hơn mức chủ hàng cam kết (${shortMoney(a.seller_reserve)}).`
  else if (form.estimate_low > 0 && form.reserve_price > form.estimate_low) byField.reserve_price = 'Không cao hơn cận dưới dải ước tính.'
  if (form.bid_increment <= 0) byField.bid_increment = 'Nhập bước giá.'
  if (!form.session_id) byField.session_id = 'Chọn phiên đấu giá.'
  if (form.opening_bid > 0 && form.estimate_low > 0 && form.opening_bid > form.estimate_low) warnings.push('Giá khởi điểm đang cao hơn cận dưới dải ước tính.')
  if (form.opening_bid > 0 && form.bid_increment > form.opening_bid * 0.05) warnings.push('Bước giá lớn hơn 5% giá khởi điểm, có thể làm chậm nhịp đặt giá.')
  return { errors: Object.values(byField), byField, warnings }
}

function PricingForm({
  appraisal,
  form,
  onChange,
  onReset,
  onSubmit,
  onInspect,
  onReject,
  busy,
  error,
}: {
  appraisal: ConsignmentAppraisal
  form: PricingProposal
  onChange: (patch: Partial<PricingProposal>) => void
  onReset: () => void
  onSubmit: (e: FormEvent) => void
  onInspect: () => void
  onReject: () => void
  busy: string | null
  error: string | null
}) {
  const [touched, setTouched] = useState(false)
  const check = validate(form, appraisal)
  const show = (field: keyof PricingProposal) => (touched ? check.byField[field] : undefined)
  const vsTarget = appraisal.seller_target ? (form.opening_bid - appraisal.seller_target) / appraisal.seller_target : 0
  const verdict = check.errors.length
    ? { text: 'Chưa hợp lệ', className: 'border-luna-danger/40 bg-luna-danger-fill text-luna-danger' }
    : check.warnings.length
      ? { text: 'Cần xem lại', className: 'border-[#f5b94a]/40 bg-[#f5b94a]/10 text-[#f5b94a]' }
      : { text: 'Hợp lý', className: 'border-luna-primary/40 bg-luna-primary/10 text-luna-primary' }
  const isSuggestion = (Object.keys(appraisal.suggestion) as (keyof ConsignmentAppraisal['suggestion'])[]).every((k) => appraisal.suggestion[k] === form[k])

  return (
    <form
      onSubmit={(e) => {
        setTouched(true)
        onSubmit(e)
      }}
      noValidate
      aria-labelledby="pricing-title"
      className={`${auctionCard} relative overflow-hidden p-5 sm:p-6`}
    >
      <span aria-hidden className="absolute inset-x-0 top-0 h-1 bg-luna-primary shadow-[0_0_14px_rgb(116_220_229/0.6)]" />
      <div className="flex items-start justify-between gap-3">
        <h2 id="pricing-title" className="flex items-center gap-3 text-xl font-bold text-luna-text">
          <Icon name="price_change" className="text-2xl text-luna-primary" />
          Thiết lập dải giá thẩm định
        </h2>
        <span className={`shrink-0 rounded-lg border px-2.5 py-1 text-xs font-bold ${verdict.className}`}>{verdict.text}</span>
      </div>

      <div className="mt-5 flex flex-col gap-5">
        <Field
          label="Giá khởi điểm đề xuất"
          hint={
            <span className={vsTarget >= 0 ? 'text-luna-primary' : 'text-luna-danger'}>
              {vsTarget >= 0 ? '+' : '−'}
              {decimal1.format(Math.abs(vsTarget) * 100)}% so với kỳ vọng chủ hàng
            </span>
          }
          error={show('opening_bid')}
        >
          <MoneyInput id="opening" value={form.opening_bid} onChange={(v) => onChange({ opening_bid: v })} large invalid={!!show('opening_bid')} />
        </Field>

        <Field label="Dải giá ước tính sàn" help="In trực tiếp trên catalogue và công bố cho nhà sưu tầm." error={show('estimate_low')}>
          <div className="grid grid-cols-2 gap-3">
            <MoneyInput id="estimate-low" label="Cận dưới" value={form.estimate_low} onChange={(v) => onChange({ estimate_low: v })} invalid={!!show('estimate_low')} />
            <MoneyInput id="estimate-high" label="Cận trên" value={form.estimate_high} onChange={(v) => onChange({ estimate_high: v })} invalid={!!show('estimate_low')} />
          </div>
        </Field>

        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
          <Field
            label={
              <span className="inline-flex items-center gap-1">
                Giá bảo lưu (bí mật) <Icon name="lock" className="text-sm text-luna-muted" />
              </span>
            }
            error={show('reserve_price')}
          >
            <MoneyInput id="reserve" value={form.reserve_price} onChange={(v) => onChange({ reserve_price: v })} accent="coral" invalid={!!show('reserve_price')} />
          </Field>
          <Field label="Bước giá" error={show('bid_increment')}>
            <MoneyInput id="increment" value={form.bid_increment} onChange={(v) => onChange({ bid_increment: v })} invalid={!!show('bid_increment')} />
          </Field>
        </div>

        <div className="flex items-center justify-between gap-3 rounded-xl bg-luna-bg/70 p-4">
          <div>
            <p className="text-sm font-bold text-luna-text">Tiền đặt trước người tham gia ({Math.round(appraisal.deposit_rate * 100)}%)</p>
            <p className="mt-0.5 text-xs text-luna-muted">Tự động phong tỏa tại ngân hàng lưu ký</p>
          </div>
          <p className="shrink-0 text-base font-bold tabular-nums text-luna-primary">{formatDong(Math.round(form.opening_bid * appraisal.deposit_rate))}</p>
        </div>

        <Field
          label="Chỉ định phiên đấu giá sắp tới"
          hint={
            <Link to={STAFF_AUCTION_PATHS.sessions} className="text-luna-primary hover:text-luna-primary-soft">
              Xem các phiên
            </Link>
          }
          error={show('session_id')}
        >
          <div className="relative">
            <select
              id="session"
              value={form.session_id}
              onChange={(e) => onChange({ session_id: e.target.value })}
              className="h-12 w-full appearance-none rounded-xl border border-white/10 bg-luna-bg pl-4 pr-10 text-sm font-semibold text-luna-text focus:border-luna-primary/60 focus:outline-none"
            >
              <option value="">Chọn phiên…</option>
              {appraisal.sessions.map((s) => (
                <option key={s.session_id} value={s.session_id}>
                  {s.name} · {sessionTime.format(new Date(s.starts_at))}
                </option>
              ))}
            </select>
            <Icon name="expand_more" className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-lg text-luna-muted" />
          </div>
        </Field>

        <Field label="Biên bản nhận định chuyên môn" hint={<span className="tabular-nums">{form.appraisal_note.length}/{MAX_NOTE}</span>}>
          <textarea
            id="note"
            rows={4}
            maxLength={MAX_NOTE}
            value={form.appraisal_note}
            onChange={(e) => onChange({ appraisal_note: e.target.value })}
            placeholder="Tình trạng bảo quản, điểm đặc trưng, căn cứ đưa ra dải giá…"
            className="w-full resize-y rounded-xl border border-white/10 bg-luna-bg px-4 py-3 text-sm leading-6 text-luna-text placeholder:text-luna-muted focus:border-luna-primary/60 focus:outline-none"
          />
        </Field>

        {check.warnings.length > 0 && (
          <ul className="flex flex-col gap-1.5 rounded-xl border border-[#f5b94a]/30 bg-[#f5b94a]/5 p-3 text-sm text-[#f5b94a]">
            {check.warnings.map((w) => (
              <li key={w} className="flex items-start gap-2">
                <Icon name="warning" className="mt-0.5 text-base" /> {w}
              </li>
            ))}
          </ul>
        )}
        {error && (
          <p role="alert" className="flex items-start gap-2 rounded-xl border border-luna-danger/40 bg-luna-danger-fill/70 p-3 text-sm text-luna-danger">
            <Icon name="error" className="mt-0.5 text-base" /> {error}
          </p>
        )}

        <div className="flex flex-col gap-3">
          <button
            type="submit"
            disabled={busy != null}
            className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-luna-primary px-4 text-base font-bold text-luna-on-primary shadow-[0_0_24px_rgb(116_220_229/0.3)] transition hover:bg-luna-primary-hover disabled:cursor-not-allowed disabled:opacity-60"
          >
            <Icon name="check_circle" className="text-xl" />
            {busy === 'submit' ? 'Đang gửi đề xuất…' : 'Duyệt & Đề xuất lên phiên'}
          </button>
          <div className="grid grid-cols-2 gap-3">
            <button type="button" onClick={onInspect} disabled={busy != null} className={`${auctionGhostButton} min-h-11`}>
              <Icon name="inventory" className="text-lg" /> Kiểm định tại kho
            </button>
            <button
              type="button"
              onClick={onReject}
              disabled={busy != null}
              className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border border-luna-danger/40 bg-luna-danger-fill px-3 text-sm font-semibold text-luna-danger transition hover:border-luna-danger disabled:opacity-50"
            >
              <Icon name="block" className="text-lg" /> Từ chối ký gửi
            </button>
          </div>
          {!isSuggestion && (
            <button type="button" onClick={onReset} className="self-center text-xs font-semibold text-luna-muted underline-offset-4 hover:text-luna-primary hover:underline">
              Dùng lại giá gợi ý của hệ thống
            </button>
          )}
        </div>
      </div>
    </form>
  )
}

function Field({ label, hint, help, error, children }: { label: ReactNode; hint?: ReactNode; help?: string; error?: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-baseline justify-between gap-3">
        <span className="text-sm font-bold text-luna-text">{label}</span>
        {hint && <span className="text-xs">{hint}</span>}
      </div>
      {children}
      {error ? (
        <p role="alert" className="flex items-start gap-1.5 text-xs text-luna-danger">
          <Icon name="error" className="text-sm" /> {error}
        </p>
      ) : (
        help && <p className="text-xs text-luna-muted">{help}</p>
      )}
    </div>
  )
}

/** Ô nhập tiền VND: hiển thị có dấu chấm ngăn cách, chỉ nhận chữ số */
function MoneyInput({
  id,
  label,
  value,
  onChange,
  large = false,
  accent,
  invalid = false,
}: {
  id: string
  label?: string
  value: number
  onChange: (value: number) => void
  large?: boolean
  accent?: 'coral'
  invalid?: boolean
}) {
  return (
    <label htmlFor={id} className="relative block">
      {label && <span className="sr-only">{label}</span>}
      <input
        id={id}
        inputMode="numeric"
        autoComplete="off"
        value={value ? grouped.format(value) : ''}
        onChange={(e) => onChange(Math.min(Number(e.target.value.replace(/\D/g, '') || 0), 1e13))}
        aria-invalid={invalid || undefined}
        placeholder="0"
        className={`w-full rounded-xl border bg-luna-bg pl-4 pr-9 font-bold tabular-nums focus:outline-none ${
          large ? 'h-14 text-2xl' : 'h-12 text-base'
        } ${accent === 'coral' ? 'text-luna-danger' : large ? 'text-luna-primary' : 'text-luna-text'} ${
          invalid ? 'border-luna-danger' : 'border-white/10 focus:border-luna-primary/60'
        }`}
      />
      <span className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-sm font-semibold text-luna-muted">đ</span>
    </label>
  )
}

/** Hồ sơ chưa nhận / người khác đang giữ */
function NotHeldCard({ appraisal, busy, error, onClaim }: { appraisal: ConsignmentAppraisal; busy: boolean; error: string | null; onClaim: () => void }) {
  const open = appraisal.task_status === 'OPEN'
  return (
    <section className={`${auctionCard} p-5 sm:p-6`}>
      <h2 className="flex items-center gap-3 text-xl font-bold text-luna-text">
        <Icon name={open ? 'lock_open' : 'lock_person'} className="text-2xl text-luna-primary" />
        {open ? 'Hồ sơ đang chờ nhận việc' : 'Hồ sơ đang được thẩm định'}
      </h2>
      <p className="mt-2 text-sm leading-6 text-luna-muted">
        {open
          ? 'Nhận hồ sơ để mở form thiết lập dải giá. Hồ sơ sẽ chuyển sang trạng thái đang thẩm định dưới tên bạn.'
          : `${appraisal.assignee?.full_name ?? 'Một chuyên viên khác'} đang giữ hồ sơ này. Bạn chỉ xem được thông tin.`}
      </p>
      {error && (
        <p role="alert" className="mt-3 text-sm text-luna-danger">
          {error}
        </p>
      )}
      <div className="mt-5 flex flex-wrap gap-3">
        {open && (
          <button
            type="button"
            onClick={onClaim}
            disabled={busy}
            className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-luna-primary px-5 text-sm font-bold text-luna-on-primary transition hover:bg-luna-primary-hover disabled:opacity-60"
          >
            <Icon name="bolt" className="text-lg" /> {busy ? 'Đang nhận…' : 'Nhận hồ sơ này'}
          </button>
        )}
        <Link to={STAFF_AUCTION_PATHS.consignments} className={`${auctionGhostButton} min-h-11`}>
          Về hàng đợi
        </Link>
      </div>
    </section>
  )
}

const OUTCOME = {
  PROPOSED: { icon: 'task_alt', title: 'Đã đề xuất lên phiên', text: 'Đề xuất giá đã gửi tới chủ hàng để xác nhận trước khi xếp vào catalogue.', tone: 'text-luna-primary' },
  INSPECTION_REQUESTED: { icon: 'inventory', title: 'Đã yêu cầu kiểm định tại kho', text: 'Nhóm kho sẽ kiểm tra hiện vật; hồ sơ được mở lại khi có kết quả.', tone: 'text-luna-primary' },
  REJECTED: { icon: 'block', title: 'Đã từ chối ký gửi', text: 'Lý do đã được gửi tới chủ hàng.', tone: 'text-luna-danger' },
} as const

/** Kết quả sau khi chốt hồ sơ */
function OutcomeCard({ appraisal }: { appraisal: ConsignmentAppraisal }) {
  const navigate = useNavigate()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const outcome = appraisal.outcome
  if (!outcome) return null
  const meta = OUTCOME[outcome.type]
  const p = outcome.proposal
  const session = p && appraisal.sessions.find((s) => s.session_id === p.session_id)

  async function next() {
    setBusy(true)
    setError(null)
    try {
      const task = await staffAuctionService.claimNextConsignment()
      const path = pricingPathAfterClaim(task)
      if (path) navigate(path)
      else setError(MISSING_CONSIGNMENT_MESSAGE)
    } catch (cause) {
      setError(getErrorMessage(cause))
    } finally {
      setBusy(false)
    }
  }

  return (
    <section role="status" className={`${auctionCard} p-5 sm:p-6`}>
      <h2 className={`flex items-center gap-3 text-xl font-bold ${meta.tone}`}>
        <Icon name={meta.icon} className="text-2xl" /> {meta.title}
      </h2>
      <p className="mt-2 text-sm leading-6 text-luna-body">{meta.text}</p>
      {p && (
        <dl className="mt-4 grid grid-cols-2 gap-3 text-sm">
          {[
            ['Giá khởi điểm', formatDong(p.opening_bid)],
            ['Dải ước tính', `${shortMoney(p.estimate_low)} – ${shortMoney(p.estimate_high)}`],
            ['Giá bảo lưu', formatDong(p.reserve_price)],
            ['Bước giá', formatDong(p.bid_increment)],
          ].map(([k, v]) => (
            <div key={k} className="rounded-xl bg-luna-bg/70 p-3">
              <dt className="text-xs text-luna-muted">{k}</dt>
              <dd className="mt-1 font-bold tabular-nums text-luna-text">{v}</dd>
            </div>
          ))}
          {session && (
            <div className="col-span-2 rounded-xl bg-luna-bg/70 p-3">
              <dt className="text-xs text-luna-muted">Phiên đấu giá</dt>
              <dd className="mt-1 font-bold text-luna-text">
                {session.name} · {sessionTime.format(new Date(session.starts_at))}
              </dd>
            </div>
          )}
        </dl>
      )}
      {outcome.note && <p className="mt-4 rounded-xl bg-luna-bg/70 p-3 text-sm leading-6 text-luna-body">{outcome.note}</p>}
      {error && (
        <p role="alert" className="mt-3 text-sm text-luna-danger">
          {error}
        </p>
      )}
      <div className="mt-5 flex flex-wrap gap-3">
        <button
          type="button"
          onClick={() => void next()}
          disabled={busy}
          className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-luna-primary px-5 text-sm font-bold text-luna-on-primary transition hover:bg-luna-primary-hover disabled:opacity-60"
        >
          <Icon name="bolt" className="text-lg" /> {busy ? 'Đang nhận…' : 'Nhận việc tiếp theo'}
        </button>
        <Link to={STAFF_AUCTION_PATHS.consignments} className={`${auctionGhostButton} min-h-11`}>
          Về hàng đợi
        </Link>
      </div>
    </section>
  )
}

/** Không chọn hồ sơ: liệt kê các hồ sơ mình đang giữ */
function HeldPicker() {
  const [items, setItems] = useState<ConsignmentQueueItem[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  useEffect(() => {
    let active = true
    staffAuctionService
      .listConsignmentQueue({ tab: 'IN_PROGRESS', sort: 'OLDEST', page: 1, size: 1 })
      .then((res) => active && setItems(res.mine))
      .catch((cause) => active && setError(getErrorMessage(cause)))
    return () => {
      active = false
    }
  }, [])
  return (
    <div className="flex flex-col gap-6">
      <header>
        <h1 className="bm-ui-title text-[2rem] text-luna-text sm:text-[2.5rem]">Xét duyệt & Đề xuất giá</h1>
        <p className="mt-1 max-w-2xl text-base text-luna-body">Chọn một hồ sơ bạn đang giữ để thẩm định, hoặc nhận hồ sơ mới từ hàng đợi ký gửi.</p>
      </header>
      {error && <p className="text-sm text-luna-danger">{error}</p>}
      {!items && !error && <div className={`${auctionCard} h-40 animate-pulse`} />}
      {items?.length === 0 && (
        <section className={`${auctionCard} p-6`}>
          <p className="text-luna-body">Bạn chưa giữ hồ sơ nào.</p>
          <Link to={STAFF_AUCTION_PATHS.consignments} className="nx-gold mt-4 inline-flex min-h-11 items-center gap-2 px-5">
            Mở hàng đợi ký gửi <Icon name="arrow_forward" className="text-lg!" />
          </Link>
        </section>
      )}
      <ul className="flex flex-col gap-3">
        {items?.map((it) => (
          <li key={it.task_id}>
            <Link
              to={staffAuctionPricingPath(it.consignment_id)}
              className={`${auctionCard} flex items-center gap-4 p-4 transition hover:border-luna-primary/40`}
            >
              <Photo url={it.image_url} alt={it.title} className="size-16 shrink-0 rounded-lg object-cover" />
              <span className="min-w-0 flex-1">
                <span className="block truncate font-bold text-luna-text">{it.title}</span>
                <span className="block text-sm text-luna-muted">
                  {it.owner_name} · Giá đề xuất {formatDong(it.proposed_price)}
                </span>
              </span>
              <Icon name="arrow_forward" className="text-xl text-luna-primary" />
            </Link>
          </li>
        ))}
      </ul>
    </div>
  )
}
