import { useEffect, useState } from 'react'
import type { ReactNode } from 'react'
import { Icon } from '../../common/Icon'
import { Photo } from '../review/ReviewGallery'
import type { EligibleLot, IncrementTier, SessionDraft } from '../../../types/staffAuction'
import { formatDong, pad2 } from '../../../utils/format'
import { auctionCard, auctionGhostButton } from './auctionOpsStyles'
import { MAX_FOREWORD, MAX_SESSION_NAME, joinVn, splitVn } from './sessionSetupUtils'

const decimal1 = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 1 })
const grouped = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 0 })
const shortMoney = (n: number) => (n >= 1e9 ? `${decimal1.format(n / 1e9)} tỷ` : `${decimal1.format(n / 1e6)} tr`)

const input =
  'h-11 w-full rounded-lg border border-white/10 bg-luna-bg px-3 text-sm text-luna-text placeholder:text-luna-muted focus:border-luna-primary/60 focus:outline-none [color-scheme:dark]'
const label = 'text-xs font-bold text-luna-body'

type Patch = (patch: Partial<SessionDraft>) => void

/** Khung một bước cấu hình: số thứ tự + tiêu đề + mô tả */
export function StepCard({ step, title, subtitle, icon, children, aside }: { step: number; title: string; subtitle: string; icon: string; children: ReactNode; aside?: ReactNode }) {
  return (
    <section aria-labelledby={`step-${step}`} className={`${auctionCard} p-5 sm:p-6`}>
      <div className="flex items-start gap-3">
        <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-luna-primary/15 text-sm font-bold text-luna-primary">{pad2(step)}</span>
        <div className="min-w-0 flex-1">
          <h2 id={`step-${step}`} className="text-lg font-bold text-luna-text">
            {title}
          </h2>
          <p className="text-xs text-luna-muted">{subtitle}</p>
        </div>
        {aside ?? <Icon name={icon} className="text-xl text-luna-muted" />}
      </div>
      <div className="mt-5 flex flex-col gap-4">{children}</div>
    </section>
  )
}

/** 01 — Thông tin chung */
export function GeneralSection({ draft, onChange, categories, host }: { draft: SessionDraft; onChange: Patch; categories: string[]; host: string }) {
  const initials = host
    .split(/\s+/)
    .slice(-2)
    .map((w) => w[0])
    .join('')
    .toUpperCase()
  function toggle(c: string) {
    onChange({ categories: draft.categories.includes(c) ? draft.categories.filter((x) => x !== c) : [...draft.categories, c] })
  }
  return (
    <StepCard step={1} title="Thông tin chung phiên đấu giá" subtitle="Tên hiển thị, chuyên viên chủ trì và lời tựa catalogue" icon="edit_note">
      <div className="flex flex-col gap-2">
        <div className="flex items-baseline justify-between">
          <label htmlFor="session-name" className={label}>
            Tên định danh phiên đấu giá <span className="text-luna-danger">*</span>
          </label>
          <span className="text-xs tabular-nums text-luna-muted">
            {draft.name.length}/{MAX_SESSION_NAME} ký tự
          </span>
        </div>
        <input
          id="session-name"
          value={draft.name}
          maxLength={MAX_SESSION_NAME}
          onChange={(e) => onChange({ name: e.target.value })}
          placeholder="Ví dụ: Tuyệt tác Đồng hồ & Trang sức Mùa Hè 2026"
          className={input}
        />
      </div>
      <div className="flex flex-col gap-2">
        <span className={label}>Chuyên viên chủ trì điều phối</span>
        <span className="flex h-11 items-center gap-2 rounded-lg border border-white/5 bg-luna-bg/60 px-3 text-sm text-luna-text">
          <span className="grid size-7 place-items-center rounded-full bg-luna-primary text-xs font-bold text-luna-on-primary">{initials}</span>
          {host}
          <span className="ml-auto text-xs text-luna-muted">Theo tài khoản đăng nhập</span>
        </span>
      </div>
      <fieldset className="flex flex-col gap-2">
        <legend className={`${label} mb-2`}>
          Danh mục chủ đạo <span className="text-luna-danger">*</span>
        </legend>
        <div className="flex flex-wrap gap-2">
          {categories.map((c) => {
            const on = draft.categories.includes(c)
            return (
              <button
                key={c}
                type="button"
                aria-pressed={on}
                onClick={() => toggle(c)}
                className={`inline-flex min-h-10 items-center gap-2 rounded-lg border px-3 text-sm font-semibold transition ${
                  on ? 'border-luna-primary/50 bg-luna-primary/10 text-luna-primary' : 'border-white/10 text-luna-body hover:border-white/20'
                }`}
              >
                <Icon name={on ? 'check_circle' : 'add_circle'} className="text-base" /> {c}
              </button>
            )
          })}
        </div>
      </fieldset>
      <div className="flex flex-col gap-2">
        <div className="flex items-baseline justify-between">
          <label htmlFor="foreword" className={label}>
            Lời tựa & thuyết minh catalogue
          </label>
          <span className="text-xs tabular-nums text-luna-muted">
            {draft.foreword.length}/{MAX_FOREWORD}
          </span>
        </div>
        <textarea
          id="foreword"
          rows={4}
          maxLength={MAX_FOREWORD}
          value={draft.foreword}
          onChange={(e) => onChange({ foreword: e.target.value })}
          placeholder="Giới thiệu chủ đề, điểm nhấn của bộ sưu tập…"
          className="w-full resize-y rounded-lg border border-white/10 bg-luna-bg px-3 py-2.5 text-sm leading-6 text-luna-text placeholder:text-luna-muted focus:border-luna-primary/60 focus:outline-none"
        />
      </div>
    </StepCard>
  )
}

