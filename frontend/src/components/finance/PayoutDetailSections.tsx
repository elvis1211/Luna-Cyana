import { useEffect } from 'react'
import type { ReactNode } from 'react'
import { Icon } from '../common/Icon'
import type { ApprovalStep, PayoutDetail } from '../../types/finance'
import { formatVnDateTime } from '../../utils/finance'
import { formatCount } from '../../utils/format'
import { Money } from './FinancePanels'
import { financeCard } from './financeStyles'


const initials = (name: string, max = 3) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => w[0])
    .join('')
    .slice(-max)
    .toUpperCase()

/** Khung card có tiêu đề + nhãn phụ bên phải */
export function DetailCard({ icon, title, aside, children }: { icon: string; title: string; aside?: ReactNode; children: ReactNode }) {
  return (
    <section className={`${financeCard} p-6`}>
      <div className="flex items-center justify-between gap-3 border-b border-white/5 pb-5">
        <h2 className="flex items-center gap-3 text-xl font-bold text-stone-50">
          <Icon name={icon} className="text-2xl text-amber-300" />
          {title}
        </h2>
        {aside && <span className="hidden shrink-0 text-right font-mono sm:inline text-xs uppercase tracking-[0.12em] text-stone-400">{aside}</span>}
      </div>
      <div className="pt-5">{children}</div>
    </section>
  )
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="min-w-0 rounded-lg border border-white/5 bg-[#03111c]/60 px-4 py-3.5">
      <p className="text-sm text-stone-400">{label}</p>
      <div className="mt-1.5 text-base font-medium text-stone-50">{children}</div>
    </div>
  )
}

export function SellerOrderCard({ payout }: { payout: PayoutDetail }) {
  return (
    <DetailCard icon="storefront" title="Người bán và đơn hàng" aside="Chi tiết đối tác">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Field label="Tên người bán">
          <span className="flex items-center gap-2.5">
            <span aria-hidden className="grid h-7 min-w-7 place-items-center rounded-md bg-[#0a2537] px-1 text-xs font-bold text-stone-100">
              {initials(payout.seller_name)}
            </span>
            <span className="truncate">{payout.seller_name}</span>
          </span>
        </Field>
        <Field label="Sản phẩm">
          <span className="line-clamp-2">{payout.product_name}</span>
        </Field>
        <Field label="Ngày giao hàng thành công">
          <span className="tabular-nums">{formatVnDateTime(payout.delivered_at)}</span>
        </Field>
        <Field label="Phương thức thanh toán">
          {payout.payment_method === 'COD' ? (
            <span className="flex flex-wrap items-center gap-2 text-sm font-normal text-stone-300">
              <span className="rounded bg-amber-300/10 px-2 py-0.5 font-mono text-xs font-semibold text-amber-300">COD</span>
              (Thu hộ bằng tiền mặt)
            </span>
          ) : (
            <span className="flex flex-wrap items-center gap-2 text-sm font-normal text-stone-300">
              <span className="rounded bg-[#0a2537] px-2 py-0.5 font-mono text-xs font-semibold text-stone-100">Ví</span>
              (Thanh toán trực tuyến)
            </span>
          )}
        </Field>
      </div>
    </DetailCard>
  )
}

export function ConditionsCard({ payout }: { payout: PayoutDetail }) {
  return (
    <DetailCard icon="fact_check" title="Điều kiện giải ngân" aside={<span className="text-amber-300">{payout.conditions.length} tiêu chí bắt buộc</span>}>
      <ul className="flex flex-col gap-4">
        {payout.conditions.map((c) => (
          <li
            key={c.key}
            className={`flex items-start gap-3 rounded-lg border px-4 py-4 ${c.met ? 'border-white/5 bg-[#03111c]/60' : 'border-red-400/30 bg-red-900/30'}`}
          >
            <span
              aria-hidden
              className={`mt-0.5 grid size-6 shrink-0 place-items-center rounded-full border ${
                c.met ? 'border-amber-300/50 text-amber-300' : 'border-red-400/60 text-red-400'
              }`}
            >
              <Icon name={c.met ? 'check' : 'close'} className="text-base!" />
            </span>
            <div className="min-w-0">
              <p className="text-base font-medium text-stone-50">
                {c.label}
                <span className="sr-only">{c.met ? ' — đạt' : ' — chưa đạt'}</span>
              </p>
              <p className="mt-0.5 text-sm text-stone-400">{c.detail}</p>
            </div>
          </li>
        ))}
      </ul>
    </DetailCard>
  )
}

