import { useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { Icon } from '../components/common/Icon'
import { BalanceToggle } from '../components/common/BalanceToggle'
import { useBalanceHidden, MASKED_AMOUNT } from '../hooks/useBalanceHidden'
import { Navbar } from '../components/layout/Navbar'
import { useAuth } from '../state/authStore'
import { getErrorMessage } from '../services/apiError'
import { TOPUP_MAX, TOPUP_MIN, createTopup, getWallet, processTopupReturn, type BuyerWallet, type WalletTopup } from '../services/walletService'
import { vndToWords } from '../utils/vndWords'

/** 20.000.000 đ */
const money = (n: number) => `${n.toLocaleString('vi-VN')} đ`

export function BuyerWalletPage() {
  const { user } = useAuth()
  const [wallet, setWallet] = useState<BuyerWallet | null>(null)
  const [amount, setAmount] = useState('20000000')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [returnedReference] = useState(() => new URLSearchParams(window.location.search).get('vnp_TxnRef') ?? '')
  const [busy, setBusy] = useState(false)
  const [refreshing, setRefreshing] = useState(false)
  const { hidden: balanceHidden } = useBalanceHidden()
  const [now, setNow] = useState(() => Date.now())
  const lock = useRef(false)
  const load = useCallback(async () => {
    const next = await getWallet()
    setWallet(next)
    setNow(Date.now())
    setError('')
    window.dispatchEvent(new CustomEvent('nexus:wallet-changed'))
  }, [])
  useEffect(() => {
    let active = true
    const params = new URLSearchParams(window.location.search)
    const reference = params.get('vnp_TxnRef') ?? ''
    const refresh = () => { void getWallet().then(next => {
      if (active) { setWallet(next); setNow(Date.now()); window.dispatchEvent(new CustomEvent('nexus:wallet-changed')) }
    }).catch(e => { if (active) setError(getErrorMessage(e)) }) }
    if (reference) {
      const fields: Record<string, string> = {}
      params.forEach((value, key) => { if (key.startsWith('vnp_')) fields[key] = value })
      void processTopupReturn(fields).then(async topup => {
        const next = await getWallet()
        if (!active) return
        setWallet(next); setNow(Date.now())
        if (topup.status === 'SUCCESS') setNotice('Thanh toán VNPAY thành công. Số dư ví đã được cập nhật.')
        else if (topup.status === 'FAILED') setError('Thanh toán VNPAY thất bại. Số dư ví không đổi; bạn có thể nạp lại.')
        else setNotice('VNPAY đang xác nhận giao dịch. Bạn vẫn có thể nạp tiếp trong lúc chờ.')
        window.dispatchEvent(new CustomEvent('nexus:wallet-changed'))
      }).catch(e => { if (active) setError(`Hệ thống thanh toán chưa xác nhận được giao dịch. ${getErrorMessage(e)}`); refresh() })
        .finally(() => {
          const cleanUrl = new URL(window.location.href)
          for (const key of [...cleanUrl.searchParams.keys()]) if (key.startsWith('vnp_')) cleanUrl.searchParams.delete(key)
          window.history.replaceState({}, '', `${cleanUrl.pathname}${cleanUrl.search}${cleanUrl.hash}`)
        })
    } else refresh()
    const interval = window.setInterval(refresh, 10000)
    window.addEventListener('focus', refresh)
    return () => { active = false; clearInterval(interval); window.removeEventListener('focus', refresh) }
  }, [])
  async function topup() {
    if (lock.current || !user || !wallet?.topupEnabled || !valid) return
    lock.current = true; setBusy(true); setError('')
    try {
      const next = await createTopup(Number(amount), String(user.user_id))
      await load()
      if (next.status === 'PENDING') window.location.assign(next.paymentUrl)
    } catch (e) { setError(getErrorMessage(e)) }
    finally { lock.current = false; setBusy(false) }
  }
  const valid = Number.isInteger(Number(amount)) && Number(amount) >= TOPUP_MIN && Number(amount) <= TOPUP_MAX
  async function refreshWallet() {
    setRefreshing(true)
    try { await load() } catch (e) { setError(getErrorMessage(e)) }
    finally { setRefreshing(false) }
  }
  const presets = [1_000_000, 5_000_000, 10_000_000, 20_000_000, 50_000_000]
  const value = Number(amount || 0)
  const total = wallet ? wallet.balance + wallet.heldBalance : 0
  const ratio = wallet && total ? wallet.balance / total : 0
  const card = 'rounded-2xl border border-white/10 bg-[#0a2537]'
  const show = (n: number) => (balanceHidden ? MASKED_AMOUNT : money(n))
  const statusPill = (t: WalletTopup): [string, string] =>
    t.status === 'SUCCESS' ? ['Thành công', 'bg-emerald-400/10 text-emerald-300'] : t.status === 'FAILED' ? ['Thất bại', 'bg-red-400/10 text-red-300'] : ['Chờ xác nhận', 'bg-amber-300/10 text-amber-200']
  return (
    <div className="min-h-screen text-stone-200">
      <Navbar />
      <main className="mx-auto max-w-6xl space-y-7 px-4 py-8 sm:px-8 sm:py-12">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="flex items-center gap-2 font-mono text-xs uppercase tracking-[.18em] text-[#5fcbd6]">
              <span aria-hidden className="size-1.5 rounded-full bg-current" />
              Ví đấu giá
            </p>
            <h1 className="mt-2 font-display text-3xl sm:text-4xl">Nạp tiền ví</h1>
            <p className="mt-2 max-w-2xl text-sm text-stone-400">
              Bổ sung số dư ví qua cổng VNPAY để đặt cọc tham gia đấu giá. Số dư được cộng ngay khi VNPAY xác nhận giao dịch.
            </p>
          </div>
          <div className="flex items-center gap-3">
            <BalanceToggle />
            <Link to="/buyer/history" className="inline-flex items-center gap-1.5 text-sm text-[#a3e9ef] hover:underline">
              <Icon name="history" className="text-lg" />
              Lịch sử đấu giá
            </Link>
          </div>
        </div>
        {error && <p role="alert" className="rounded-xl border border-red-400/20 bg-red-400/10 p-4 text-sm text-red-200">{error}</p>}
        {notice && <p role="status" className="rounded-xl border border-emerald-400/20 bg-emerald-400/10 p-4 text-sm text-emerald-200">{notice}</p>}
        {!wallet ? (
          <div className={`${card} p-6`}>
            <p role="status">{error ? 'Không tải được ví.' : 'Đang tải ví…'}</p>
            {error && (
              <button disabled={refreshing} className="mt-3 text-[#a3e9ef] underline" onClick={() => void refreshWallet()}>
                {refreshing ? 'Đang tải…' : 'Thử lại'}
              </button>
            )}
          </div>
        ) : (
          <>
            <section aria-label="Số dư ví" className="grid gap-4 md:grid-cols-[1.2fr_1.2fr_1fr]">
              <div className={`${card} relative overflow-hidden p-6`}>
                <span aria-hidden className="absolute inset-x-0 top-0 h-0.5 bg-[#5fcbd6]" />
                <p className="flex items-center justify-between gap-2 text-sm font-semibold text-stone-100">
                  <span className="flex items-center gap-2">
                    <Icon name="account_balance_wallet" className="text-[#a3e9ef]" />
                    Số dư khả dụng
                  </span>
                  <span className="rounded bg-[#5fcbd6]/15 px-2 py-0.5 text-[11px] font-bold uppercase text-[#a3e9ef]">Khả dụng</span>
                </p>
                <p className="mt-4 break-words text-4xl font-bold tracking-tight text-[#a3e9ef]">{show(wallet.balance)}</p>
                <p className="mt-3 flex items-center gap-1.5 text-xs text-stone-400">
                  <Icon name="check_circle" className="text-sm!" />
                  Dùng để đặt cọc khi đăng ký tham gia phiên
                </p>
              </div>
              <div className={`${card} relative overflow-hidden p-6`}>
                <span aria-hidden className="absolute inset-x-0 top-0 h-0.5 bg-amber-300/70" />
                <p className="flex items-center justify-between gap-2 text-sm font-semibold text-stone-100">
                  <span className="flex items-center gap-2">
                    <Icon name="lock" className="text-amber-200" />
                    Tiền cọc đang khoá
                  </span>
                  <span className="rounded bg-amber-300/10 px-2 py-0.5 text-[11px] font-bold uppercase text-amber-200">Đang ký quỹ</span>
                </p>
                <p className="mt-4 break-words text-4xl font-bold tracking-tight text-stone-50">{show(wallet.heldBalance)}</p>
                <p className="mt-3 text-xs text-stone-400">Giữ cho các phiên bạn đang tham gia; hoàn lại khi phiên kết thúc mà bạn không thắng.</p>
              </div>
              <div className={`${card} flex flex-col p-6`}>
                <p className="text-xs font-semibold uppercase tracking-[.12em] text-stone-400">Tổng tài sản ví</p>
                <p className="mt-3 break-words text-2xl font-bold text-stone-50">{show(total)}</p>
                <div className="mt-auto pt-4">
                  <p className="flex justify-between text-xs text-stone-400">
                    <span>Tỷ lệ khả dụng</span>
                    <b className="text-[#a3e9ef]">{balanceHidden ? '••' : `${(ratio * 100).toLocaleString('vi-VN', { maximumFractionDigits: 1 })}%`}</b>
                  </p>
                  <span className="mt-2 block h-1.5 overflow-hidden rounded-full bg-white/5">
                    <span className="block h-full rounded-full bg-[#5fcbd6]" style={{ width: `${balanceHidden ? 0 : ratio * 100}%` }} />
                  </span>
                </div>
              </div>
            </section>

            <form
              className="grid items-start gap-6 lg:grid-cols-[1.25fr_1fr]"
              onSubmit={(e) => {
                e.preventDefault()
                void topup()
              }}
            >
              <div className="space-y-6">
                <section className={`${card} p-5 sm:p-7`} aria-labelledby="amount-heading">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <h2 id="amount-heading" className="flex items-center gap-2 font-display text-2xl">
                      <Icon name="payments" className="text-[#a3e9ef]" />
                      Số tiền nạp
                    </h2>
                    <span className="font-mono text-xs text-stone-400">
                      {money(TOPUP_MIN)} – {money(TOPUP_MAX)} mỗi lần
                    </span>
                  </div>
                  <label htmlFor="topup-amount" className="sr-only">
                    Số tiền nạp vào ví
                  </label>
                  <div className="relative mt-4">
                    <input
                      id="topup-amount"
                      inputMode="numeric"
                      value={amount ? Number(amount).toLocaleString('vi-VN') : ''}
                      onChange={(e) => setAmount(e.target.value.replace(/\D/g, '').slice(0, 11))}
                      disabled={busy || !wallet.topupEnabled}
                      aria-describedby="topup-amount-help"
                      aria-invalid={!valid}
                      placeholder="0"
                      className="w-full rounded-xl border border-white/15 bg-neutral-950/60 py-4 pl-4 pr-20 text-3xl font-semibold tabular-nums outline-none focus:border-[#5fcbd6] focus:ring-2 focus:ring-[#5fcbd6]/20 disabled:opacity-50"
                    />
                    <span className="absolute right-4 top-1/2 -translate-y-1/2 text-sm text-stone-400">đ · VND</span>
                  </div>
                  <p id="topup-amount-help" className={`mt-2 text-xs ${valid ? 'text-stone-400' : 'text-red-300'}`}>
                    {valid ? (
                      <>
                        Bằng chữ: <b className="text-stone-200">{vndToWords(value)}</b>
                      </>
                    ) : (
                      `Nhập số nguyên từ ${money(TOPUP_MIN)} đến ${money(TOPUP_MAX)}.`
                    )}
                  </p>
                  <p className="mt-5 text-xs font-semibold uppercase tracking-[.12em] text-stone-400">Chọn nhanh</p>
                  <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-5">
                    {presets.map((v) => (
                      <button
                        key={v}
                        type="button"
                        disabled={busy || !wallet.topupEnabled}
                        aria-pressed={value === v}
                        onClick={() => setAmount(String(v))}
                        className={`min-h-11 rounded-lg border px-2 text-xs font-semibold tabular-nums transition disabled:opacity-40 ${
                          value === v ? 'border-[#5fcbd6] bg-[#5fcbd6] text-neutral-950' : 'border-white/10 text-stone-200 hover:border-white/30'
                        }`}
                      >
                        {money(v)}
                      </button>
                    ))}
                  </div>
                </section>

                <section className={`${card} p-5 sm:p-7`} aria-labelledby="gateway-heading">
                  <h2 id="gateway-heading" className="flex items-center gap-2 font-display text-2xl">
                    <Icon name="account_balance" className="text-[#a3e9ef]" />
                    Cổng thanh toán
                  </h2>
                  <label className={`mt-4 flex items-start gap-4 rounded-xl border p-4 ${wallet.topupEnabled ? 'border-[#5fcbd6]/60 bg-[#5fcbd6]/5' : 'border-white/5 opacity-60'}`}>
                    <input type="radio" name="topup-method" checked={wallet.topupEnabled} disabled={!wallet.topupEnabled} readOnly className="mt-1 accent-[#5fcbd6]" />
                    <span aria-hidden className="grid h-11 w-16 shrink-0 place-items-center rounded-lg bg-white text-xs font-black text-[#005baa]">
                      <span>
                        VN<span className="text-[#ed1c24]">PAY</span>
                      </span>
                    </span>
                    <span className="min-w-0">
                      <span className="block text-base font-semibold text-stone-50">Cổng thanh toán VNPAY</span>
                      <span className="mt-1 block text-sm leading-relaxed text-stone-400">
                        Quét mã VNPAY-QR bằng ứng dụng ngân hàng, thẻ ATM nội địa (Napas) hoặc thẻ quốc tế Visa / Mastercard / JCB.
                      </span>
                    </span>
                  </label>
                  {wallet.status !== 'ACTIVE' && (
                    <p role="status" className="mt-3 text-sm text-amber-200">
                      Ví chưa được kích hoạt. Vui lòng liên hệ hỗ trợ.
                    </p>
                  )}
                  {!wallet.topupEnabled && wallet.status === 'ACTIVE' && (
                    <p role="status" className="mt-3 text-sm text-amber-200">
                      Nạp tiền tạm thời chưa khả dụng.
                    </p>
                  )}
                </section>
              </div>

              <section className={`${card} p-5 sm:p-7 lg:sticky lg:top-24`} aria-labelledby="summary-heading">
                <h2 id="summary-heading" className="flex items-center gap-2 font-display text-2xl">
                  <Icon name="receipt_long" className="text-[#a3e9ef]" />
                  Tóm tắt giao dịch
                </h2>
                <dl className="mt-5 space-y-4 text-sm">
                  <div className="flex justify-between gap-3">
                    <dt className="text-stone-400">Số tiền nạp vào ví</dt>
                    <dd className="font-semibold text-stone-50">{valid ? money(value) : '—'}</dd>
                  </div>
                  <div className="flex justify-between gap-3">
                    <dt className="text-stone-400">Phương thức</dt>
                    <dd className="text-stone-100">VNPAY</dd>
                  </div>
                  <div className="flex justify-between gap-3">
                    <dt className="text-stone-400">Thời gian cộng tiền</dt>
                    <dd className="text-right text-stone-100">Ngay khi VNPAY xác nhận</dd>
                  </div>
                  <div className="flex justify-between gap-3">
                    <dt className="text-stone-400">Mục đích</dt>
                    <dd className="text-right text-stone-100">Đặt cọc tham gia đấu giá</dd>
                  </div>
                </dl>
                <div className="mt-6 flex flex-wrap items-end justify-between gap-x-3 gap-y-1 border-t border-white/10 pt-5">
                  <span className="text-xs font-semibold uppercase tracking-[.12em] text-stone-400">Tổng thanh toán</span>
                  <strong className="whitespace-nowrap text-right text-2xl font-bold tabular-nums text-[#a3e9ef] sm:text-3xl">{valid ? money(value) : '—'}</strong>
                </div>
                <button disabled={busy || !valid || !wallet.topupEnabled} className="nx-gold mt-6 flex w-full items-center justify-center gap-2 px-4 py-4 text-sm disabled:cursor-not-allowed disabled:opacity-40">
                  <Icon name="lock" className="text-lg" />
                  {busy ? 'Đang tạo giao dịch…' : 'Tiếp tục tới VNPAY'}
                  <Icon name="arrow_forward" className="text-lg" />
                </button>
                <p className="mt-4 text-center text-xs leading-relaxed text-stone-400">
                  Bạn sẽ được chuyển sang VNPAY để thanh toán. Link thanh toán có hiệu lực 15 phút; số dư được cập nhật sau khi giao dịch được xác nhận.
                </p>
              </section>
            </form>

            <section className={`${card} overflow-hidden`} aria-labelledby="history-heading">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 p-5">
                <h2 id="history-heading" className="flex items-center gap-2 font-display text-2xl">
                  <Icon name="history" className="text-[#a3e9ef]" />
                  Lịch sử nạp tiền
                </h2>
                <button
                  type="button"
                  disabled={refreshing}
                  onClick={() => void refreshWallet()}
                  className="inline-flex items-center gap-1.5 rounded-lg px-2 py-2 text-xs text-[#a3e9ef] hover:bg-white/5 disabled:opacity-50"
                >
                  <Icon name="refresh" className={`text-lg ${refreshing ? 'animate-spin' : ''}`} />
                  {refreshing ? 'Đang làm mới…' : 'Làm mới'}
                </button>
              </div>
              {!wallet.topups.length ? (
                <div className="py-12 text-center">
                  <Icon name="receipt_long" className="text-4xl text-stone-500" />
                  <p className="mt-3 text-sm text-stone-300">Chưa có lần nạp nào</p>
                </div>
              ) : (
                <ul className="divide-y divide-white/10">
                  {wallet.topups.map((item) => {
                    const [label, cls] = statusPill(item)
                    return (
                      <li key={item.reference} className="grid gap-2 px-5 py-4 sm:grid-cols-[1fr_1fr_auto_auto] sm:items-center sm:gap-6">
                        <span className="text-sm text-stone-300">
                          {new Date(item.createdAt).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit', year: 'numeric' })}
                        </span>
                        <span className="flex items-center gap-2 text-sm text-stone-200">
                          <span aria-hidden className="size-1.5 rounded-full bg-[#5fcbd6]" />
                          VNPAY · nạp ví
                        </span>
                        <strong className={`text-lg tabular-nums sm:text-right ${item.status === 'SUCCESS' ? 'text-[#a3e9ef]' : 'text-stone-300'}`}>+{money(item.amount)}</strong>
                        <span className="flex flex-col items-start gap-1 sm:items-end">
                          <span className={`rounded-full px-2.5 py-1 text-[11px] font-semibold ${cls}`}>{label}</span>
                          {item.status === 'PENDING' && item.reference !== returnedReference && Date.parse(item.expiresAt) > now && (
                            <a href={item.paymentUrl} className="text-xs font-medium text-[#a3e9ef] underline">
                              Tiếp tục thanh toán
                            </a>
                          )}
                        </span>
                        {item.status === 'FAILED' && <p className="text-xs text-red-300 sm:col-span-4">VNPAY báo lỗi, số dư ví không đổi; bạn có thể nạp lại.</p>}
                      </li>
                    )
                  })}
                </ul>
              )}
            </section>
          </>
        )}
      </main>
    </div>
  )
}
