import { useState } from 'react'
import type { FormEvent } from 'react'
import { addressService } from '../../services/addressService'
import { getErrorMessage } from '../../services/apiError'
import { USE_MOCK } from '../../services/config'
import type { SavedAddress } from '../../types/address'
import { MAX_ADDRESSES, emptyAddressForm, formToPayload, savedToForm } from '../../utils/address'
import type { AddressForm } from '../../utils/address'
import { GhnAddressFields } from '../payment/GhnAddressFields'
import { Icon } from '../common/Icon'
import { Banner, Panel, SectionTitle, Select } from './BuyerUi'
import { btnGhost, btnPrimary, inputCls, labelCls } from './buyerStyles'

/** Giá trị address_type đang lưu ở backend → nhãn tiếng Việt */
const TYPE_LABEL: Record<string, string> = { Residential: 'Nhà riêng', Business: 'Văn phòng', 'Giao tới kho': 'Giao tới kho' }
/** Loại chọn được khi thêm/sửa: bỏ "Giao tới kho" (Buyer nhận hàng tại nhà hoặc văn phòng); nhãn cũ vẫn giữ để hiện địa chỉ đã lưu */
const TYPES = ['Residential', 'Business']
const RETIRED_TYPES = ['Giao tới kho']
const typeLabel = (t: string | null) => (t ? TYPE_LABEL[t] ?? t : '')

type Editing = { mode: 'create' } | { mode: 'edit'; id: string } | null

/**
 * Sổ địa chỉ của buyer (/user/addresses): xem, thêm, sửa, xoá, đặt mặc định.
 * Danh sách do trang cha tải (để tính độ hoàn thiện hồ sơ); onChanged báo trang cha tải lại.
 */
