import { useCallback, useEffect, useState } from 'react'
import { Link, useLocation, useParams } from 'react-router-dom'
import { Icon } from '../../../components/common/Icon'
import { FinanceFooter, Money, PayoutSourceChip, PayoutStatusPill } from '../../../components/staff/finance/FinancePanels'
import {
  ApprovalCard,
  CalculationCard,
  ConditionsCard,
  ConfirmPayoutDialog,
  SellerOrderCard,
} from '../../../components/staff/finance/PayoutDetailSections'
import type { PayoutAction } from '../../../components/staff/finance/PayoutDetailSections'
import { financeCard } from '../../../components/staff/finance/financeStyles'
import { RejectReviewDialog } from '../../../components/staff/common/RejectReviewDialog'
import { getErrorMessage } from '../../../services/apiError'
import { financeService } from '../../../services/financeService'
import { useAuth } from '../../../state/authStore'
import type { PayoutDetail } from '../../../types/finance'
import { formatVnDateTime } from '../../../utils/finance'
import { formatDong } from '../../../utils/format'
import { hasPermission } from '../../../utils/permissions'
import { STAFF_FINANCE_PATHS } from '../../../utils/staffPaths'
import { backToMyTasks } from '../../../components/staff/common/backToMyTasks'

/** Ngưỡng duyệt kép hiển thị ở tiêu đề khối "Duyệt" (khớp quy tắc phía server) */
const DUAL_APPROVAL_THRESHOLD = 50_000_000

const DONE_MESSAGE: Record<PayoutAction, (p: PayoutDetail) => string> = {
  propose: () => 'Đã đề xuất giải ngân — đang chờ người duyệt thứ hai.',
  approve: (p) => `Đã duyệt và giải ngân ${formatDong(p.net_amount)} cho ${p.seller_name}.`,
  release: (p) => `Đã giải ngân ${formatDong(p.net_amount)} cho ${p.seller_name}.`,
}

