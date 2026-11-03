import type { FormEvent, ReactNode } from 'react'
import { fieldClass, labelClass } from './profileStyles'

export function ProfileModal({ title, eyebrow, onClose, onSubmit, children, error, isSaving }: {
  title: string; eyebrow: string; onClose: () => void; onSubmit: (event: FormEvent<HTMLFormElement>) => void; children: ReactNode; error: string; isSaving: boolean
}) {
  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center overflow-y-auto bg-black/75 p-4 backdrop-blur-sm" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose() }}>
      <section role="dialog" aria-modal="true" aria-labelledby="profile-modal-title" className="my-auto w-full max-w-2xl overflow-hidden rounded-xl border border-[#2b3a58] bg-[#0e172a] shadow-2xl shadow-black/60">
        <header className="flex items-start justify-between border-b border-[#2b3a58] px-6 py-5 sm:px-8">
          <div><p className="text-xs tracking-[.2em] text-[#cf8f1f]">{eyebrow}</p><h2 id="profile-modal-title" className="mt-1 font-serif text-2xl text-stone-100">{title}</h2><p className="mt-1 text-sm text-stone-400">Your details are used for account records and secure delivery.</p></div>
          <button type="button" onClick={onClose} aria-label="Close" className="rounded p-2 text-stone-400 transition hover:bg-white/5 hover:text-white"><span className="text-xl leading-none">×</span></button>
        </header>
        <form onSubmit={onSubmit}>
          {error && <p role="alert" className="mx-6 mt-5 rounded border border-red-900/60 bg-red-950/30 px-4 py-3 text-sm text-red-200 sm:mx-8">{error}</p>}
          <div className="grid max-h-[65vh] grid-cols-1 gap-4 overflow-y-auto px-6 py-6 sm:grid-cols-2 sm:px-8">{children}</div>
          <footer className="flex flex-col-reverse gap-3 border-t border-[#2b3a58] px-6 py-5 sm:flex-row sm:justify-end sm:px-8">
            <button type="button" onClick={onClose} disabled={isSaving} className="rounded-md border border-[#2b3a58] px-5 py-3 text-xs font-semibold tracking-[.12em] text-stone-300 transition hover:border-stone-400 disabled:opacity-50">CANCEL</button>
            <button type="submit" disabled={isSaving} className="nx-gold rounded-md bg-[#e8a92e] px-6 py-3 text-xs font-bold tracking-[.12em] text-[#0e172a] transition hover:bg-[#f6cf78] disabled:cursor-wait disabled:opacity-70">{isSaving ? 'SAVING…' : 'SAVE CHANGES'}</button>
          </footer>
        </form>
      </section>
    </div>
  )
}

export function TextField({ label, value, onChange, type = 'text', required = true, readOnly = false }: { label: string; value: string; onChange?: (value: string) => void; type?: string; required?: boolean; readOnly?: boolean }) {
  return <label className="block"><span className={labelClass}>{label}</span><input className={`${fieldClass} ${readOnly ? 'cursor-not-allowed opacity-70' : ''}`} type={type} value={value} onChange={(event) => onChange?.(event.target.value)} required={required} readOnly={readOnly} /></label>
}