function CalcRow({ label, tag, children, negative = false }: { label: string; tag?: string; children: ReactNode; negative?: boolean }) {
  return (
    <div className="flex items-center justify-between gap-4 py-3">
      <dt className="flex flex-wrap items-center gap-2 text-base text-stone-200">
        {label}
        {tag && <span className="rounded bg-[#0a2537] px-1.5 py-0.5 font-mono text-xs text-stone-400">{tag}</span>}
      </dt>
      <dd className={`font-mono text-base ${negative ? 'text-red-400' : 'text-stone-50'}`}>{children}</dd>
    </div>
  )
}

const pct = (rate: number) => `${formatCount(Math.round(rate * 1000) / 10)}%`

export function CalculationCard({ payout }: { payout: PayoutDetail }) {
  return (
    <DetailCard icon="calculate" title="Tính toán" aside="Đơn vị tiền: VND">
      <dl>
        <CalcRow label="Tổng giá trị">
          <Money value={payout.gross_amount} unitClassName="text-xs text-stone-400" />
        </CalcRow>
        <CalcRow label="Hoa hồng sàn" tag={`(${pct(payout.commission_rate)})`} negative>
          −<Money value={payout.commission} unitClassName="text-xs" />
        </CalcRow>
        <CalcRow label="Phí hạ tầng" tag="(Cố định)" negative>
          −<Money value={payout.infra_fee} unitClassName="text-xs" />
        </CalcRow>
      </dl>
      <div className="mt-4 rounded-xl border border-amber-300/15 bg-[#0a2537]/70 px-5 py-4">
        <p className="text-base font-bold text-stone-50">Thực nhận</p>
        <p className="mt-2 text-right font-mono text-[clamp(1.75rem,4vw,2.25rem)] font-bold leading-tight text-amber-300">
          <Money value={payout.net_amount} unitClassName="text-xl" />
        </p>
        <p className="mt-1 text-right font-mono text-xs text-stone-400">Tài khoản đích: {payout.payee_account}</p>
      </div>
      <dl className="mt-4 flex flex-col gap-2 rounded-lg border border-white/5 bg-[#03111c]/70 px-4 py-3 font-mono text-xs">
        <div className="flex justify-between gap-3">
          <dt className="text-stone-400">Tài khoản trích nợ:</dt>
          <dd className="text-right text-stone-100">{payout.debit_account}</dd>
        </div>
        <div className="flex justify-between gap-3">
          <dt className="text-stone-400">Hạch toán:</dt>
          <dd className="inline-flex items-center gap-1.5 text-amber-300">
            {payout.ledger.from} <Icon name="arrow_right_alt" className="text-base!" /> {payout.ledger.to}
          </dd>
        </div>
        <div className="flex justify-between gap-3">
          <dt className="text-stone-400">Phí giao dịch liên ngân hàng:</dt>
          <dd className="text-right text-stone-100">
            {payout.interbank_fee ? <Money value={payout.interbank_fee} /> : '0đ (Sàn đài thọ)'}
          </dd>
        </div>
      </dl>
    </DetailCard>
  )
}

type StepState = 'done' | 'current' | 'waiting'

