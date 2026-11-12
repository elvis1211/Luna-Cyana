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

const ADDRESS_TYPES = ['Residential', 'Business', 'Giao tới kho']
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
      setNotice(modal.mode === 'edit' ? 'Đã cập nhật địa chỉ.' : 'Đã thêm địa chỉ.')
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
      <div className="mb-5"><p className="mb-1 text-xs tracking-[.2em] text-[#5fcbd6]">02 — GIAO HÀNG</p><h2 className="font-serif text-2xl text-stone-100">Sổ địa chỉ</h2><p className="mt-1 text-sm text-stone-400">Địa chỉ nhận hàng đã lưu. Địa chỉ mặc định được chọn sẵn khi thanh toán.</p></div>
      <div className="flex min-h-[400px] flex-1 flex-col rounded-lg bg-[#0a2537] p-6 sm:p-8">
        {error && <div role="alert" className="mb-4 flex items-center justify-between rounded-md border border-red-900/60 bg-red-950/30 px-4 py-3 text-sm text-red-200">{error}<button onClick={() => setError('')} aria-label="Đóng" className="rounded px-2 text-lg transition hover:bg-white/10">×</button></div>}
        {notice && <div role="status" className="mb-4 flex items-center justify-between rounded-md border border-[#135c67] bg-[#102d40] px-4 py-3 text-sm text-[#a3e9ef]">{notice}<button onClick={() => setNotice('')} aria-label="Đóng" className="px-2 text-lg">×</button></div>}
        {isLoading && <p role="status" className="text-sm text-stone-400">Đang tải địa chỉ…</p>}
        {!isLoading && addresses.length === 0 && !error && <p className="my-auto text-center text-sm text-stone-400">Bạn chưa lưu địa chỉ nào. Thêm địa chỉ để thanh toán nhanh hơn.</p>}
        <ul className="space-y-4">
          {addresses.map((address) => {
            const busy = busyId === address.address_id
            return (
              <li key={address.address_id} className={`rounded-md border p-4 ${address.is_default ? 'border-[#5fcbd6]/60 bg-[#5fcbd6]/5' : 'border-[#1d4155]'}`}>
                <div className="flex flex-wrap items-center gap-2">
                  <p className="font-semibold text-stone-100">{address.receiver_name}</p>
                  <span className="text-sm text-stone-400">{address.receiver_phone}</span>
                  {address.is_default && <span className="rounded bg-[#5fcbd6]/15 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#a3e9ef]">Mặc định</span>}
                  {address.address_type && <span className="rounded border border-[#1d4155] px-2 py-0.5 text-[10px] uppercase tracking-wider text-stone-400">{address.address_type}</span>}
                </div>
                <p className="mt-2 break-words text-sm leading-relaxed text-stone-300">{[address.street_detail, address.ward, address.district, address.province].filter(Boolean).join(', ')}</p>
                <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs font-semibold tracking-[.1em]">
                  {confirmId === address.address_id ? (
                    <>
                      <span className="text-stone-300">Xoá địa chỉ này?</span>
                      <button disabled={busy} onClick={() => run(address.address_id, () => addressService.deleteAddress(address.address_id), 'Đã xoá địa chỉ.')} className="text-red-300 hover:text-red-200 disabled:opacity-50">{busy ? 'DELETING…' : 'YES, DELETE'}</button>
                      <button disabled={busy} onClick={() => setConfirmId(null)} className="text-stone-400 hover:text-stone-200">HUỶ</button>
                    </>
                  ) : (
                    <>
                      <button disabled={busy} onClick={() => openEdit(address)} className="text-[#5fcbd6] hover:text-[#a3e9ef] disabled:opacity-50">SỬA</button>
                      {!address.is_default && <button disabled={busy} onClick={() => run(address.address_id, () => addressService.setDefaultAddress(address.address_id), 'Đã đổi địa chỉ mặc định.')} className="text-[#5fcbd6] hover:text-[#a3e9ef] disabled:opacity-50">{busy ? 'SAVING…' : 'ĐẶT MẶC ĐỊNH'}</button>}
                      <button disabled={busy} onClick={() => setConfirmId(address.address_id)} className="text-stone-400 hover:text-red-300 disabled:opacity-50">XOÁ</button>
                    </>
                  )}
                </div>
              </li>
            )
          })}
        </ul>
        <div className="mt-auto flex flex-wrap items-center justify-between gap-3 border-t border-[#1d4155] pt-5">
          <span className="text-xs text-stone-500">{addresses.length}/{MAX_ADDRESSES} addresses</span>
          <button onClick={openCreate} disabled={isLoading || atLimit} title={atLimit ? `Lưu tối đa ${MAX_ADDRESSES} địa chỉ` : undefined} className="inline-flex min-h-10 items-center gap-2 rounded px-2 text-xs font-semibold tracking-[.12em] text-[#5fcbd6] transition-colors duration-200 hover:bg-[#5fcbd6]/10 hover:text-[#a3e9ef] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#5fcbd6] disabled:cursor-not-allowed disabled:opacity-50"><span className="text-base">⊕</span> THÊM ĐỊA CHỈ</button>
        </div>
      </div>

      {modal && <ProfileModal title={modal.mode === 'edit' ? 'Sửa địa chỉ' : 'Thêm địa chỉ'} eyebrow="DELIVERY DETAILS" onClose={() => setModal(null)} onSubmit={submit} error={formError} isSaving={isSaving}>
        <TextField label="Người nhận" value={form.receiverName} onChange={(receiverName) => setForm({ ...form, receiverName })} />
        <TextField label="Số điện thoại người nhận" type="tel" value={form.receiverPhone} onChange={(receiverPhone) => setForm({ ...form, receiverPhone })} />
        {USE_MOCK ? (
          <>
            <TextField label="Tỉnh / thành phố" value={form.province} onChange={(province) => setForm({ ...form, province })} />
            <TextField label="Quận / huyện" value={form.district} onChange={(district) => setForm({ ...form, district })} />
            <TextField label="Phường / xã" value={form.ward} onChange={(ward) => setForm({ ...form, ward })} />
          </>
        ) : (
          <GhnAddressFields
            address={{ name: '', phone: '', street: '', city: form.province, district: form.district, ward: form.ward }}
            onChange={(next) => setForm({ ...form, province: next.city, district: next.district ?? '', ward: next.ward ?? '' })}
          />
        )}
        <TextField label="Số nhà, tên đường" value={form.streetDetail} onChange={(streetDetail) => setForm({ ...form, streetDetail })} />
        <label className="block"><span className={labelClass}>Loại địa chỉ</span><select className={fieldClass} value={form.addressType} onChange={(event) => setForm({ ...form, addressType: event.target.value })}>{typeOptions.map((type) => <option key={type}>{type}</option>)}</select></label>
        <label className="flex cursor-pointer items-center gap-3 self-end rounded-md border border-[#1d4155] bg-[#061b2a] px-4 py-3"><input type="checkbox" checked={form.isDefault} onChange={(event) => setForm({ ...form, isDefault: event.target.checked })} className="h-4 w-4 accent-[#5fcbd6]" /><span className="text-sm text-stone-200">Đặt làm địa chỉ mặc định</span></label>
      </ProfileModal>}
    </section>
  )
}
