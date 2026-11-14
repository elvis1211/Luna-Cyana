import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { Icon } from '../common/Icon'
import { addressService } from '../../services/addressService'
import { getErrorMessage } from '../../services/apiError'
import { USE_MOCK } from '../../services/config'
import type { SavedAddress } from '../../types/address'
import { MAX_ADDRESSES, emptyAddressForm, formToPayload, savedToForm } from '../../utils/address'
import type { AddressForm } from '../../utils/address'
import { GhnAddressFields } from '../payment/GhnAddressFields'
import { ProfileModal, TextField } from './ProfileFormParts'
import { fieldClass, labelClass } from './profileStyles'

/** Giá trị lưu ở address_type (giữ nguyên để tương thích dữ liệu cũ) → nhãn hiển thị */
const ADDRESS_TYPES: { value: string; label: string; icon: string }[] = [
  { value: 'Residential', label: 'Nhà riêng / nơi cư trú', icon: 'home' },
  { value: 'Business', label: 'Văn phòng làm việc', icon: 'apartment' },
  { value: 'Giao tới kho', label: 'Nhận tại kho BLUEMOON', icon: 'warehouse' },
]
const typeMeta = (value: string | null) => ADDRESS_TYPES.find((t) => t.value === value) ?? (value ? { value, label: value, icon: 'place' } : null)

type ModalState = { mode: 'create' } | { mode: 'edit'; id: string } | null

/**
 * Sổ địa chỉ của người mua: xem, thêm, sửa, xoá và chọn địa chỉ mặc định (dùng cho thanh toán).
 * `bare` bỏ tiêu đề mục để dùng trong trang Sổ địa chỉ riêng; lưới thẻ tự co theo bề rộng khung chứa.
 */