function TimelineStep({ index, heading, state, badge, children }: { index: number; heading: string; state: StepState; badge?: ReactNode; children: ReactNode }) {
  return (
    <li className="relative pl-10">
      <span
        aria-hidden
        className={`absolute left-0 top-5 grid size-6 place-items-center rounded-full border-2 ${
          state === 'done'
            ? 'border-amber-300 bg-amber-300 text-amber-950'
            : state === 'current'
              ? 'border-[#f6c453] bg-[#03111c] text-[#f6c453]'
              : 'border-stone-600 bg-[#03111c] text-stone-500'
        }`}
      >
        {state === 'done' ? <Icon name="check" className="text-sm! font-bold" /> : <span className="size-2 rounded-full bg-current" />}
      </span>
      <div className="rounded-lg border border-white/5 bg-[#03111c]/60 px-4 py-3.5">
        <div className="flex items-center justify-between gap-3">
          <p className="font-mono text-xs uppercase tracking-[0.1em] text-stone-400">
            Bước {index}: {heading}
          </p>
          {badge}
        </div>
        <div className="mt-2">{children}</div>
      </div>
    </li>
  )
}

function Person({ name, title, sub }: { name: string; title?: string; sub: string }) {
  return (
    <div className="flex items-center gap-3">
      <span aria-hidden className="grid size-9 shrink-0 place-items-center rounded-full border border-white/10 bg-[#0a2537] text-xs font-bold text-stone-100">
        {initials(name, 2)}
      </span>
      <div className="min-w-0">
        <p className="text-base font-medium text-stone-50">
          {name}
          {title && <span className="font-normal text-stone-300"> ({title})</span>}
        </p>
        <p className="font-mono text-xs text-stone-400">{sub}</p>
      </div>
    </div>
  )
}

const stepSub = (step: ApprovalStep) => formatVnDateTime(step.at)

/** Quy trình duyệt: 2 bước (đề xuất + người duyệt thứ hai) cho khoản lớn, 1 bước cho khoản nhỏ */
export function ApprovalCard({ payout, threshold, myName }: { payout: PayoutDetail; threshold: number; myName: string }) {
  const twoStep = payout.required_approvals >= 2
  const [first, second] = payout.approvals
  const open = payout.status === 'ELIGIBLE' || payout.status === 'PENDING_APPROVAL'
  const waitBadge = (text: string) => <span className="font-mono text-xs font-semibold text-[#f6c453]">{text}</span>
  const doneBadge = <span className="font-mono text-xs font-semibold text-amber-300">Đã xong</span>

  return (
    <DetailCard
      icon="verified_user"
      title={twoStep ? `Duyệt (Khoản từ ${formatCount(threshold)}đ)` : 'Duyệt'}
      aside={twoStep ? 'Quy trình 2 bước' : 'Quy trình 1 bước'}
    >
      <ol className="relative flex flex-col gap-4 before:absolute before:bottom-8 before:left-[11px] before:top-8 before:w-0.5 before:bg-white/10">
        <TimelineStep
          index={1}
          heading={twoStep ? 'Người đề xuất' : 'Người giải ngân'}
          state={first ? 'done' : open ? 'current' : 'waiting'}
          badge={first ? doneBadge : open ? waitBadge(twoStep ? 'Chờ đề xuất' : 'Chờ giải ngân') : undefined}
        >
          {first ? (
            <Person name={first.name} title={first.title} sub={stepSub(first)} />
          ) : (
            <Person name={myName} sub={open ? 'Bạn có thể thực hiện bước này' : 'Chưa thực hiện'} />
          )}
        </TimelineStep>
        {twoStep && (
          <TimelineStep
            index={2}
            heading="Người duyệt thứ hai"
            state={second ? 'done' : payout.status === 'PENDING_APPROVAL' ? 'current' : 'waiting'}
            badge={second ? doneBadge : payout.status === 'PENDING_APPROVAL' ? waitBadge('Chờ duyệt') : undefined}
          >
            {second ? (
              <Person name={second.name} title={second.title} sub={stepSub(second)} />
            ) : payout.status === 'PENDING_APPROVAL' && !payout.proposed_by_me ? (
              <Person name={myName} sub="Chờ bạn xác nhận giao dịch" />
            ) : (
              <p className="text-sm text-stone-300">
                {payout.status === 'PENDING_APPROVAL' ? 'Chờ một nhân viên tài chính khác xác nhận giao dịch' : 'Sau khi có đề xuất'}
              </p>
            )}
          </TimelineStep>
        )}
      </ol>
      {twoStep && (
        <p className="mt-5 flex items-center gap-2 border-t border-white/5 pt-4 text-sm italic text-stone-400">
          <Icon name="info" className="text-base not-italic" /> Người đề xuất không thể là người duyệt.
        </p>
      )}
    </DetailCard>
  )
}