export function BuyerAddressBook({ addresses, loading, error, onChanged, index = '02', title = 'Giao hàng / Sổ địa chỉ', text = 'Địa chỉ mặc định được chọn sẵn khi thanh toán phiên thắng.', usage = 'Dùng khi thanh toán' }: {
  addresses: SavedAddress[]
  loading: boolean
  error: string
  onChanged: () => Promise<void>
  /** Tuỳ biến tiêu đề khi dùng ngoài trang người mua (vd. địa chỉ lấy hàng của người bán) */
  index?: string
  title?: string
  text?: string
  usage?: string
}) {
  const [editing, setEditing] = useState<Editing>(null)
  const [form, setForm] = useState<AddressForm>(emptyAddressForm)
  const [formError, setFormError] = useState('')
  const [saving, setSaving] = useState(false)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [confirmId, setConfirmId] = useState<string | null>(null)
  const [notice, setNotice] = useState('')
  const [actionError, setActionError] = useState('')
  const atLimit = addresses.length >= MAX_ADDRESSES

  const openCreate = () => { setForm({ ...emptyAddressForm, isDefault: addresses.length === 0 }); setFormError(''); setEditing({ mode: 'create' }) }
  const openEdit = (a: SavedAddress) => { setForm(savedToForm(a)); setFormError(''); setEditing({ mode: 'edit', id: a.address_id }) }

  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    if (!editing) return
    setSaving(true)
    setFormError('')
    try {
      if (editing.mode === 'edit') await addressService.updateAddress(editing.id, formToPayload(form))
      else await addressService.createAddress(formToPayload(form))
      await onChanged()
      setEditing(null)
      setNotice(editing.mode === 'edit' ? 'Đã cập nhật địa chỉ.' : 'Đã thêm địa chỉ.')
    } catch (err) {
      setFormError(getErrorMessage(err))
    } finally {
      setSaving(false)
    }
  }

  const run = async (id: string, action: () => Promise<void>, success: string) => {
    setBusyId(id)
    setActionError('')
    try { await action(); await onChanged(); setNotice(success) }
    catch (err) { setActionError(getErrorMessage(err)) }
    finally { setBusyId(null); setConfirmId(null) }
  }

  const set = <K extends keyof AddressForm>(k: K) => (v: AddressForm[K]) => setForm((f) => ({ ...f, [k]: v }))
  // Giá trị lạ (không phải loại đã bỏ) vẫn giữ để không mất dữ liệu khi sửa
  const typeOptions = form.addressType && !TYPES.includes(form.addressType) && !RETIRED_TYPES.includes(form.addressType) ? [...TYPES, form.addressType] : TYPES

  return (
    <Panel>
      <SectionTitle
        index={index || undefined}
        title={title}
        text={text}
        aside={
          !editing && (
            <button type="button" onClick={openCreate} disabled={loading || atLimit} title={atLimit ? `Lưu tối đa ${MAX_ADDRESSES} địa chỉ` : undefined} className={btnGhost}>
              <Icon name="add_circle" className="text-base" />Thêm địa chỉ
            </button>
          )
        }
      />

      <div className="flex flex-col gap-3">
        {(error || actionError) && <Banner tone="alert" icon="error">{actionError || error}</Banner>}
        {notice && <Banner tone="info" icon="check_circle" action={<button type="button" onClick={() => setNotice('')} aria-label="Đóng" className="text-luna-body hover:text-luna-text"><Icon name="close" className="text-lg" /></button>}>{notice}</Banner>}
      </div>

      {loading ? (
        <div className="mt-4 grid gap-4 md:grid-cols-2" aria-busy="true">
          {[0, 1].map((i) => <div key={i} className="h-40 rounded-luna-sm bg-luna-elevated/60 motion-safe:animate-pulse" />)}
        </div>
      ) : addresses.length === 0 && !editing ? (
        <div className="mt-4 flex flex-col items-center gap-3 rounded-luna-sm border border-dashed border-luna-line px-6 py-10 text-center">
          <span className="grid size-12 place-items-center rounded-full bg-luna-elevated text-luna-primary"><Icon name="inventory_2" className="text-2xl" /></span>
          <p className="font-semibold text-luna-text">Bạn chưa lưu địa chỉ nhận hàng nào</p>
          <p className="max-w-md text-sm text-luna-body">Thêm địa chỉ để hệ thống tính phí vận chuyển GHN và thanh toán nhanh hơn.</p>
          <button type="button" onClick={openCreate} className={btnPrimary}><Icon name="add" className="text-base" />Thêm địa chỉ mới</button>
        </div>
      ) : (
        <ul className="mt-4 grid gap-4 md:grid-cols-2">
          {addresses.map((a) => {
            const busy = busyId === a.address_id
            return (
              <li key={a.address_id} className={`flex flex-col gap-3 rounded-luna-sm border p-4 transition-colors ${a.is_default ? 'border-luna-primary/60 bg-luna-primary/5' : 'border-luna-line bg-luna-card/60'}`}>
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate font-semibold text-luna-text">{a.receiver_name}</p>
                    <p className="luna-num text-sm text-luna-body">{a.receiver_phone}</p>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {a.is_default && <span className="rounded-full bg-luna-primary/15 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-luna-primary">Mặc định</span>}
                    {a.address_type && <span className="rounded-full border border-luna-line px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-luna-body">{typeLabel(a.address_type)}</span>}
                  </div>
                </div>
                <p className="flex flex-1 items-start gap-2 text-sm leading-relaxed text-luna-body">
                  <Icon name={a.is_default ? 'location_on' : 'home_pin'} className="mt-0.5 shrink-0 text-base text-luna-primary" />
                  <span className="break-words">{[a.street_detail, a.ward, a.district, a.province].filter(Boolean).join(', ')}</span>
                </p>
                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-luna-line/60 pt-3 text-xs font-semibold">
                  {confirmId === a.address_id ? (
                    <span className="flex items-center gap-3">
                      <span className="text-luna-text">Xoá địa chỉ này?</span>
                      <button type="button" disabled={busy} onClick={() => setConfirmId(null)} className="text-luna-body hover:text-luna-text">Huỷ</button>
                      <button type="button" disabled={busy} onClick={() => run(a.address_id, () => addressService.deleteAddress(a.address_id), 'Đã xoá địa chỉ.')} className="text-luna-danger hover:text-luna-danger disabled:opacity-50">{busy ? 'Đang xoá…' : 'Xoá'}</button>
                    </span>
                  ) : (
                    <>
                      {a.is_default ? (
                        <span className="flex items-center gap-1 font-normal text-luna-body"><Icon name="local_shipping" className="text-sm text-luna-primary" />{usage}</span>
                      ) : (
                        <button type="button" disabled={busy} onClick={() => run(a.address_id, () => addressService.setDefaultAddress(a.address_id), 'Đã đổi địa chỉ mặc định.')} className="flex items-center gap-1 text-luna-body hover:text-luna-primary disabled:opacity-50">
                          <Icon name="radio_button_unchecked" className="text-sm" />{busy ? 'Đang lưu…' : 'Đặt làm mặc định'}
                        </button>
                      )}
                      <span className="flex items-center gap-3">
                        <button type="button" disabled={busy} onClick={() => openEdit(a)} className="text-luna-primary hover:text-luna-primary-soft disabled:opacity-50">Sửa</button>
                        <button type="button" disabled={busy} onClick={() => setConfirmId(a.address_id)} className="text-luna-body hover:text-luna-danger disabled:opacity-50">Xoá</button>
                      </span>
                    </>
                  )}
                </div>
              </li>
            )
          })}
        </ul>
      )}

      {editing && (
        <form onSubmit={submit} className="mt-5 rounded-luna-sm border border-luna-primary/40 bg-luna-card/80 p-5">
          <div className="mb-4 flex items-center justify-between">
            <p className="flex items-center gap-2 text-sm font-semibold text-luna-text">
              <Icon name="add_location_alt" className="text-lg text-luna-primary" />
              {editing.mode === 'edit' ? 'Sửa địa chỉ nhận hàng' : 'Thêm địa chỉ nhận hàng (theo danh sách GHN)'}
            </p>
            <button type="button" onClick={() => setEditing(null)} aria-label="Đóng" className="text-luna-body hover:text-luna-text"><Icon name="close" className="text-xl" /></button>
          </div>
          {formError && <p role="alert" className="mb-4 rounded-luna-sm border border-luna-danger/40 bg-luna-danger-fill/50 p-3 text-xs text-luna-danger">{formError}</p>}
          <div className="grid gap-4 sm:grid-cols-2">
            <label><span className={labelCls}>Họ và tên người nhận</span><input required className={inputCls} value={form.receiverName} onChange={(e) => set('receiverName')(e.target.value)} /></label>
            <label><span className={labelCls}>Số điện thoại liên hệ</span><input required type="tel" inputMode="tel" className={inputCls} value={form.receiverPhone} onChange={(e) => set('receiverPhone')(e.target.value)} /></label>
            {USE_MOCK ? (
              <>
                <label><span className={labelCls}>Tỉnh / thành phố</span><input required className={inputCls} value={form.province} onChange={(e) => set('province')(e.target.value)} /></label>
                <label><span className={labelCls}>Quận / huyện</span><input required className={inputCls} value={form.district} onChange={(e) => set('district')(e.target.value)} /></label>
                <label><span className={labelCls}>Phường / xã</span><input required className={inputCls} value={form.ward} onChange={(e) => set('ward')(e.target.value)} /></label>
              </>
            ) : (
              <GhnAddressFields
                hint={false}
                labelClass={`${labelCls} !mb-0 flex-col !items-stretch`}
                selectClass={`${inputCls} mt-1.5 cursor-pointer normal-case tracking-normal`}
                address={{ name: '', phone: '', street: '', city: form.province, district: form.district, ward: form.ward }}
                onChange={(next) => setForm((f) => ({ ...f, province: next.city, district: next.district ?? '', ward: next.ward ?? '' }))}
              />
            )}
            <label className="sm:col-span-2"><span className={labelCls}>Số nhà, tên đường</span><input required className={inputCls} placeholder="Số nhà, ngõ, tên toà nhà…" value={form.streetDetail} onChange={(e) => set('streetDetail')(e.target.value)} /></label>
            <div>
              <span className={labelCls}>Loại địa chỉ</span>
              <Select label="Loại địa chỉ" value={form.addressType} onChange={set('addressType')}>
                {typeOptions.map((t) => <option key={t} value={t}>{typeLabel(t)}</option>)}
              </Select>
            </div>
            <label className="flex cursor-pointer items-center gap-3 self-end rounded-luna-sm border border-luna-line bg-luna-surface/80 px-4 py-2.5">
              <input type="checkbox" checked={form.isDefault} onChange={(e) => set('isDefault')(e.target.checked)} className="size-4 accent-luna-primary" />
              <span className="text-sm text-luna-text">Đặt làm địa chỉ mặc định</span>
            </label>
          </div>
          <div className="mt-5 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
            <button type="button" onClick={() => setEditing(null)} disabled={saving} className={btnGhost}>Huỷ</button>
            <button type="submit" disabled={saving} className={btnPrimary}>{saving ? 'Đang lưu…' : 'Lưu địa chỉ'}</button>
          </div>
        </form>
      )}

      <p className="luna-num mt-4 text-right text-xs text-luna-body">{addresses.length}/{MAX_ADDRESSES} địa chỉ</p>
    </Panel>
  )
}
