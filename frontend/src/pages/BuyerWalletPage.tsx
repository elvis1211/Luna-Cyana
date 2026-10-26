import { useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { Navbar } from '../components/layout/Navbar'
import { useAuth } from '../state/authStore'
import { getErrorMessage } from '../services/apiError'
import { createTopup, getWallet, type BuyerWallet } from '../services/walletService'
import { paymentMoney as money } from '../utils/paymentFormat'

export function BuyerWalletPage() {
  const { user } = useAuth()
  const [wallet, setWallet] = useState<BuyerWallet | null>(null)
  const [amount, setAmount] = useState('100000')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [now, setNow] = useState(() => Date.now())
  const lock = useRef(false)
  const load = useCallback(async () => {
    const next = await getWallet()
    setWallet(next)
    window.dispatchEvent(new CustomEvent('nexus:wallet-changed'))
  }, [])
  useEffect(() => {
    let active = true
    const refresh = () => { void getWallet().then(next => {
      if (active) { setWallet(next); setNow(Date.now()); window.dispatchEvent(new CustomEvent('nexus:wallet-changed')) }
    }).catch(e => { if (active) setError(getErrorMessage(e)) }) }
    refresh()
    const interval = window.setInterval(refresh, 10000)
    window.addEventListener('focus', refresh)
    return () => { active = false; clearInterval(interval); window.removeEventListener('focus', refresh) }
  }, [])
  async function topup() {
    if (lock.current || !user) return
    lock.current = true; setBusy(true); setError('')
    try {
      const next = await createTopup(Number(amount), String(user.user_id))
      await load()
      if (next.status === 'PENDING') window.location.assign(next.paymentUrl)
    } catch (e) { setError(getErrorMessage(e)) }
    finally { lock.current = false; setBusy(false) }
  }
  const valid = Number.isInteger(Number(amount)) && Number(amount) >= 10000 && Number(amount) <= 50000000
  const pending = wallet?.topups.some(item => item.status === 'PENDING')
  const panel = 'rounded-xl border border-white/10 bg-[#202020] p-5 sm:p-6'
  return <div className="min-h-screen bg-[#0A0A0A] text-stone-200"><Navbar />
    <main className="mx-auto max-w-4xl space-y-6 px-4 py-8 sm:px-8">
      <div className="flex flex-wrap items-center justify-between gap-3"><h1 className="font-display text-3xl">My wallet</h1><Link to="/buyer/payment" className="text-sm text-[#E5C365] underline">Back to payment</Link></div>
      {error && <p role="alert" className="rounded-xl bg-red-400/10 p-4 text-red-200">{error}</p>}
      {!wallet ? <div className={panel}>Loading wallet… <button className="ml-3 text-[#E5C365] underline" onClick={() => void load().catch(e => setError(getErrorMessage(e)))}>Retry</button></div> : <>
        <section className={`${panel} grid gap-6 sm:grid-cols-2`}><div><p className="text-sm text-stone-400">Available balance</p><p className="mt-2 text-3xl text-[#E5C365]">{money(wallet.balance)}</p></div><div><p className="text-sm text-stone-400">Held auction deposits</p><p className="mt-2 text-xl">{money(wallet.heldBalance)}</p></div></section>
        <section className={panel}><h2 className="font-display text-xl">Top up with VNPay</h2>
          {!wallet.topupEnabled ? <p role="status" className="mt-3 text-sm text-stone-400">{wallet.status !== 'ACTIVE' ? 'Your wallet is not active. Contact support.' : 'VNPay top-up is not available yet. Your current balance can still be used for payment.'}</p> : <form className="mt-4 space-y-4" onSubmit={e => { e.preventDefault(); void topup() }}>
            <label className="block text-sm">Amount (VND)<input type="number" min="10000" max="50000000" step="1" value={amount} onChange={e => setAmount(e.target.value)} disabled={busy} className="mt-2 w-full rounded-lg border border-white/20 bg-neutral-950 px-3 py-3 outline-none focus:border-[#D4AF37]" required /></label>
            <p className="text-xs text-stone-400">10,000–50,000,000 VND per top-up.</p>
            {pending && <p role="status" className="text-sm text-amber-200">A top-up is awaiting confirmation. Check its status below before creating another.</p>}
            <button disabled={busy || !valid || pending} className="w-full rounded-lg bg-[#D4AF37] px-5 py-3 font-semibold text-neutral-950 disabled:opacity-40">{busy ? 'Processing…' : 'Continue to VNPay'}</button>
          </form>}
        </section>
        <section className={panel}><div className="flex items-center justify-between gap-4"><h2 className="font-display text-xl">Top-up history</h2><button onClick={() => void load().catch(e => setError(getErrorMessage(e)))} className="text-sm text-[#E5C365] underline">Refresh</button></div>
          {!wallet.topups.length ? <p className="mt-4 text-sm text-stone-400">No top-ups yet.</p> : <ul className="mt-4 divide-y divide-white/10">{wallet.topups.map(item => <li key={item.reference} className="space-y-2 py-4">
            <div className="flex flex-wrap justify-between gap-3"><strong>{money(item.amount)}</strong><span className={item.status === 'SUCCESS' ? 'text-emerald-300' : item.status === 'FAILED' ? 'text-red-300' : 'text-amber-200'}>{item.status === 'SUCCESS' ? 'Successful' : item.status === 'FAILED' ? 'Failed' : 'Awaiting confirmation'}</span></div>
            <p className="break-all text-xs text-stone-400">{new Date(item.createdAt).toLocaleString()} · {item.reference}</p>
            {item.status === 'PENDING' && <div className="text-xs text-stone-400">If you already paid, wait for confirmation instead of paying again. {Date.parse(item.expiresAt) > now && <a href={item.paymentUrl} className="ml-2 text-[#E5C365] underline">Continue payment</a>}</div>}
          </li>)}</ul>}
        </section>
      </>}
    </main>
  </div>
}