export function AddressBook({ bare = false, onAddRef }: { bare?: boolean; onAddRef?: (open: () => void) => void }) {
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
    addressService
      .listAddresses()
      .then((rows) => {
        if (active) setAddresses(rows)
      })
      .catch((cause: unknown) => {
        if (active) setError(getErrorMessage(cause))
      })
      .finally(() => {
        if (active) setIsLoading(false)
      })
    return () => {
      active = false
    }
  }, [])

  const reload = async () => setAddresses(await addressService.listAddresses())
  const atLimit = addresses.length >= MAX_ADDRESSES

  const openCreate = () => {
    setForm({ ...emptyAddressForm, isDefault: addresses.length === 0 })
    setFormError('')
    setModal({ mode: 'create' })
  }
  const openEdit = (address: SavedAddress) => {
    setForm(savedToForm(address))
    setFormError('')
    setModal({ mode: 'edit', id: address.address_id })
  }

  // Trang cha (nút "Thêm địa chỉ mới" ở đầu trang) mở được form
  useEffect(() => {
    onAddRef?.(() => {
      if (!atLimit) openCreate()
    })
  })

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
    } catch (cause) {
      setFormError(getErrorMessage(cause))
    } finally {
      setIsSaving(false)
    }
  }

  const run = async (id: string, action: () => Promise<void>, success: string) => {
    setBusyId(id)
    setError('')
    try {
      await action()
      await reload()
      setNotice(success)
    } catch (cause) {
      setError(getErrorMessage(cause))
    } finally {
      setBusyId(null)
      setConfirmId(null)
    }
  }

  const typeOptions = form.addressType && !ADDRESS_TYPES.some((t) => t.value === form.addressType) ? [...ADDRESS_TYPES, { value: form.addressType, label: form.addressType, icon: 'place' }] : ADDRESS_TYPES
  const ghostBtn =
    'inline-flex min-h-9 items-center justify-center rounded-md px-3 text-sm font-semibold transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#5fcbd6] disabled:cursor-not-allowed disabled:opacity-40'

  return (
    <section className="flex flex-col">
      {!bare && (
        <div className="mb-5">
          <p className="mb-1 text-xs tracking-[.2em] text-[#5fcbd6]">02 — GIAO HÀNG</p>
          <h2 className="font-serif text-2xl text-stone-100">Sổ địa chỉ</h2>
          <p className="mt-1 text-sm text-stone-400">Địa chỉ nhận hàng đã lưu. Địa chỉ mặc định được chọn sẵn khi thanh toán.</p>
        </div>
      )}

      {error && (
        <div role="alert" className="mb-4 flex items-center justify-between rounded-md border border-red-900/60 bg-red-950/30 px-4 py-3 text-sm text-red-200">
          {error}
          <button onClick={() => setError('')} aria-label="Đóng" className="rounded px-2 text-lg transition hover:bg-white/10">
            ×
          </button>
        </div>
      )}
      {notice && (
        <div role="status" className="mb-4 flex items-center justify-between rounded-md border border-[#135c67] bg-[#102d40] px-4 py-3 text-sm text-[#a3e9ef]">
          {notice}
          <button onClick={() => setNotice('')} aria-label="Đóng" className="px-2 text-lg">
            ×
          </button>
        </div>
      )}

      {isLoading ? (
        <div role="status" aria-label="Đang tải địa chỉ" className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,280px),1fr))] gap-5">
          {[0, 1].map((i) => (
            <div key={i} className="h-72 animate-pulse rounded-xl bg-[#0a2537]" />
          ))}
        </div>
      ) : (
        <ul className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,280px),1fr))] gap-5">
          {addresses.map((address) => {
            const busy = busyId === address.address_id
            const meta = typeMeta(address.address_type)
            return (
              <li
                key={address.address_id}
                className={`relative flex flex-col overflow-hidden rounded-xl border bg-[#0a2537] p-6 ${address.is_default ? 'border-[#5fcbd6]/50' : 'border-white/5'}`}
              >
                {address.is_default && <span aria-hidden className="absolute inset-x-0 top-0 h-1 bg-[#5fcbd6]" />}
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="flex items-center gap-2 break-words text-xl font-semibold text-stone-50">
                      {address.receiver_name}
                      {address.is_default && <Icon name="verified" className="text-lg text-[#5fcbd6]" />}
                    </p>
                    <p className="mt-1 font-mono text-sm text-[#a3e9ef]">{address.receiver_phone}</p>
                  </div>
                  {address.is_default ? (
                    <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-[#5fcbd6]/15 px-3 py-1 text-xs font-bold uppercase tracking-wider text-[#a3e9ef]">
                      <span aria-hidden className="size-1.5 rounded-full bg-current" /> Mặc định
                    </span>
                  ) : (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => run(address.address_id, () => addressService.setDefaultAddress(address.address_id), 'Đã đổi địa chỉ mặc định.')}
                      className={`${ghostBtn} shrink-0 bg-white/5 text-xs text-stone-300 hover:text-[#a3e9ef]`}
                    >
                      {busy ? 'Đang lưu…' : 'Đặt làm mặc định'}
                    </button>
                  )}
                </div>

                {meta && (
                  <span className="mt-4 inline-flex items-center gap-1.5 self-start rounded-md bg-[#061b2a] px-2.5 py-1 text-xs font-semibold uppercase tracking-wider text-stone-300">
                    <Icon name={meta.icon} className="text-sm!" />
                    {meta.label}
                  </span>
                )}

                <p className="mt-4 text-xs font-semibold uppercase tracking-[.12em] text-stone-500">Địa chỉ chi tiết</p>
                <p className="mt-1.5 break-words text-[15px] leading-relaxed text-stone-200">
                  {[address.street_detail, address.ward, address.district, address.province].filter(Boolean).join(', ')}
                </p>

                <div className="mt-auto flex flex-wrap items-center justify-end gap-2 border-t border-white/5 pt-4">
                  {confirmId === address.address_id ? (
                    <>
                      <span className="mr-auto text-sm text-stone-300">Xoá địa chỉ này?</span>
                      <button type="button" disabled={busy} onClick={() => setConfirmId(null)} className={`${ghostBtn} text-stone-300 hover:bg-white/5`}>
                        Huỷ
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => run(address.address_id, () => addressService.deleteAddress(address.address_id), 'Đã xoá địa chỉ.')}
                        className={`${ghostBtn} bg-red-500/15 text-red-300 hover:bg-red-500/25`}
                      >
                        {busy ? 'Đang xoá…' : 'Xoá'}
                      </button>
                    </>
                  ) : (
                    <>
                      <button type="button" disabled={busy} onClick={() => openEdit(address)} className={`${ghostBtn} bg-white/5 text-stone-100 hover:text-[#a3e9ef]`}>
                        Chỉnh sửa
                      </button>
                      <button
                        type="button"
                        disabled={busy || address.is_default}
                        title={address.is_default ? 'Đặt địa chỉ khác làm mặc định trước khi xoá' : undefined}
                        onClick={() => setConfirmId(address.address_id)}
                        className={`${ghostBtn} bg-white/5 text-red-300 hover:bg-red-500/10`}
                      >
                        Xoá
                      </button>
                    </>
                  )}
                </div>
              </li>
            )
          })}

          {!atLimit && (
            <li>
              <button
                type="button"
                onClick={openCreate}
                className="flex h-full min-h-56 w-full flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-[#1d4155] p-6 text-center text-stone-400 transition hover:border-[#5fcbd6]/60 hover:text-[#a3e9ef] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#5fcbd6]"
              >
                <Icon name="add_location_alt" className="text-3xl" />
                <span className="text-sm font-semibold">{addresses.length === 0 ? 'Thêm địa chỉ đầu tiên' : 'Thêm địa chỉ mới'}</span>
                <span className="text-xs text-stone-500">
                  {addresses.length}/{MAX_ADDRESSES} địa chỉ đã lưu
                </span>
              </button>
            </li>
          )}
        </ul>
      )}
      {atLimit && <p className="mt-3 text-xs text-stone-500">Đã lưu tối đa {MAX_ADDRESSES} địa chỉ. Xoá bớt để thêm địa chỉ mới.</p>}

      {modal && (
        <ProfileModal title={modal.mode === 'edit' ? 'Sửa địa chỉ' : 'Thêm địa chỉ'} eyebrow="THÔNG TIN GIAO NHẬN" onClose={() => setModal(null)} onSubmit={submit} error={formError} isSaving={isSaving}>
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
          <label className="block">
            <span className={labelClass}>Loại địa chỉ</span>
            <select className={fieldClass} value={form.addressType} onChange={(event) => setForm({ ...form, addressType: event.target.value })}>
              {typeOptions.map((type) => (
                <option key={type.value} value={type.value}>
                  {type.label}
                </option>
              ))}
            </select>
          </label>
          <label className="flex cursor-pointer items-center gap-3 self-end rounded-md border border-[#1d4155] bg-[#061b2a] px-4 py-3">
            <input type="checkbox" checked={form.isDefault} onChange={(event) => setForm({ ...form, isDefault: event.target.checked })} className="h-4 w-4 accent-[#5fcbd6]" />
            <span className="text-sm text-stone-200">Đặt làm địa chỉ mặc định</span>
          </label>
        </ProfileModal>
      )}
    </section>
  )
}
