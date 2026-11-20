import { useCallback, useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { BuyerLayout } from '../../components/buyer/BuyerLayout'
import { notifyWalletChanged, useBuyerShell } from '../../components/buyer/buyerShell'
import { Banner, PageHeader, Pill, Select } from '../../components/buyer/BuyerUi'
import { btnGhost, btnPrimary, relativeDay } from '../../components/buyer/buyerStyles'
import { money } from '../../components/guest/lunaFormat'
import { Icon } from '../../components/common/Icon'
import { useAuth } from '../../state/authStore'
import { getErrorMessage } from '../../services/apiError'
import { TOPUP_MAX, TOPUP_MIN, createTopup, getWallet, processTopupReturn } from '../../services/walletService'
import type { BuyerWallet, WalletTopup } from '../../services/walletService'
import { useBalanceHidden, MASKED_AMOUNT } from '../../hooks/useBalanceHidden'

const MIN = TOPUP_MIN
const MAX = TOPUP_MAX
const QUICK = [1_000_000, 5_000_000, 10_000_000, 50_000_000]
const STATUS_VIEW = {
  SUCCESS: { label: 'Thành công', tone: 'ok', icon: 'check_circle' },
  PENDING: { label: 'Chờ xác nhận', tone: 'warn', icon: 'sync' },
  FAILED: { label: 'Thất bại', tone: 'alert', icon: 'cancel' },
} as const

type ReturnResult = { kind: 'success' | 'pending' | 'failed'; amount?: number; reference?: string; message?: string }

/** "10000000" → "10.000.000" để hiển thị trong ô nhập */
const groupDigits = (digits: string) => digits.replace(/\B(?=(\d{3})+(?!\d))/g, '.')

/**
 * Ví của tôi (Ví_nạp_tiền_buyer.html): GET /wallet (số dư, tiền cọc khoá, lịch sử nạp), POST /wallet/topups (VNPAY),
 * POST /wallet/topups/return (xác nhận khi VNPAY chuyển về trang này với vnp_*).
 */
export function BuyerWalletPage() {
  return (
    <BuyerLayout title="Ví của tôi">
      <Wallet />
    </BuyerLayout>
  )
}

function Wallet() {
  const { user } = useAuth()
  const { summary } = useBuyerShell()
  const { hidden, toggle } = useBalanceHidden()
  const [wallet, setWallet] = useState<BuyerWallet | null>(null)
  const [loadError, setLoadError] = useState('')
  // ?nap=<số tiền>: điền sẵn (vd. từ hộp thoại đặt cọc khi thiếu số dư)
  const [digits, setDigits] = useState(() => {
    const preset = new URLSearchParams(window.location.search).get('nap') ?? ''
    return /^\d{5,9}$/.test(preset) ? preset : '1000000'
  })
  const [error, setError] = useState('')
  const [returned, setReturned] = useState<ReturnResult | null>(null)
  const [returnedRef] = useState(() => new URLSearchParams(window.location.search).get('vnp_TxnRef') ?? '')
  const [busy, setBusy] = useState(false)
  const [refreshing, setRefreshing] = useState(false)
  const [filter, setFilter] = useState<'' | WalletTopup['status']>('')
  const [openRef, setOpenRef] = useState<string | null>(null)
  const [now, setNow] = useState(() => Date.now())
  const lock = useRef(false)
  const rechargeRef = useRef<HTMLDivElement>(null)

  const apply = useCallback((next: BuyerWallet) => {
    setWallet(next)
    setNow(Date.now())
    setLoadError('')
    notifyWalletChanged()
  }, [])

  const load = useCallback(() => getWallet().then(apply), [apply])

  useEffect(() => {
    let active = true
    const params = new URLSearchParams(window.location.search)
    const reference = params.get('vnp_TxnRef') ?? ''
    const refresh = () => {
      getWallet().then((w) => active && apply(w)).catch((e) => active && setLoadError(getErrorMessage(e)))
    }
    if (reference) {
      // VNPAY chuyển về: gửi toàn bộ vnp_* cho backend xác nhận rồi xoá khỏi URL
      const fields: Record<string, string> = {}
      params.forEach((value, k) => { if (k.startsWith('vnp_')) fields[k] = value })
      processTopupReturn(fields)
        .then((t) => {
          if (!active) return
          setReturned({ kind: t.status === 'SUCCESS' ? 'success' : t.status === 'FAILED' ? 'failed' : 'pending', amount: t.amount, reference: t.reference })
        })
        .catch((e) => active && setReturned({ kind: 'pending', message: `Hệ thống chưa xác nhận được giao dịch. ${getErrorMessage(e)}` }))
        .finally(() => {
          refresh()
          const clean = new URL(window.location.href)
          for (const k of [...clean.searchParams.keys()]) if (k.startsWith('vnp_')) clean.searchParams.delete(k)
          window.history.replaceState({}, '', `${clean.pathname}${clean.search}${clean.hash}`)
        })
    } else refresh()
    const id = window.setInterval(refresh, 10_000)
    window.addEventListener('focus', refresh)
    return () => { active = false; clearInterval(id); window.removeEventListener('focus', refresh) }
  }, [apply])

  const amount = Number(digits || '0')
  const valid = Number.isInteger(amount) && amount >= MIN && amount <= MAX
  const canTopup = !!wallet?.topupEnabled

  async function topup() {
    if (lock.current || !user || !canTopup || !valid) return
    lock.current = true
    setBusy(true)
    setError('')
    try {
      const next = await createTopup(amount, String(user.user_id))
      await load()
      if (next.status === 'PENDING') window.location.assign(next.paymentUrl)
    } catch (e) {
      setError(getErrorMessage(e))
    } finally {
      lock.current = false
      setBusy(false)
    }
  }

  async function refreshNow() {
    setRefreshing(true)
    try { await load() } catch (e) { setLoadError(getErrorMessage(e)) } finally { setRefreshing(false) }
  }

  const goRecharge = (value?: number) => {
    if (value) setDigits(String(value))
    rechargeRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  const show = (v: number | undefined) => (hidden ? MASKED_AMOUNT : money(v))
  const topups = (wallet?.topups ?? []).filter((t) => !filter || t.status === filter)

  return (
    <div className="flex flex-col gap-8">
      {returned && <ReturnBanner result={returned} hidden={hidden} onClose={() => setReturned(null)} onRetry={() => { setReturned(null); goRecharge(returned.amount) }} onRecheck={() => void refreshNow()} />}

      <PageHeader trail={['Tài khoản người mua', 'Quản lý tài chính']} title="Ví của tôi" text="Quản lý số dư và nạp tiền để đặt cọc khi tham gia đấu giá." />

      {!wallet && loadError ? (
        <Banner tone="alert" icon="cloud_off" title="Không tải được ví" action={<button type="button" disabled={refreshing} onClick={() => void refreshNow()} className={btnGhost}>{refreshing ? 'Đang tải…' : 'Thử lại'}</button>}>
          {loadError}
        </Banner>
      ) : null}

      {/* Số dư */}
      <section aria-label="Số dư ví" className="grid gap-4 md:grid-cols-2">
        <div className="relative flex flex-col justify-between gap-6 overflow-hidden rounded-luna border border-luna-primary/30 bg-gradient-to-br from-luna-primary/15 via-luna-elevated/70 to-luna-card p-6 shadow-[0_12px_32px_-8px_rgb(1_10_17/0.65)] sm:p-7">
          <div className="pointer-events-none absolute -right-16 -top-16 size-48 rounded-full bg-luna-primary/10 blur-3xl" aria-hidden="true" />
          <div className="relative flex items-center justify-between">
            <span className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-luna-primary"><span className="size-1.5 rounded-full bg-luna-primary" />Số dư khả dụng</span>
            <button type="button" onClick={toggle} aria-pressed={hidden} aria-label={hidden ? 'Hiện số dư' : 'Ẩn số dư'} className="grid size-9 place-items-center rounded-full text-luna-body transition-colors hover:bg-luna-elevated hover:text-luna-primary">
              <Icon name={hidden ? 'visibility_off' : 'visibility'} className="text-xl" />
            </button>
          </div>
          <div className="relative">
            <p className="luna-num break-words text-4xl font-bold tracking-tight text-luna-text sm:text-5xl">{wallet ? show(wallet.balance) : '—'}</p>
            <p className="mt-2 text-sm text-luna-body">Dùng để đặt cọc khi tham gia đấu giá.</p>
          </div>
          <div className="relative flex flex-wrap items-center justify-between gap-3 border-t border-luna-line/60 pt-4">
            <span className="flex items-center gap-1.5 text-xs text-luna-body"><Icon name="verified" className="text-base text-luna-primary" />Ví {wallet?.status === 'ACTIVE' ? 'đang hoạt động' : wallet ? 'chưa kích hoạt' : '…'}</span>
            <button type="button" onClick={() => goRecharge()} className={btnPrimary}><Icon name="add" className="text-base" />Nạp tiền ngay</button>
          </div>
        </div>

        <div className="relative flex flex-col justify-between gap-6 overflow-hidden rounded-luna border border-luna-line bg-luna-elevated/50 p-6 shadow-[0_12px_32px_-8px_rgb(1_10_17/0.65)] sm:p-7">
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-luna-body"><span className="size-1.5 rounded-full bg-luna-primary" />Tiền cọc đang khoá</span>
            <span className="grid size-9 place-items-center rounded-full bg-luna-elevated text-luna-primary-soft"><Icon name="lock" className="text-xl" /></span>
          </div>
          <div>
            <p className="luna-num break-words text-3xl font-bold tracking-tight text-luna-text sm:text-4xl">{wallet ? show(wallet.heldBalance) : '—'}</p>
            <p className="mt-2 text-sm text-luna-body">Đang khoá cho các phiên bạn tham gia, không tính vào số dư khả dụng.</p>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-luna-line/60 pt-4">
            <span className="text-xs text-luna-body">{summary ? <>Đang tham gia <span className="luna-num font-semibold text-luna-text">{summary.active}</span> phiên đấu giá</> : 'Các phiên đang tham gia'}</span>
            <Link to="/buyer/history" className="flex items-center gap-1 text-xs font-semibold text-luna-primary hover:underline">Chi tiết <Icon name="arrow_forward" className="text-sm" /></Link>
          </div>
        </div>
      </section>

      {/* Nạp tiền */}
      <div ref={rechargeRef} className="scroll-mt-24 rounded-luna border border-luna-line bg-luna-elevated/50 shadow-[0_12px_32px_-8px_rgb(1_10_17/0.65)]">
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-luna-line/60 p-5 sm:px-7">
          <div>
            <h2 className="text-xl font-semibold text-luna-text">Nạp tiền vào ví</h2>
            <p className="mt-1 text-sm text-luna-body">Thanh toán qua cổng VNPAY (QR hoặc thẻ nội địa).</p>
          </div>
          <span className="flex items-center gap-1.5 rounded-full bg-luna-elevated px-3 py-1 text-[11px] font-semibold text-luna-primary"><Icon name="security" className="text-sm" />Thanh toán bảo mật</span>
        </div>
        <form className="grid gap-6 p-5 sm:p-7 lg:grid-cols-12" onSubmit={(e) => { e.preventDefault(); void topup() }}>
          <div className="flex min-w-0 flex-col gap-6 lg:col-span-7">
            <div>
              <label htmlFor="topup-amount" className="mb-2 flex flex-wrap items-center justify-between gap-2 text-sm font-medium text-luna-text">
                Số tiền muốn nạp
                <span className="luna-num text-xs font-normal text-luna-body">Hạn mức: {money(MIN)} – {money(MAX)}</span>
              </label>
              <div className={`flex items-center gap-2 rounded-luna-sm border bg-luna-surface/80 px-4 transition focus-within:ring-2 ${valid || !digits ? 'border-luna-line focus-within:border-luna-primary focus-within:ring-luna-primary/20' : 'border-luna-danger/60 focus-within:ring-luna-danger/20'}`}>
                <span className="text-xl font-semibold text-luna-body">₫</span>
                <input
                  id="topup-amount"
                  inputMode="numeric"
                  autoComplete="off"
                  value={groupDigits(digits)}
                  onChange={(e) => setDigits(e.target.value.replace(/\D/g, '').replace(/^0+/, '').slice(0, 9))}
                  disabled={busy || !canTopup}
                  aria-invalid={!valid}
                  aria-describedby="topup-help"
                  placeholder="0"
                  className="luna-num min-w-0 flex-1 bg-transparent py-4 text-2xl font-bold text-luna-text outline-none placeholder:text-luna-muted disabled:opacity-50"
                />
                {digits && (
                  <button type="button" onClick={() => setDigits('')} aria-label="Xoá số tiền" className="text-luna-body hover:text-luna-text"><Icon name="cancel" className="text-xl" /></button>
                )}
              </div>
              <p id="topup-help" className={`mt-2 flex items-center gap-1 text-xs ${valid || !digits ? 'text-luna-body' : 'text-luna-danger'}`}>
                {!valid && digits && <Icon name="error" className="text-sm" />}
                {valid || !digits ? 'Nhập số nguyên từ 10.000 đến 50.000.000 VND.' : 'Vui lòng nhập trong hạn mức 10.000 – 50.000.000 VND.'}
              </p>
            </div>

            <div>
              <p className="mb-2 text-xs font-medium text-luna-body">Chọn nhanh số tiền:</p>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                {QUICK.map((v) => (
                  <button
                    key={v}
                    type="button"
                    disabled={busy || !canTopup}
                    aria-pressed={amount === v}
                    onClick={() => setDigits(String(v))}
                    className={`luna-num rounded-luna-sm border px-2 py-2.5 text-sm font-semibold transition-colors disabled:opacity-40 ${amount === v ? 'border-luna-primary bg-luna-primary/10 text-luna-primary' : 'border-luna-line text-luna-body hover:border-luna-primary/50 hover:text-luna-text'}`}
                  >
                    {money(v)}
                  </button>
                ))}
              </div>
            </div>

            <fieldset className="flex min-w-0 flex-col gap-2.5">
              <legend className="mb-2 text-sm font-medium text-luna-text">Phương thức thanh toán</legend>
              <Method name="Cổng VNPAY (QR & thẻ nội địa)" text="Quét QR bằng ứng dụng ngân hàng hoặc ví điện tử, hoặc dùng thẻ ATM nội địa." badge="KHUYÊN DÙNG" selected logo={<span className="text-xs font-black tracking-tight"><span className="text-[#e3262f]">VN</span><span className="text-[#0a5aa6]">PAY</span></span>} />
              <Method name="Thẻ quốc tế Visa / Mastercard / JCB" text="Thanh toán trực tiếp bằng thẻ quốc tế." badge="SẮP CÓ" logo={<Icon name="credit_card" className="text-xl text-luna-body" />} />
              <Method name="PayPal" text="Dành cho người dùng quốc tế." badge="SẮP CÓ" logo={<Icon name="account_balance" className="text-xl text-luna-body" />} />
            </fieldset>
          </div>

          <div className="flex min-w-0 flex-col justify-between gap-5 rounded-luna border border-luna-line bg-luna-card/80 p-5 lg:col-span-5">
            <div>
              <div className="flex items-center justify-between border-b border-luna-line/60 pb-3">
                <span className="text-xs font-semibold uppercase tracking-wider text-luna-body">Tóm tắt giao dịch</span>
                <Pill tone="cyan">VNPAY</Pill>
              </div>
              <dl className="mt-4 flex flex-col gap-3 text-sm">
                <div className="flex justify-between gap-3"><dt className="text-luna-body">Số tiền nạp</dt><dd className="luna-num font-semibold text-luna-text">{valid ? money(amount) : '—'}</dd></div>
                <div className="flex justify-between gap-3"><dt className="text-luna-body">Phí giao dịch</dt><dd className="luna-num text-luna-text">0 ₫</dd></div>
                <div className="flex justify-between gap-3"><dt className="text-luna-body">Cổng thanh toán</dt><dd className="text-luna-text">VNPAY</dd></div>
                <div className="mt-1 flex items-baseline justify-between gap-3 border-t border-dashed border-luna-line pt-4">
                  <dt className="font-semibold text-luna-text">Thực nhận vào ví</dt>
                  <dd className="luna-num text-2xl font-bold text-luna-primary">{valid ? money(amount) : '—'}</dd>
                </div>
              </dl>
            </div>
            <div className="flex flex-col gap-3">
              {error && <p role="alert" className="rounded-luna-sm border border-luna-danger/40 bg-luna-danger-fill/50 p-3 text-xs text-luna-danger">{error}</p>}
              {wallet && (!canTopup || wallet.status !== 'ACTIVE') && (
                <p role="status" className="rounded-luna-sm border border-luna-primary/40 bg-luna-primary/10 p-3 text-xs text-luna-primary-soft">
                  {wallet.status !== 'ACTIVE' ? 'Ví chưa được kích hoạt. Vui lòng liên hệ hỗ trợ.' : 'Chức năng nạp tiền đang tạm ngưng. Vui lòng thử lại sau.'}
                </p>
              )}
              <button type="submit" disabled={busy || !valid || !canTopup} className={`${btnPrimary} w-full !py-3.5 !text-sm`}>
                {busy ? 'Đang chuyển tới VNPAY…' : 'Tiếp tục tới VNPAY'}
                <Icon name="arrow_forward" className="text-lg" />
              </button>
              <p className="text-center text-xs leading-relaxed text-luna-body">Số dư được cập nhật sau khi VNPAY xác nhận thanh toán.</p>
            </div>
          </div>
        </form>
      </div>

      {/* Lịch sử nạp tiền */}
      <section aria-labelledby="topup-history" className="flex flex-col gap-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 id="topup-history" className="text-xl font-semibold text-luna-text">Lịch sử nạp tiền</h2>
            <p className="mt-1 text-sm text-luna-body">Các lần nạp tiền vào ví và trạng thái thanh toán.</p>
          </div>
          <div className="flex items-center gap-2">
            <Select label="Lọc trạng thái giao dịch" value={filter} onChange={(v) => setFilter(v as typeof filter)} className="w-48">
              <option value="">Tất cả trạng thái</option>
              <option value="SUCCESS">Thành công</option>
              <option value="PENDING">Chờ xác nhận</option>
              <option value="FAILED">Thất bại</option>
            </Select>
            <button type="button" disabled={refreshing} onClick={() => void refreshNow()} aria-label="Làm mới" title="Làm mới" className="grid size-10 shrink-0 place-items-center rounded-full border border-luna-line text-luna-body transition-colors hover:text-luna-primary disabled:opacity-50">
              <Icon name="refresh" className={`text-xl ${refreshing ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </div>

        <div className="overflow-hidden rounded-luna border border-luna-line bg-luna-elevated/50">
          {!wallet ? (
            <div className="h-40 motion-safe:animate-pulse" aria-busy="true" />
          ) : topups.length === 0 ? (
            <div className="flex flex-col items-center gap-3 px-6 py-14 text-center">
              <span className="grid size-14 place-items-center rounded-full border border-luna-primary/30 bg-luna-elevated text-luna-primary"><Icon name="wallet" className="text-2xl" /></span>
              <p className="font-semibold text-luna-text">{filter ? 'Không có giao dịch ở trạng thái này' : 'Chưa có lần nạp nào'}</p>
              <p className="max-w-md text-sm text-luna-body">{filter ? 'Chọn “Tất cả trạng thái” để xem toàn bộ lịch sử.' : 'Lịch sử nạp tiền sẽ xuất hiện ở đây sau giao dịch đầu tiên.'}</p>
            </div>
          ) : (
            <>
              <div className="hidden grid-cols-[1.3fr_1fr_1fr_0.7fr_1fr_1fr] gap-4 border-b border-luna-line bg-luna-elevated/60 px-5 py-3 text-[11px] font-medium uppercase tracking-wider text-luna-body md:grid">
                <span>Mã giao dịch</span><span>Số tiền nạp</span><span>Thời gian</span><span>Phương thức</span><span>Trạng thái</span><span className="text-right">Thao tác</span>
              </div>
              <ul className="divide-y divide-luna-line/60">
                {topups.map((t) => (
                  <TopupRow
                    key={t.reference}
                    t={t}
                    open={openRef === t.reference}
                    onToggle={() => setOpenRef(openRef === t.reference ? null : t.reference)}
                    canResume={t.status === 'PENDING' && t.reference !== returnedRef && Date.parse(t.expiresAt) > now}
                    onRetry={() => goRecharge(t.amount)}
                    hidden={hidden}
                  />
                ))}
              </ul>
            </>
          )}
        </div>
      </section>
    </div>
  )
}

function Method({ name, text, badge, selected = false, logo }: { name: string; text: string; badge: string; selected?: boolean; logo: ReactNode }) {
  return (
    <div aria-disabled={!selected} className={`flex items-center justify-between gap-3 rounded-luna-sm border p-3.5 ${selected ? 'border-luna-primary bg-luna-primary/5' : 'cursor-not-allowed border-luna-line opacity-60'}`}>
      <div className="flex min-w-0 items-center gap-3">
        <span className={`grid h-10 w-14 shrink-0 place-items-center rounded-md ${selected ? 'bg-white' : 'bg-luna-elevated'}`}>{logo}</span>
        <div className="min-w-0">
          <p className="flex flex-wrap items-center gap-2 text-sm font-semibold text-luna-text">
            {name}
            <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold tracking-wider ${selected ? 'bg-luna-primary/15 text-luna-primary' : 'bg-luna-elevated text-luna-body'}`}>{badge}</span>
          </p>
          <p className="mt-0.5 text-xs text-luna-body">{text}</p>
        </div>
      </div>
      <Icon name={selected ? 'check_circle' : 'lock'} className={`shrink-0 text-xl ${selected ? 'text-luna-primary' : 'text-luna-body'}`} />
    </div>
  )
}

function TopupRow({ t, open, onToggle, canResume, onRetry, hidden }: { t: WalletTopup; open: boolean; onToggle: () => void; canResume: boolean; onRetry: () => void; hidden: boolean }) {
  const st = STATUS_VIEW[t.status]
  const amount = hidden ? MASKED_AMOUNT : `${t.status === 'SUCCESS' ? '+' : ''}${money(t.amount)}`
  const link = 'text-xs font-semibold text-luna-primary hover:underline'
  return (
    <li className="px-5 py-4">
      <div className="grid grid-cols-2 items-center gap-x-4 gap-y-2 md:grid-cols-[1.3fr_1fr_1fr_0.7fr_1fr_1fr]">
        <button type="button" onClick={onToggle} aria-expanded={open} className="flex min-w-0 items-center gap-1 text-left font-mono text-xs text-luna-body hover:text-luna-text">
          <span className="truncate">#{t.reference}</span>
          <Icon name="expand_more" className={`shrink-0 text-base transition-transform ${open ? 'rotate-180' : ''}`} />
        </button>
        <span className={`luna-num text-right font-semibold md:text-left ${t.status === 'SUCCESS' ? 'text-luna-success' : t.status === 'FAILED' ? 'text-luna-body line-through decoration-luna-body/40' : 'text-luna-text'}`}>{amount}</span>
        <span className="text-xs text-luna-body">{relativeDay(t.createdAt, true)}</span>
        <span className="hidden text-xs text-luna-body md:block">VNPAY</span>
        <span className="justify-self-end md:justify-self-start"><Pill tone={st.tone} icon={st.icon}>{st.label}</Pill></span>
        <span className="col-span-2 text-right md:col-span-1">
          {canResume ? (
            <a href={t.paymentUrl} className={link}>Tiếp tục thanh toán →</a>
          ) : t.status === 'FAILED' ? (
            <button type="button" onClick={onRetry} className={link}>Nạp lại</button>
          ) : (
            <button type="button" onClick={onToggle} className={link}>{open ? 'Thu gọn' : 'Xem chi tiết'}</button>
          )}
        </span>
      </div>
      {t.status === 'FAILED' && <p className="mt-2 text-xs text-luna-danger">Hệ thống thanh toán báo lỗi. Số dư ví không đổi; bạn có thể nạp lại.</p>}
      {t.status === 'PENDING' && !canResume && <p className="mt-2 text-xs text-luna-primary-soft">VNPAY đang xác nhận giao dịch. Bạn vẫn có thể nạp tiếp trong lúc chờ.</p>}
      {open && (
        <dl className="mt-3 grid gap-2 rounded-luna-sm border border-luna-line bg-luna-card/80 p-4 text-xs sm:grid-cols-3">
          <div><dt className="text-luna-body">Mã giao dịch</dt><dd className="mt-0.5 break-all font-mono text-luna-text">{t.reference}</dd></div>
          <div><dt className="text-luna-body">Tạo lúc</dt><dd className="luna-num mt-0.5 text-luna-text">{new Date(t.createdAt).toLocaleString('vi-VN')}</dd></div>
          <div>
            <dt className="text-luna-body">{t.paidAt ? 'Ghi có vào ví lúc' : t.status === 'PENDING' ? 'Hết hạn thanh toán' : 'Kết quả'}</dt>
            <dd className="luna-num mt-0.5 text-luna-text">{t.paidAt ? new Date(t.paidAt).toLocaleString('vi-VN') : t.status === 'PENDING' ? new Date(t.expiresAt).toLocaleString('vi-VN') : 'Không ghi có'}</dd>
          </div>
        </dl>
      )}
    </li>
  )
}

function ReturnBanner({ result, hidden, onClose, onRetry, onRecheck }: { result: ReturnResult; hidden: boolean; onClose: () => void; onRetry: () => void; onRecheck: () => void }) {
  const close = <button type="button" onClick={onClose} aria-label="Đóng thông báo" className="grid size-8 place-items-center rounded-full text-luna-body hover:bg-luna-elevated hover:text-luna-text"><Icon name="close" className="text-lg" /></button>
  if (result.kind === 'success') {
    return (
      <Banner tone="ok" icon="check_circle" title="Thanh toán VNPAY thành công" action={<>{result.reference && <span className="hidden font-mono text-[11px] text-luna-body sm:inline">Mã: {result.reference}</span>}{close}</>}>
        Số dư ví đã được cộng thêm <strong className="luna-num text-luna-success">+{hidden ? MASKED_AMOUNT : money(result.amount)}</strong>.
      </Banner>
    )
  }
  if (result.kind === 'failed') {
    return (
      <Banner tone="alert" icon="error" title="Thanh toán VNPAY thất bại" action={<><button type="button" onClick={onRetry} className={btnGhost}><Icon name="replay" className="text-base" />Thử nạp lại</button>{close}</>}>
        Giao dịch bị gián đoạn hoặc hết thời gian. Số dư ví không đổi; bạn có thể nạp lại.
      </Banner>
    )
  }
  return (
    <Banner tone="warn" icon="sync" title="VNPAY đang xác nhận giao dịch" action={<><button type="button" onClick={onRecheck} className={btnGhost}><Icon name="refresh" className="text-base" />Kiểm tra lại</button>{close}</>}>
      {result.message ?? 'Hệ thống đang đối soát với ngân hàng. Vui lòng chờ ít phút hoặc kiểm tra lại sau.'}
    </Banner>
  )
}
