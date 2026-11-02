import { useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { Icon } from '../components/common/Icon'
import { BalanceToggle } from '../components/common/BalanceToggle'
import { useBalanceHidden, MASKED_AMOUNT } from '../hooks/useBalanceHidden'
import { PaymentMethodOption } from '../components/payment/PaymentMethodOption'
import { Navbar } from '../components/layout/Navbar'
import { useAuth } from '../state/authStore'
import { getErrorMessage } from '../services/apiError'
import { createTopup, getWallet, processTopupReturn, type BuyerWallet } from '../services/walletService'
import { paymentMoney as money } from '../utils/paymentFormat'

export function BuyerWalletPage() {
  const { user } = useAuth()
  const [wallet, setWallet] = useState<BuyerWallet | null>(null)
  const [amount, setAmount] = useState('100000')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [returnedReference, setReturnedReference] = useState('')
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
    if (reference) setReturnedReference(reference)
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
        if (topup.status === 'SUCCESS') setNotice('VNPay payment completed. Your wallet balance has been updated.')
        else if (topup.status === 'FAILED') setError('VNPay payment failed. Your wallet balance was not changed. You can start another top-up.')
        else setNotice('VNPay is still confirming this payment. You can start another top-up while it is being checked.')
        window.dispatchEvent(new CustomEvent('nexus:wallet-changed'))
      }).catch(e => { if (active) setError(`The payment system could not confirm this attempt. ${getErrorMessage(e)}`); refresh() })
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
  const valid = Number.isInteger(Number(amount)) && Number(amount) >= 10000 && Number(amount) <= 50000000
  async function refreshWallet() {
    setRefreshing(true)
    try { await load() } catch (e) { setError(getErrorMessage(e)) }
    finally { setRefreshing(false) }
  }
  const panel = 'rounded-2xl border border-white/10 bg-[#111a2e] p-5 sm:p-7'
  return (
 <div className="min-h-screen text-stone-200">
      <Navbar />
      <main className="mx-auto max-w-6xl space-y-7 px-4 py-8 sm:px-8 sm:py-12">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div><h1 className="font-display text-3xl sm:text-4xl">My wallet</h1><p className="mt-2 text-sm text-stone-400">Manage your balance and top up for your next auction.</p></div>
          <Link to="/buyer/cart" className="inline-flex items-center gap-2 text-sm text-[#f6cf78] hover:underline"><Icon name="arrow_back" className="text-lg" />Back to cart</Link>
        </div>
        {error && <p role="alert" className="rounded-xl border border-red-400/20 bg-red-400/10 p-4 text-sm text-red-200">{error}</p>}
        {notice && <p role="status" className="rounded-xl border border-emerald-400/20 bg-emerald-400/10 p-4 text-sm text-emerald-200">{notice}</p>}
        {!wallet ? <div className={panel}><p role="status">{error ? 'Unable to load your wallet.' : 'Loading wallet…'}</p>{error && <button disabled={refreshing} className="mt-3 text-[#f6cf78] underline" onClick={() => void refreshWallet()}>{refreshing ? 'Loading…' : 'Retry'}</button>}</div> : <>
          <section aria-label="Wallet balance" className="grid gap-4 sm:grid-cols-3">
            <div className="rounded-2xl border border-[#cf8f1f]/30 bg-gradient-to-br from-[#cf8f1f]/15 to-[#111a2e] p-6 sm:col-span-2 sm:p-7">
              <div className="flex items-center justify-between gap-2 text-sm text-[#f6cf78]"><span className="flex items-center gap-2"><Icon name="account_balance_wallet" />Available balance</span><BalanceToggle /></div>
              <p className="mt-4 break-words text-4xl font-semibold tracking-tight text-stone-100 sm:text-5xl">{balanceHidden ? MASKED_AMOUNT : money(wallet.balance)}</p>
              <p className="mt-3 text-xs text-stone-400">Available for auction deposits and order payments.</p>
            </div>
            <div className={panel}><div className="flex items-center gap-2 text-sm text-stone-400"><Icon name="lock" className="text-lg" />Held deposits</div><p className="mt-4 text-2xl font-semibold text-[#f6cf78]">{balanceHidden ? MASKED_AMOUNT : money(wallet.heldBalance)}</p><p className="mt-3 text-xs leading-relaxed text-stone-400">Reserved for your auctions and excluded from your available balance.</p></div>
          </section>
          <div className="grid items-start gap-6 lg:grid-cols-[1.1fr_1fr]">
            <section className={panel} aria-labelledby="topup-heading">
              <h2 id="topup-heading" className="font-display text-2xl">Add money</h2>
              <form className="mt-6 space-y-6" onSubmit={e => { e.preventDefault(); void topup() }}>
                <div>
                  <label htmlFor="topup-amount" className="text-sm font-medium">Amount to add</label>
                  <div className="relative mt-2"><input id="topup-amount" type="number" inputMode="numeric" min="10000" max="50000000" step="1" value={amount} onChange={e => setAmount(e.target.value)} disabled={busy || !wallet.topupEnabled} aria-describedby="topup-amount-help" aria-invalid={!valid} className="w-full rounded-xl border border-white/15 bg-neutral-950/60 py-4 pl-4 pr-16 text-2xl font-semibold tabular-nums outline-none focus:border-[#cf8f1f] focus:ring-2 focus:ring-[#cf8f1f]/20 disabled:opacity-50" required /><span className="absolute right-4 top-1/2 -translate-y-1/2 text-xs text-stone-400">VND</span></div>
                  <p id="topup-amount-help" className={`mt-2 text-xs ${valid ? 'text-stone-400' : 'text-red-300'}`}>Enter a whole amount from 10,000 to 50,000,000 VND.</p>
                  <div className="mt-4 grid grid-cols-3 gap-2">{[100000, 200000, 500000].map(value => <button key={value} type="button" disabled={busy || !wallet.topupEnabled} aria-pressed={Number(amount) === value} onClick={() => setAmount(String(value))} className={`rounded-lg border px-2 py-2.5 text-xs font-semibold transition disabled:opacity-40 ${Number(amount) === value ? 'border-[#8f3b22] bg-[#cf8f1f]/10 text-[#f6cf78]' : 'border-white/10 text-stone-300 hover:border-white/30'}`}>{money(value)}</button>)}</div>
                </div>
                <fieldset className="space-y-3"><legend className="mb-3 text-sm font-medium">Payment method</legend>
                  <PaymentMethodOption id="vnpay" group="topup-method" name="VNPay" icon="qr_code_2" description="Continue to VNPay to complete your top-up." enabled={wallet.topupEnabled} selected={wallet.topupEnabled} busy={busy} onSelect={() => {}} />
                  <PaymentMethodOption id="card" group="topup-method" name="Visa card" icon="credit_card" description="Top up with your Visa card." enabled={false} selected={false} onSelect={() => {}} />
                  <PaymentMethodOption id="paypal" group="topup-method" name="PayPal" icon="payments" description="Top up with your PayPal account." enabled={false} selected={false} onSelect={() => {}} />
                </fieldset>
                {wallet.status !== 'ACTIVE' && <p role="status" className="text-sm text-amber-200">Your wallet is not active. Contact support.</p>}
                <div className="border-t border-white/10 pt-5">
                  <div className="mb-4 flex items-center justify-between gap-3 text-sm"><span className="text-stone-400">Amount to add</span><strong className="text-lg text-[#f6cf78]">{valid ? money(Number(amount)) : '—'}</strong></div>
                  <button disabled={busy || !valid || !wallet.topupEnabled} className="nx-gold flex w-full items-center justify-center gap-2 rounded-xl bg-[#cf8f1f] px-4 py-4 text-sm font-bold text-neutral-950 transition hover:bg-[#f6cf78] disabled:cursor-not-allowed disabled:opacity-40">{busy ? 'Processing…' : 'Continue to VNPay'}<Icon name="arrow_forward" className="text-lg" /></button>
                  <p className="mt-3 text-center text-xs leading-relaxed text-stone-400">Your balance updates after payment is confirmed.</p>
                </div>
              </form>
            </section>
            <section className={panel} aria-labelledby="history-heading">
              <div className="flex items-center justify-between gap-4"><h2 id="history-heading" className="font-display text-2xl">Top-up history</h2><button disabled={refreshing} onClick={() => void refreshWallet()} className="inline-flex items-center gap-1.5 rounded-lg px-2 py-2 text-xs text-[#f6cf78] hover:bg-white/5 disabled:opacity-50"><Icon name="refresh" className={`text-lg ${refreshing ? 'animate-spin' : ''}`} />{refreshing ? 'Refreshing…' : 'Refresh'}</button></div>
              {!wallet.topups.length ? <div className="py-12 text-center"><Icon name="receipt_long" className="text-4xl text-stone-500" /><p className="mt-3 text-sm text-stone-300">No top-ups yet</p><p className="mt-2 text-xs text-stone-400">Your top-ups and payment status will appear here.</p></div> : <ul className="mt-4 divide-y divide-white/10">{wallet.topups.map(item => <li key={item.reference} className="py-5">
                <div className="flex flex-wrap items-center justify-between gap-3"><strong className="text-lg tabular-nums">{money(item.amount)}</strong><span className={`rounded-full px-2.5 py-1 text-[11px] font-medium ${item.status === 'SUCCESS' ? 'bg-emerald-400/10 text-emerald-300' : item.status === 'FAILED' ? 'bg-red-400/10 text-red-300' : 'bg-amber-300/10 text-amber-200'}`}>{item.status === 'SUCCESS' ? 'Successful' : item.status === 'FAILED' ? 'Failed' : 'Awaiting confirmation'}</span></div>
                <p className="mt-2 text-xs text-stone-400">VNPay · {new Date(item.createdAt).toLocaleString()}</p>
                <details className="mt-3 text-xs text-stone-500"><summary className="cursor-pointer hover:text-stone-300">Transaction reference</summary><p className="mt-2 break-all font-mono">{item.reference}</p></details>
                {item.status === 'PENDING' && <div className="mt-3 rounded-lg bg-white/5 p-3 text-xs leading-relaxed text-stone-400">Payment is still being confirmed. You can start another top-up while this one is checked. {item.reference !== returnedReference && Date.parse(item.expiresAt) > now && <a href={item.paymentUrl} className="mt-2 block font-medium text-[#f6cf78] underline">Continue payment</a>}</div>}
                {item.status === 'FAILED' && <p className="mt-3 text-xs leading-relaxed text-red-300">The payment system reported an error. Your wallet balance was not changed; you can start another top-up.</p>}
              </li>)}</ul>}
            </section>
          </div>
        </>}
      </main>
    </div>
  )
}
