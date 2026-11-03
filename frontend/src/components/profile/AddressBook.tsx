import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { addressService } from '../../services/addressService'
import { getErrorMessage } from '../../services/apiError'
import { USE_MOCK } from '../../services/config'
import type { SavedAddress } from '../../types/address'
import { MAX_ADDRESSES, emptyAddressForm, formToPayload, savedToForm } from '../../utils/address'
import type { AddressForm } from '../../utils/address'
import { GhnAddressFields } from '../payment/GhnAddressFields'
import { ProfileModal, TextField } from './ProfileFormParts'
import { fieldClass, labelClass } from './profileStyles'

const ADDRESS_TYPES = ['Residential', 'Business', 'Vault delivery']
type ModalState = { mode: 'create' } | { mode: 'edit'; id: string } | null

/** Sổ địa chỉ của buyer: xem, thêm, sửa, xoá và chọn địa chỉ mặc định (dùng cho checkout). */
export function AddressBook() {
  const [addresses, setAddresses] = useState<SavedAddress[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [busyId, setBusyId] = useState<string | null>(null)
  const [confirmId, setConfirmId] = useState<string | null>(null)
  const [modal, setModal] = useState<ModalState>(null)
  const [form, setForm] = useState<AddressForm>(emptyAddressForm)
  const [formError, setFormError] = useState('')
  const [isSaving, setIsSaving] = useState(false)

  useEffect(() => {
    let active = true
    addressService.listAddresses().then((rows) => { if (active) setAddresses(rows) })
      .catch((cause: unknown) => { if (active) setError(getErrorMessage(cause)) })
      .finally(() => { if (active) setIsLoading(false) })
    return () => { active = false }
  }, [])

  const reload = async () => setAddresses(await addressService.listAddresses())
  const atLimit = addresses.length >= MAX_ADDRESSES

  const openCreate = () => { setForm({ ...emptyAddressForm, isDefault: addresses.length === 0 }); setFormError(''); setModal({ mode: 'create' }) }
  const openEdit = (address: SavedAddress) => { setForm(savedToForm(address)); setFormError(''); setModal({ mode: 'edit', id: address.address_id }) }

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!modal) return
    setIsSaving(true)
    setFormError('')
    try {
      if (modal.mode === 'edit') await addressService.updateAddress(modal.id, formToPayload(form))
      else await addressService.createAddress(formToPayload(form))
      await reload()
      setModal(null)
      setNotice(modal.mode === 'edit' ? 'Address updated.' : 'Address added.')
    } catch (cause) { setFormError(getErrorMessage(cause)) }
    finally { setIsSaving(false) }
  }

  const run = async (id: string, action: () => Promise<void>, success: string) => {
    setBusyId(id)
    setError('')
    try { await action(); await reload(); setNotice(success) }
    catch (cause) { setError(getErrorMessage(cause)) }
    finally { setBusyId(null); setConfirmId(null) }
  }

  const typeOptions = form.addressType && !ADDRESS_TYPES.includes(form.addressType) ? [...ADDRESS_TYPES, form.addressType] : ADDRESS_TYPES

  return (
    <section className="flex flex-col">
      <div className="mb-5"><p className="mb-1 text-xs tracking-[.2em] text-[#cf8f1f]">02 — LOGISTICS</p><h2 className="font-serif text-2xl text-stone-100">Address Book</h2><p className="mt-1 text-sm text-stone-400">Saved delivery addresses. Your default address is preselected at checkout.</p></div>
      <div className="flex min-h-[400px] flex-1 flex-col rounded-lg bg-[#111a2e] p-6 sm:p-8">
        {error && <div role="alert" className="mb-4 flex items-center justify-between rounded-md border border-red-900/60 bg-red-950/30 px-4 py-3 text-sm text-red-200">{error}<button onClick={() => setError('')} aria-label="Dismiss" className="rounded px-2 text-lg transition hover:bg-white/10">×</button></div>}
        {notice && <div role="status" className="mb-4 flex items-center justify-between rounded-md border border-[#5e3f10] bg-[#18243c] px-4 py-3 text-sm text-[#f6cf78]">{notice}<button onClick={() => setNotice('')} aria-label="Dismiss" className="px-2 text-lg">×</button></div>}
        {isLoading && <p role="status" className="text-sm text-stone-400">Loading your addresses…</p>}
        {!isLoading && addresses.length === 0 && !error && <p className="my-auto text-center text-sm text-stone-400">You have no saved addresses yet. Add one to check out faster.</p>}
        <ul className="space-y-4">
          {addresses.map((address) => {
            const busy = busyId === address.address_id
            return (
              <li key={address.address_id} className={`rounded-md border p-4 ${address.is_default ? 'border-[#cf8f1f]/60 bg-[#cf8f1f]/5' : 'border-[#2b3a58]'}`}>
                <div className="flex flex-wrap items-center gap-2">
                  <p className="font-semibold text-stone-100">{address.receiver_name}</p>
                  <span className="text-sm text-stone-400">{address.receiver_phone}</span>
                  {address.is_default && <span className="rounded bg-[#cf8f1f]/15 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#f6cf78]">Default</span>}
                  {address.address_type && <span className="rounded border border-[#2b3a58] px-2 py-0.5 text-[10px] uppercase tracking-wider text-stone-400">{address.address_type}</span>}
                </div>
                <p className="mt-2 break-words text-sm leading-relaxed text-stone-300">{[address.street_detail, address.ward, address.district, address.province].filter(Boolean).join(', ')}</p>
                <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs font-semibold tracking-[.1em]">
                  {confirmId === address.address_id ? (
                    <>
                      <span className="text-stone-300">Delete this address?</span>
                      <button disabled={busy} onClick={() => run(address.address_id, () => addressService.deleteAddress(address.address_id), 'Address deleted.')} className="text-red-300 hover:text-red-200 disabled:opacity-50">{busy ? 'DELETING…' : 'YES, DELETE'}</button>
                      <button disabled={busy} onClick={() => setConfirmId(null)} className="text-stone-400 hover:text-stone-200">CANCEL</button>
                    </>
                  ) : (
                    <>
                      <button disabled={busy} onClick={() => openEdit(address)} className="text-[#cf8f1f] hover:text-[#f5d978] disabled:opacity-50">EDIT</button>
                      {!address.is_default && <button disabled={busy} onClick={() => run(address.address_id, () => addressService.setDefaultAddress(address.address_id), 'Default address updated.')} className="text-[#cf8f1f] hover:text-[#f5d978] disabled:opacity-50">{busy ? 'SAVING…' : 'SET AS DEFAULT'}</button>}
                      <button disabled={busy} onClick={() => setConfirmId(address.address_id)} className="text-stone-400 hover:text-red-300 disabled:opacity-50">DELETE</button>
                    </>
                  )}
                </div>
              </li>
            )
          })}
        </ul>
        <div className="mt-auto flex flex-wrap items-center justify-between gap-3 border-t border-[#2b3a58] pt-5">
          <span className="text-xs text-stone-500">{addresses.length}/{MAX_ADDRESSES} addresses</span>
          <button onClick={openCreate} disabled={isLoading || atLimit} title={atLimit ? `You can save up to ${MAX_ADDRESSES} addresses` : undefined} className="inline-flex min-h-10 items-center gap-2 rounded px-2 text-xs font-semibold tracking-[.12em] text-[#cf8f1f] transition-colors duration-200 hover:bg-[#cf8f1f]/10 hover:text-[#f5d978] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#cf8f1f] disabled:cursor-not-allowed disabled:opacity-50"><span className="text-base">⊕</span> ADD ADDRESS</button>
        </div>
      </div>

      {modal && <ProfileModal title={modal.mode === 'edit' ? 'Edit address' : 'Add address'} eyebrow="DELIVERY DETAILS" onClose={() => setModal(null)} onSubmit={submit} error={formError} isSaving={isSaving}>
        <TextField label="Receiver name" value={form.receiverName} onChange={(receiverName) => setForm({ ...form, receiverName })} />
        <TextField label="Receiver phone" type="tel" value={form.receiverPhone} onChange={(receiverPhone) => setForm({ ...form, receiverPhone })} />
        {USE_MOCK ? (
          <>
            <TextField label="Province" value={form.province} onChange={(province) => setForm({ ...form, province })} />
            <TextField label="District" value={form.district} onChange={(district) => setForm({ ...form, district })} />
            <TextField label="Ward" value={form.ward} onChange={(ward) => setForm({ ...form, ward })} />
          </>
        ) : (
          <GhnAddressFields
            address={{ name: '', phone: '', street: '', city: form.province, district: form.district, ward: form.ward }}
            onChange={(next) => setForm({ ...form, province: next.city, district: next.district ?? '', ward: next.ward ?? '' })}
          />
        )}
        <TextField label="Street / detail address" value={form.streetDetail} onChange={(streetDetail) => setForm({ ...form, streetDetail })} />
        <label className="block"><span className={labelClass}>Address type</span><select className={fieldClass} value={form.addressType} onChange={(event) => setForm({ ...form, addressType: event.target.value })}>{typeOptions.map((type) => <option key={type}>{type}</option>)}</select></label>
        <label className="flex cursor-pointer items-center gap-3 self-end rounded-md border border-[#2b3a58] bg-[#0e172a] px-4 py-3"><input type="checkbox" checked={form.isDefault} onChange={(event) => setForm({ ...form, isDefault: event.target.checked })} className="h-4 w-4 accent-[#cf8f1f]" /><span className="text-sm text-stone-200">Set as default address</span></label>
      </ProfileModal>}
    </section>
  )
}