/** Chi tiết một khoản giải ngân: người bán & đơn hàng, điều kiện, tính toán, quy trình duyệt; thao tác ở thanh dưới cùng. */
export function StaffFinancePayoutDetailPage() {
  const { payoutId = '' } = useParams()
  const { user } = useAuth()
  const location = useLocation()
  const backTo = (location.state as { from?: string } | null)?.from ?? STAFF_FINANCE_PATHS.payouts
  const canApprove = hasPermission(user, 'PAYOUT.APPROVE')
  const myName = user?.full_name || user?.user_name || 'Bạn'

  const [payout, setPayout] = useState<PayoutDetail | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [tick, setTick] = useState(0)
  const [confirm, setConfirm] = useState<PayoutAction | null>(null)
  const [holding, setHolding] = useState(false)
  const [unholding, setUnholding] = useState(false)
  const [busy, setBusy] = useState(false)
  const [actionError, setActionError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  const reload = useCallback(() => setTick((t) => t + 1), [])

  useEffect(() => {
    let active = true
    financeService
      .getPayout(payoutId)
      .then((next) => {
        if (!active) return
        setPayout(next)
        setError(null)
      })
      .catch((cause) => active && setError(getErrorMessage(cause)))
    return () => {
      active = false
    }
  }, [payoutId, tick])

  useEffect(() => {
    if (!notice) return
    const id = window.setTimeout(() => setNotice(null), 5000)
    return () => window.clearTimeout(id)
  }, [notice])

  async function run(action: PayoutAction | 'hold' | 'unhold', reason?: string) {
    setBusy(true)
    setActionError(null)
    try {
      const next =
        action === 'propose'
          ? await financeService.proposePayout(payoutId)
          : action === 'approve'
            ? await financeService.approvePayout(payoutId)
            : action === 'release'
              ? await financeService.releasePayout(payoutId)
              : action === 'unhold'
                ? await financeService.unholdPayout(payoutId, reason ?? '')
                : await financeService.holdPayout(payoutId, reason ?? '')
      setPayout(next)
      setConfirm(null)
      setHolding(false)
      setUnholding(false)
      const done = action === 'hold' ? `Đã tạm giữ khoản giải ngân của ${next.seller_name}.`
        : action === 'unhold' ? `Đã bỏ tạm giữ khoản giải ngân của ${next.seller_name}.` : DONE_MESSAGE[action](next)
      setNotice(done)
      // Tạm giữ / bỏ giữ chưa phải xong việc; đề xuất / duyệt / giải ngân thì về hàng đợi task của mình
      if (action !== 'hold' && action !== 'unhold') backToMyTasks(done)
    } catch (cause) {
      setActionError(getErrorMessage(cause))
    } finally {
      setBusy(false)
    }
  }

  const closeDialogs = useCallback(() => {
    setConfirm(null)
    setHolding(false)
    setUnholding(false)
    setActionError(null)
  }, [])

  if (error && !payout) {
    return (
      <section className={`${financeCard} flex flex-col items-center gap-4 px-6 py-16 text-center`}>
        <Icon name="error" className="text-4xl! text-luna-danger" />
        <h1 className="text-2xl font-bold text-luna-text">Không tải được khoản giải ngân</h1>
        <p className="text-base text-luna-muted">{error}</p>
        <div className="flex gap-3">
          <button
            type="button"
            onClick={reload}
            className="min-h-10 rounded-lg border border-white/10 bg-luna-card px-4 text-sm font-semibold text-luna-text hover:text-luna-primary"
          >
            Thử lại
          </button>
          <Link to={backTo} className="nx-gold inline-flex min-h-10 items-center px-4">
            Về danh sách giải ngân
          </Link>
        </div>
      </section>
    )
  }

  // Thao tác chính ở thanh dưới cùng theo trạng thái
  const twoStep = (payout?.required_approvals ?? 1) >= 2
  // Đồng nghiệp đang giữ task duyệt khoản này: chỉ xem, không mời thao tác (backend cũng chặn)
  const heldByOther = payout?.task_holder && !payout.task_holder.me ? payout.task_holder.name : null
  const mayAct = canApprove && !heldByOther
  let primary: { action: PayoutAction; label: string; icon: string } | null = null
  let blocked: string | null = null
  if (payout && canApprove && heldByOther) {
    blocked = `Đang do ${heldByOther} xử lý`
  } else if (payout && canApprove) {
    if (payout.status === 'ELIGIBLE') {
      primary = twoStep ? { action: 'propose', label: 'Đề xuất giải ngân', icon: 'send' } : { action: 'release', label: 'Giải ngân', icon: 'account_balance' }
    } else if (payout.status === 'PENDING_APPROVAL') {
      if (payout.proposed_by_me) blocked = 'Chờ người duyệt thứ hai'
      else primary = { action: 'approve', label: 'Duyệt & giải ngân', icon: 'task_alt' }
    } else if (payout.status === 'NOT_ELIGIBLE') {
      blocked = 'Chưa đủ điều kiện'
    }
  }
  const canHold = mayAct && (payout?.status === 'ELIGIBLE' || payout?.status === 'PENDING_APPROVAL')
  // Khoản giữ vì khiếu nại chỉ tự gỡ khi khiếu nại kết thúc; khoản Finance giữ tay thì bỏ giữ được
  const complaintHold = payout?.hold_reason === 'Đơn đang có khiếu nại'
  const canUnhold = mayAct && payout?.status === 'ON_HOLD' && !complaintHold

  return (
    <div className="flex flex-col gap-8 pb-32 sm:pb-24">
      <div className="flex flex-col gap-3 border-b border-white/5 pb-5 lg:flex-row lg:items-center lg:justify-between">
        <nav aria-label="Đường dẫn" className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-2">
          <Link to={backTo} className="inline-flex items-center gap-2 text-base font-medium text-luna-primary hover:text-luna-primary-soft">
            <Icon name="arrow_back" className="text-xl" /> Giải ngân
          </Link>
          <span aria-hidden className="text-luna-line">/</span>
          <span className="max-w-64 truncate text-base text-luna-text">{payout?.seller_name ?? '…'}</span>
          {payout && (
            <>
              <PayoutSourceChip source={payout.source} />
              <PayoutStatusPill status={payout.status} />
            </>
          )}
        </nav>
        {payout && (
          <p className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-luna-body">
            <span className="inline-flex items-center gap-1.5">
              <Icon name="schedule" className="text-base" /> Kỳ giải ngân: {payout.period_label}
            </span>
            <span aria-hidden>·</span>
            <span className={`inline-flex items-center gap-1.5 ${payout.over_standard_limit ? 'text-luna-danger' : ''}`}>
              <Icon name="verified_user" className="text-base" /> {payout.over_standard_limit ? 'Vượt hạn mức chuẩn' : 'Hạn mức chuẩn'}
            </span>
          </p>
        )}
      </div>

      <h1 className="sr-only">Chi tiết khoản giải ngân{payout ? ` của ${payout.seller_name}` : ''}</h1>

      {payout?.status === 'ON_HOLD' && payout.hold_reason && (
        <div role="status" className="flex items-start gap-3 rounded-xl border border-luna-danger/40 bg-luna-danger-fill/50 px-5 py-4">
          <Icon name="pan_tool" className="mt-0.5 text-xl text-luna-danger" />
          <div>
            <p className="font-bold text-luna-danger">{complaintHold ? 'Đang giữ do khiếu nại' : 'Đang tạm giữ'}</p>
            <p className="mt-0.5 text-sm text-luna-text">{payout.hold_reason}</p>
          </div>
        </div>
      )}
      {payout?.status === 'RELEASED' && payout.released_at && (
        <div role="status" className="flex items-start gap-3 rounded-xl border border-luna-success/30 bg-luna-success/10 px-5 py-4">
          <Icon name="check_circle" className="mt-0.5 text-xl text-luna-success" />
          <p className="text-sm text-luna-text">
            <b className="text-luna-success">Đã giải ngân</b> lúc {formatVnDateTime(payout.released_at)} tới {payout.payee_account}.
          </p>
        </div>
      )}

      {!payout ? (
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(0,0.72fr)]">
          <div className="flex flex-col gap-6">
            <div className={`${financeCard} h-64 animate-pulse`} />
            <div className={`${financeCard} h-80 animate-pulse`} />
          </div>
          <div className={`${financeCard} h-96 animate-pulse`} />
        </div>
      ) : (
        <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(0,0.72fr)]">
          <div className="flex min-w-0 flex-col gap-6">
            <SellerOrderCard payout={payout} />
            <ConditionsCard payout={payout} />
            <ApprovalCard payout={payout} threshold={DUAL_APPROVAL_THRESHOLD} myName={myName} heldBy={heldByOther} canAct={mayAct} />
          </div>
          <div className="flex min-w-0 flex-col gap-6 xl:sticky xl:top-28">
            <CalculationCard payout={payout} />
          </div>
        </div>
      )}

      <FinanceFooter />

      {payout && (
        <div className="fixed inset-x-0 bottom-0 z-30 border-t border-white/5 bg-luna-surface/95 backdrop-blur lg:left-64">
          <div className="mx-auto flex max-w-[1280px] flex-col gap-3 px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-8">
            <div className="flex items-center gap-6">
              <div>
                <p className="text-xs text-luna-muted">Thực nhận chuyển khoản</p>
                <p className="luna-num text-lg font-bold text-luna-text">
                  <Money value={payout.net_amount} unitClassName="text-xs text-luna-muted" />
                </p>
              </div>
              <span aria-hidden className="h-9 w-px bg-white/10" />
              <div className="min-w-0">
                <p className="text-xs text-luna-muted">Người thụ hưởng</p>
                <p className="truncate text-base font-medium text-luna-text">{payout.seller_name}</p>
              </div>
            </div>
            <div className="flex gap-3">
              {canUnhold && (
                <button
                  type="button"
                  onClick={() => setUnholding(true)}
                  className="min-h-11 flex-1 rounded-lg border border-luna-primary/40 px-5 text-sm font-semibold text-luna-primary transition hover:bg-luna-primary/10 sm:flex-none"
                >
                  Bỏ tạm giữ
                </button>
              )}
              {canHold && (
                <button
                  type="button"
                  onClick={() => setHolding(true)}
                  className="min-h-11 flex-1 rounded-lg border border-luna-danger/40 px-5 text-sm font-semibold text-luna-danger transition hover:bg-luna-danger-fill/60 sm:flex-none"
                >
                  Tạm giữ
                </button>
              )}
              {primary && (
                <button
                  type="button"
                  onClick={() => setConfirm(primary.action)}
                  className="nx-gold inline-flex min-h-11 flex-1 items-center justify-center gap-2 whitespace-nowrap px-4 sm:flex-none sm:px-6 sm:text-base!"
                >
                  <Icon name={primary.icon} className="text-xl!" /> {primary.label}
                </button>
              )}
              {blocked && (
                <span className="inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-lg border border-white/10 px-5 text-sm font-semibold text-luna-muted sm:flex-none">
                  <Icon name="hourglass_top" className="text-lg" /> {blocked}
                </span>
              )}
              {!canApprove && <span className="text-sm text-luna-muted">Bạn chỉ có quyền xem khoản giải ngân này.</span>}
            </div>
          </div>
        </div>
      )}

      {notice && (
        <div role="status" className="fixed bottom-28 right-6 z-40 flex max-w-sm items-start gap-2 rounded-xl border border-luna-primary/30 bg-luna-card px-4 py-3 text-sm text-luna-text shadow-[0_16px_40px_rgb(1_10_17/0.6)] sm:bottom-24">
          <Icon name="check_circle" className="mt-px text-lg text-luna-primary" />
          {notice}
        </div>
      )}

      {payout && confirm && (
        <ConfirmPayoutDialog payout={payout} action={confirm} busy={busy} error={actionError} onCancel={closeDialogs} onConfirm={() => void run(confirm)} />
      )}
      {payout && holding && (
        <RejectReviewDialog
          busy={busy}
          error={actionError}
          onCancel={closeDialogs}
          onConfirm={(reason) => void run('hold', reason)}
          title="Tạm giữ khoản giải ngân"
          description={`Khoản ${formatDong(payout.net_amount)} của ${payout.seller_name} sẽ chuyển sang "Đang giữ" cho tới khi xác minh xong.`}
          label="Lý do tạm giữ"
          placeholder="Ví dụ: Người mua mở khiếu nại về tình trạng sản phẩm, cần xác minh trước khi giải ngân…"
          requiredMessage="Vui lòng nhập lý do tạm giữ."
          submitLabel="Tạm giữ"
        />
      )}
      {payout && unholding && (
        <RejectReviewDialog
          busy={busy}
          error={actionError}
          onCancel={closeDialogs}
          onConfirm={(reason) => void run('unhold', reason)}
          title="Bỏ tạm giữ khoản giải ngân"
          description={`Khoản ${formatDong(payout.net_amount)} của ${payout.seller_name} sẽ trở lại hàng chờ giải ngân.`}
          label="Kết quả xác minh"
          placeholder="Ví dụ: Đã xác minh với người bán, không có vấn đề…"
          requiredMessage="Vui lòng ghi kết quả xác minh."
          submitLabel="Bỏ tạm giữ"
        />
      )}
    </div>
  )
}
