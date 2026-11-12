import { useEffect } from 'react'

/**
 * Confirmation before lots leave the cart (AC-02).
 * A won lot that can still be paid is a payment obligation: removing it forfeits the buyer's deposit.
 * An expired or unavailable lot carries no obligation, so it gets a plain confirmation.
 */
export function RemoveLotsDialog({ won, count, busy, onCancel, onConfirm }: {
  won: boolean; count: number; busy: boolean; onCancel: () => void; onConfirm: () => void;
}) {
  // Esc closes the dialog unless a removal is in flight.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape' && !busy) onCancel() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [busy, onCancel])

  const message = !won
    ? 'Remove this lot from your cart?'
    : count === 1
      ? 'This is a won lot. Removing it means you decline to pay and your deposit will be forfeited. Continue?'
      : 'These are won lots. Removing them means you decline to pay and your deposits will be forfeited. Continue?'

  return <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 px-4" onClick={() => { if (!busy) onCancel() }}>
    <div role="alertdialog" aria-modal="true" aria-labelledby="remove-lots-title" aria-describedby="remove-lots-message" onClick={e => e.stopPropagation()}
      className="w-full max-w-md rounded-xl border border-white/10 bg-[#0a2537] p-6 shadow-xl">
      <h2 id="remove-lots-title" className="font-display text-xl text-stone-100">Remove from cart</h2>
      <p id="remove-lots-message" className="mt-3 text-sm text-stone-300">{message}</p>
      <div className="mt-6 flex justify-end gap-3">
        <button type="button" onClick={onCancel} disabled={busy}
          className="rounded-lg border border-white/10 px-4 py-2 text-sm text-stone-300 transition hover:border-[#a3e9ef]/60 disabled:opacity-50">Cancel</button>
        <button type="button" onClick={onConfirm} disabled={busy}
          className={`rounded-lg px-4 py-2 text-sm font-semibold transition disabled:opacity-60 ${won ? 'bg-red-400 text-red-950 hover:bg-red-300' : 'bg-[#5fcbd6] text-neutral-950 hover:bg-[#a3e9ef]'}`}>{busy ? 'Removing…' : won ? 'Continue' : 'Remove'}</button>
      </div>
    </div>
  </div>
}