function DateTimePair({ id, title, tone, value, onChange }: { id: string; title: string; tone: 'cyan' | 'coral'; value: string; onChange: (iso: string) => void }) {
  const { date, time } = splitVn(value)
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className={`mb-2 text-xs font-bold uppercase tracking-wider ${tone === 'cyan' ? 'text-luna-primary' : 'text-luna-danger'}`}>
        {title} <span className="font-normal normal-case tracking-normal text-luna-muted">· giờ Việt Nam (GMT+7)</span>
      </legend>
      <div className="grid grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)] gap-2">
        <label>
          <span className="sr-only">Ngày</span>
          <input id={`${id}-date`} type="date" value={date} onChange={(e) => onChange(joinVn(e.target.value, time || '00:00'))} className={input} />
        </label>
        <label>
          <span className="sr-only">Giờ</span>
          <input id={`${id}-time`} type="time" value={time} onChange={(e) => onChange(joinVn(date, e.target.value))} className={input} />
        </label>
      </div>
    </fieldset>
  )
}

/** 02 — Thời gian & chống bắn tỉa giây cuối */
export function ScheduleSection({ draft, onChange }: { draft: SessionDraft; onChange: Patch }) {
  const a = draft.anti_snipe
  const setAnti = (patch: Partial<SessionDraft['anti_snipe']>) => onChange({ anti_snipe: { ...a, ...patch } })
  return (
    <StepCard step={2} title="Thời gian & lịch trình diễn ra" subtitle="Giờ mở/đóng phiên và cơ chế chống đặt giá giây cuối" icon="schedule">
      <div className="grid grid-cols-1 gap-4">
        <DateTimePair id="start" title="Mở phiên" tone="cyan" value={draft.starts_at} onChange={(v) => onChange({ starts_at: v })} />
        <DateTimePair id="end" title="Đóng phiên (dự kiến)" tone="coral" value={draft.ends_at} onChange={(v) => onChange({ ends_at: v })} />
      </div>
      <div className="rounded-xl border border-white/5 bg-luna-bg/70 p-4">
        <div className="flex items-start justify-between gap-3">
          <p className="flex items-start gap-2 font-bold text-luna-text">
            <Icon name="more_time" className="text-xl text-luna-primary" /> Cơ chế bù giờ tự động (chống bắn tỉa)
          </p>
          <button
            type="button"
            role="switch"
            aria-checked={a.enabled}
            aria-label="Bật cơ chế bù giờ"
            onClick={() => setAnti({ enabled: !a.enabled })}
            className={`relative h-7 w-12 shrink-0 rounded-full transition ${a.enabled ? 'bg-luna-primary' : 'bg-white/15'}`}
          >
            <span className={`absolute top-1 size-5 rounded-full bg-luna-bg transition-all ${a.enabled ? 'left-6' : 'left-1'}`} />
          </button>
        </div>
        {a.enabled ? (
          <>
            <p className="mt-3 text-sm leading-6 text-luna-body">
              Tự động gia hạn thêm{' '}
              <NumberChip value={a.extend_minutes} min={1} max={10} unit="phút" onChange={(v) => setAnti({ extend_minutes: v })} label="Số phút gia hạn" /> nếu có lượt
              đặt giá hợp lệ trong <NumberChip value={a.window_seconds} min={10} max={300} unit="giây cuối" onChange={(v) => setAnti({ window_seconds: v })} label="Khoảng giây cuối" /> của
              từng lô, tối đa <NumberChip value={a.max_extensions} min={1} max={30} unit="lần" onChange={(v) => setAnti({ max_extensions: v })} label="Số lần gia hạn tối đa" /> mỗi lô.
            </p>
            <p className="mt-2 flex items-center gap-1.5 text-xs text-luna-muted">
              <span aria-hidden className="size-1.5 rounded-full bg-luna-primary" /> Đồng hồ được đồng bộ thời gian thực tới người tham gia
            </p>
          </>
        ) : (
          <p className="mt-3 text-sm text-luna-muted">Lô sẽ đóng đúng giờ, kể cả khi có giá ở những giây cuối.</p>
        )}
      </div>
    </StepCard>
  )
}