export type PayoutAction = 'propose' | 'approve' | 'release'

const CONFIRM: Record<PayoutAction, { title: string; note: string; submit: string }> = {
  propose: {
    title: 'Xác nhận đề xuất giải ngân',
    note: 'Khoản sẽ chuyển sang "Chờ duyệt cấp 2". Một nhân viên tài chính khác cần duyệt trước khi tiền được chuyển.',
    submit: 'Đề xuất giải ngân',
  },
  approve: {
    title: 'Xác nhận duyệt & giải ngân',
    note: 'Tiền sẽ được chuyển ngay tới tài khoản người bán. Thao tác này không thể hoàn tác.',
    submit: 'Duyệt & giải ngân',
  },
  release: {
    title: 'Xác nhận giải ngân',
    note: 'Tiền sẽ được chuyển ngay tới tài khoản người bán. Thao tác này không thể hoàn tác.',
    submit: 'Giải ngân',
  },
}

/** Popup xác nhận trước khi đề xuất / duyệt / giải ngân */
export function ConfirmPayoutDialog({
  payout,
  action,
  busy,
  error,
  onCancel,
  onConfirm,
}: {
  payout: PayoutDetail
  action: PayoutAction
  busy: boolean
  error: string | null
  onCancel: () => void
  onConfirm: () => void
}) {
  const c = CONFIRM[action]
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !busy) onCancel()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [busy, onCancel])

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#010a11]/80 px-4 backdrop-blur-sm" onClick={busy ? undefined : onCancel}>
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="confirm-payout-title"
        aria-describedby="confirm-payout-note"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded-xl border border-amber-300/15 bg-[#061b2a] p-6 shadow-[0_24px_60px_rgb(1_10_17/0.7)]"
      >
        <span className="grid size-12 place-items-center rounded-full bg-amber-300/10 text-amber-300">
          <Icon name={action === 'propose' ? 'send' : 'account_balance'} className="text-2xl" />
        </span>
        <h2 id="confirm-payout-title" className="mt-4 text-xl font-bold text-stone-50">
          {c.title}
        </h2>
        <dl className="mt-4 flex flex-col gap-2 rounded-lg border border-white/5 bg-[#03111c]/70 px-4 py-3 text-sm">
          <div className="flex justify-between gap-3">
            <dt className="text-stone-400">Người thụ hưởng</dt>
            <dd className="text-right font-medium text-stone-50">{payout.seller_name}</dd>
          </div>
          <div className="flex justify-between gap-3">
            <dt className="text-stone-400">Tài khoản đích</dt>
            <dd className="text-right font-mono text-stone-100">{payout.payee_account}</dd>
          </div>
          <div className="flex items-baseline justify-between gap-3 border-t border-white/5 pt-2">
            <dt className="text-stone-400">Thực nhận</dt>
            <dd className="font-mono text-lg font-bold text-amber-300">
              <Money value={payout.net_amount} unitClassName="text-xs" />
            </dd>
          </div>
        </dl>
        <p id="confirm-payout-note" className="mt-4 text-sm leading-6 text-stone-300">
          {c.note}
        </p>
        {error && (
          <p role="alert" className="mt-3 flex items-start gap-1.5 text-sm text-red-400">
            <Icon name="error" className="mt-0.5 text-base" />
            {error}
          </p>
        )}
        <div className="mt-6 flex justify-end gap-3">
          <button
            type="button"
            onClick={onCancel}
            disabled={busy}
            className="min-h-10 rounded-lg border border-stone-700 bg-[#0a2537] px-5 text-sm font-semibold text-stone-100 transition hover:border-amber-300/50 disabled:opacity-50"
          >
            Hủy
          </button>
          <button type="button" autoFocus onClick={onConfirm} disabled={busy} className="nx-gold min-h-10 px-5 disabled:opacity-60">
            {busy ? 'Đang xử lý…' : c.submit}
          </button>
        </div>
      </div>
    </div>
  )
}