function NumberChip({ value, min, max, unit, onChange, label: aria }: { value: number; min: number; max: number; unit: string; onChange: (v: number) => void; label: string }) {
  return (
    <span className="inline-flex items-baseline gap-1 font-bold text-luna-primary">
      <input
        type="number"
        min={min}
        max={max}
        value={value}
        aria-label={aria}
        onChange={(e) => onChange(Math.min(max, Math.max(min, Number(e.target.value) || min)))}
        className="w-14 rounded-md border border-luna-primary/30 bg-luna-primary/10 px-1.5 py-0.5 text-center tabular-nums [color-scheme:dark] focus:outline-none"
      />
      {unit}
    </span>
  )
}

const tierRange = (tiers: IncrementTier[], i: number) => {
  const from = i === 0 ? 0 : (tiers[i - 1].up_to ?? 0)
  const to = tiers[i].up_to
  if (i === 0 && to) return `Dưới ${formatDong(to)}`
  if (to == null) return `Từ ${formatDong(from)}`
  return `${formatDong(from)} – ${formatDong(to)}`
}

/** 03 — Quy chế tài chính & bước giá */
export function FinanceSection({
  draft,
  onChange,
  lots,
  depositOptions,
}: {
  draft: SessionDraft
  onChange: Patch
  lots: EligibleLot[]
  depositOptions: number[]
}) {
  const [editing, setEditing] = useState(false)
  const tiers = draft.increment_tiers
  const countIn = (i: number) => {
    const from = i === 0 ? 0 : (tiers[i - 1].up_to ?? 0)
    const to = tiers[i].up_to ?? Infinity
    return lots.filter((l) => l.opening_bid >= from && l.opening_bid < to).length
  }
  const opening = lots.reduce((s, l) => s + l.opening_bid, 0)
  const mid = lots.reduce((s, l) => s + (l.estimate_low + l.estimate_high) / 2, 0)
  const high = lots.reduce((s, l) => s + l.estimate_high, 0)
  const uplift = opening ? mid / opening - 1 : 0

  return (
    <StepCard step={3} title="Quy chế tài chính & bước giá sàn" subtitle="Ký quỹ, phí người mua và bậc bước giá theo khoảng giá" icon="account_balance">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <label className="flex flex-col gap-2">
          <span className={label}>Mức tiền đặt cọc quy định</span>
          <span className="relative">
            <select
              value={draft.deposit_rate}
              onChange={(e) => onChange({ deposit_rate: Number(e.target.value) })}
              className={`${input} appearance-none pr-8`}
            >
              {depositOptions.map((r) => (
                <option key={r} value={r}>
                  {Math.round(r * 100)}% giá khởi điểm từng lô
                </option>
              ))}
            </select>
            <Icon name="expand_more" className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-lg text-luna-muted" />
          </span>
        </label>
        <label className="flex flex-col gap-2">
          <span className={label}>Phí sàn thu người mua (Buyer's Premium)</span>
          <span className="relative">
            <input
              type="number"
              min={0}
              max={30}
              step={0.5}
              value={Math.round(draft.buyer_premium_rate * 1000) / 10}
              onChange={(e) => onChange({ buyer_premium_rate: Math.min(30, Math.max(0, Number(e.target.value) || 0)) / 100 })}
              className={`${input} pr-24 font-bold tabular-nums text-luna-primary`}
            />
            <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs text-luna-muted">% trên giá búa</span>
          </span>
        </label>
      </div>

      <div>
        <div className="flex items-center justify-between gap-3">
          <p className="text-xs font-bold uppercase tracking-wider text-luna-body">Bậc bước giá linh hoạt</p>
          <button type="button" onClick={() => setEditing((v) => !v)} className="text-xs font-semibold text-luna-primary hover:text-luna-primary-soft">
            {editing ? 'Xong' : 'Hiệu chỉnh tham số'}
          </button>
        </div>
        <div className="relative mt-2 overflow-x-auto rounded-xl border border-white/5">
          <table className="w-full min-w-[420px] text-left text-sm">
            <thead className="bg-luna-bg text-xs uppercase tracking-wider text-luna-muted">
              <tr>
                <th scope="col" className="px-3 py-2.5 font-bold">Khoảng giá lô</th>
                <th scope="col" className="px-3 py-2.5 text-right font-bold">Bước giá tối thiểu</th>
                <th scope="col" className="px-3 py-2.5 text-right font-bold">Số lô áp dụng</th>
              </tr>
            </thead>
            <tbody>
              {tiers.map((t, i) => (
                <tr key={i} className="border-t border-white/5">
                  <td className="px-3 py-2.5 tabular-nums text-luna-text">{tierRange(tiers, i)}</td>
                  <td className="px-3 py-2.5 text-right">
                    {editing ? (
                      <input
                        inputMode="numeric"
                        aria-label={`Bước giá cho khoảng ${tierRange(tiers, i)}`}
                        value={grouped.format(t.increment)}
                        onChange={(e) => {
                          const next = tiers.map((x, j) => (j === i ? { ...x, increment: Number(e.target.value.replace(/\D/g, '') || 0) } : x))
                          onChange({ increment_tiers: next })
                        }}
                        className="h-9 w-36 rounded-md border border-white/10 bg-luna-bg px-2 text-right font-bold tabular-nums text-luna-primary focus:border-luna-primary/60 focus:outline-none"
                      />
                    ) : (
                      <span className="font-bold tabular-nums text-luna-primary">{formatDong(t.increment)}</span>
                    )}
                  </td>
                  <td className="px-3 py-2.5 text-right tabular-nums text-luna-muted">{countIn(i)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="flex items-start justify-between gap-3 rounded-xl border border-white/5 bg-luna-bg/70 p-4">
        <div className="flex items-start gap-3">
          <Icon name="verified_user" className="text-xl text-luna-primary" />
          <div>
            <p className="font-bold text-luna-text">Quyền tham gia phiên kín (Private Salon)</p>
            <p className="mt-0.5 text-xs leading-5 text-luna-muted">Chỉ khách hàng định danh KYC cấp 2 và có số dư ký quỹ sẵn sàng được đặt giá.</p>
          </div>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={draft.private_salon}
          aria-label="Phiên kín"
          onClick={() => onChange({ private_salon: !draft.private_salon })}
          className={`relative h-7 w-12 shrink-0 rounded-full transition ${draft.private_salon ? 'bg-luna-primary' : 'bg-white/15'}`}
        >
          <span className={`absolute top-1 size-5 rounded-full bg-luna-bg transition-all ${draft.private_salon ? 'left-6' : 'left-1'}`} />
        </button>
      </div>

      <div className="rounded-xl bg-luna-bg/70 p-4">
        <div className="flex items-baseline justify-between gap-3">
          <p className="text-xs font-bold uppercase tracking-wider text-luna-body">Dự phóng doanh thu búa gõ</p>
          <span className={`text-sm font-bold ${uplift >= 0 ? 'text-luna-primary' : 'text-luna-danger'}`}>
            Kỳ vọng {uplift >= 0 ? '+' : '−'}
            {decimal1.format(Math.abs(uplift) * 100)}%
          </span>
        </div>
        {lots.length ? (
          <dl className="mt-3 grid grid-cols-3 gap-2 text-center">
            {[
              ['Tổng khởi điểm', opening, 'text-luna-text'],
              ['Dự báo trung bình', mid, 'text-luna-primary'],
              ['Cận trên ước tính', high, 'text-luna-body'],
            ].map(([k, v, c]) => (
              <div key={k as string} className="rounded-lg bg-white/[0.03] p-2">
                <dt className="text-[0.6875rem] text-luna-muted">{k}</dt>
                <dd className={`mt-0.5 text-sm font-bold tabular-nums ${c}`}>{shortMoney(v as number)}</dd>
              </div>
            ))}
          </dl>
        ) : (
          <p className="mt-2 text-sm text-luna-muted">Thêm lô để xem dự phóng.</p>
        )}
      </div>
    </StepCard>
  )
}

/** 04 — Danh mục hiện vật gán vào phiên */
export function LotsSection({
  lots,
  onMove,
  onRemove,
  onSort,
  onAdd,
  available,
}: {
  lots: EligibleLot[]
  onMove: (index: number, delta: -1 | 1) => void
  onRemove: (id: string) => void
  onSort: () => void
  onAdd: () => void
  available: number
}) {
  const total = lots.reduce((s, l) => s + l.opening_bid, 0)
  return (
    <section aria-labelledby="step-4" className={`${auctionCard} overflow-hidden`}>
      <div className="flex flex-col gap-3 p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
        <div className="flex items-start gap-3">
          <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-luna-primary/15 text-sm font-bold text-luna-primary">04</span>
          <div>
            <h2 id="step-4" className="flex flex-wrap items-center gap-2 text-lg font-bold text-luna-text">
              Danh mục hiện vật đã thẩm định gán vào phiên
              <span className="rounded-md bg-luna-card px-2 py-0.5 text-xs font-semibold text-luna-body">{pad2(lots.length)} lô</span>
            </h2>
            <p className="text-xs text-luna-muted">Các hiện vật đã được duyệt giá, sẵn sàng lên sàn trực tiếp</p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={onSort} disabled={lots.length < 2} className={auctionGhostButton}>
            <Icon name="swap_vert" className="text-lg" /> Xếp theo giá cao trước
          </button>
          <button
            type="button"
            onClick={onAdd}
            disabled={available === 0}
            className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-luna-primary px-4 text-sm font-bold text-luna-on-primary transition hover:bg-luna-primary-hover disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Icon name="add_circle" className="text-lg" /> Thêm hiện vật đã duyệt ({available})
          </button>
        </div>
      </div>
      <div className="relative overflow-x-auto">
        <table className="w-full min-w-[760px] text-left">
          <thead className="bg-luna-bg text-xs uppercase tracking-wider text-luna-muted">
            <tr>
              <th scope="col" className="w-20 px-5 py-3 font-bold">Thứ tự</th>
              <th scope="col" className="px-4 py-3 font-bold">Hiện vật & hồ sơ</th>
              <th scope="col" className="px-4 py-3 font-bold">Phân loại</th>
              <th scope="col" className="px-4 py-3 text-right font-bold">Giá khởi điểm</th>
              <th scope="col" className="w-32 px-5 py-3 text-right font-bold">
                <span className="sr-only">Sắp xếp</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {lots.length === 0 && (
              <tr>
                <td colSpan={5} className="px-5 py-10 text-center text-sm text-luna-muted">
                  Chưa có lô nào. Bấm "Thêm hiện vật đã duyệt" để chọn từ kho.
                </td>
              </tr>
            )}
            {lots.map((l, i) => (
              <tr key={l.consignment_id} className="border-t border-white/5 odd:bg-white/[0.015]">
                <td className="whitespace-nowrap px-5 py-3 text-sm font-bold tabular-nums text-luna-primary">Lô {pad2(i + 1)}</td>
                <td className="px-4 py-3">
                  <div className="flex items-center gap-3">
                    <Photo url={l.image_url} alt={l.title} className="size-12 shrink-0 rounded-lg object-cover" />
                    <div className="min-w-0">
                      <p className="truncate font-bold text-luna-text">{l.title}</p>
                      <p className="truncate text-xs text-luna-muted">{l.note}</p>
                    </div>
                  </div>
                </td>
                <td className="px-4 py-3">
                  <span className="whitespace-nowrap rounded-md bg-luna-card px-2 py-1 text-xs text-luna-body">{l.category}</span>
                </td>
                <td className="px-4 py-3 text-right text-base font-bold tabular-nums text-luna-primary">{formatDong(l.opening_bid)}</td>
                <td className="px-5 py-3">
                  <div className="flex justify-end gap-1">
                    <IconButton icon="arrow_upward" label={`Đưa ${l.title} lên trước`} disabled={i === 0} onClick={() => onMove(i, -1)} />
                    <IconButton icon="arrow_downward" label={`Đưa ${l.title} xuống sau`} disabled={i === lots.length - 1} onClick={() => onMove(i, 1)} />
                    <IconButton icon="close" label={`Bỏ ${l.title} khỏi phiên`} danger onClick={() => onRemove(l.consignment_id)} />
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="flex flex-col gap-3 border-t border-white/5 px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <p className="flex items-start gap-2 text-xs leading-5 text-luna-muted">
          <Icon name="info" className="text-base" /> Giá bảo lưu (Reserve Price) của từng lô được ẩn với người tham gia thông thường.
        </p>
        <p className="shrink-0 text-right">
          <span className="block text-xs text-luna-muted">Tổng khởi điểm ({lots.length} lô)</span>
          <span className="text-xl font-bold tabular-nums text-luna-primary">{formatDong(total)}</span>
        </p>
      </div>
    </section>
  )
}

function IconButton({ icon, label: aria, onClick, disabled = false, danger = false }: { icon: string; label: string; onClick: () => void; disabled?: boolean; danger?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={aria}
      title={aria}
      className={`grid size-9 place-items-center rounded-lg bg-luna-card transition disabled:opacity-30 ${danger ? 'text-luna-danger hover:text-luna-danger' : 'text-luna-body hover:text-luna-primary'}`}
    >
      <Icon name={icon} className="text-lg" />
    </button>
  )
}

/** Popup chọn hiện vật đã duyệt để thêm vào phiên */
export function LotPickerDialog({ lots, onClose, onConfirm }: { lots: EligibleLot[]; onClose: () => void; onConfirm: (ids: string[]) => void }) {
  const [picked, setPicked] = useState<string[]>([])
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])
  const toggle = (id: string) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]))
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#010a11]/80 px-4 backdrop-blur-sm" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="picker-title"
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[85vh] w-full max-w-2xl flex-col rounded-xl border border-luna-primary/10 bg-luna-surface shadow-[0_24px_60px_rgb(1_10_17/0.7)]"
      >
        <div className="border-b border-white/5 p-5">
          <h2 id="picker-title" className="text-xl font-bold text-luna-text">
            Thêm hiện vật đã duyệt giá
          </h2>
          <p className="mt-1 text-xs text-luna-muted">Chỉ hiện vật đã có đề xuất giá được chủ hàng xác nhận và chưa thuộc phiên nào.</p>
        </div>
        <ul className="flex-1 overflow-y-auto p-3">
          {lots.map((l) => {
            const on = picked.includes(l.consignment_id)
            return (
              <li key={l.consignment_id}>
                <label className={`flex cursor-pointer items-center gap-3 rounded-lg p-3 transition ${on ? 'bg-luna-primary/10' : 'hover:bg-white/[0.03]'}`}>
                  <input type="checkbox" checked={on} onChange={() => toggle(l.consignment_id)} className="size-4 accent-luna-primary" />
                  <Photo url={l.image_url} alt={l.title} className="size-12 shrink-0 rounded-lg object-cover" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-semibold text-luna-text">{l.title}</span>
                    <span className="block text-xs text-luna-muted">
                      {l.category} · Ước tính {shortMoney(l.estimate_low)} – {shortMoney(l.estimate_high)}
                    </span>
                  </span>
                  <span className="shrink-0 text-sm font-bold tabular-nums text-luna-primary">{formatDong(l.opening_bid)}</span>
                </label>
              </li>
            )
          })}
        </ul>
        <div className="flex justify-end gap-3 border-t border-white/5 p-5">
          <button type="button" onClick={onClose} className={auctionGhostButton}>
            Hủy
          </button>
          <button
            type="button"
            disabled={!picked.length}
            onClick={() => onConfirm(picked)}
            className="inline-flex min-h-10 items-center rounded-lg bg-luna-primary px-5 text-sm font-bold text-luna-on-primary transition hover:bg-luna-primary-hover disabled:opacity-50"
          >
            Thêm {picked.length || ''} hiện vật
          </button>
        </div>
      </div>
    </div>
  )
}
