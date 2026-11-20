import { useEffect, useState } from 'react'
import { request } from '../../services/api/httpClient'
import { getErrorMessage } from '../../services/apiError'
import type { DeliveryAddress } from '../../types/payment'

type Location = { id: string; name: string }
const style = 'mt-2 w-full rounded-lg border border-white/15 bg-luna-input px-3 py-3 text-sm text-luna-input-ink outline-none focus:border-luna-primary focus:ring-2 focus:ring-luna-primary/40 disabled:opacity-50'

/** selectClass / labelClass: cho phép trang dùng giao diện riêng (vd. Luna ở hồ sơ buyer) */
export function GhnAddressFields({ address, onChange, selectClass = style, labelClass = 'text-xs text-luna-body', hint = true }: { address: DeliveryAddress; onChange: (next: DeliveryAddress) => void; selectClass?: string; labelClass?: string; hint?: boolean }) {
  const [provinces, setProvinces] = useState<Location[]>([])
  const [districts, setDistricts] = useState<{ parent: string; rows: Location[] }>({ parent: '', rows: [] })
  const [wards, setWards] = useState<{ parent: string; rows: Location[] }>({ parent: '', rows: [] })
  const [error, setError] = useState('')
  const [retry, setRetry] = useState(0)
  const province = provinces.find(p => p.name === address.city)?.id ?? ''
  const districtRows = districts.parent === province ? districts.rows : []
  const district = districtRows.find(d => d.name === address.district)?.id ?? ''
  const wardRows = wards.parent === district ? wards.rows : []
  useEffect(() => {
    let active = true
    void request<Location[]>('GET', '/payments/ghn/locations/provinces').then(rows => { if (active) { setProvinces(rows); setError('') } }).catch(e => { if (active) setError(getErrorMessage(e)) })
    return () => { active = false }
  }, [retry])
  useEffect(() => {
    if (!province) return
    let active = true
    void request<Location[]>('GET', `/payments/ghn/locations/districts?parent=${province}`).then(rows => { if (active) { setDistricts({ parent: province, rows }); setError('') } }).catch(e => { if (active) setError(getErrorMessage(e)) })
    return () => { active = false }
  }, [province, retry])
  useEffect(() => {
    if (!district) return
    let active = true
    void request<Location[]>('GET', `/payments/ghn/locations/wards?parent=${district}`).then(rows => { if (active) { setWards({ parent: district, rows }); setError('') } }).catch(e => { if (active) setError(getErrorMessage(e)) })
    return () => { active = false }
  }, [district, retry])
  const fields = [
    { key: 'city', label: 'Tỉnh / thành phố', rows: provinces, disabled: !provinces.length },
    { key: 'district', label: 'Quận / huyện', rows: districtRows, disabled: !province || !districtRows.length },
    { key: 'ward', label: 'Phường / xã', rows: wardRows, disabled: !district || !wardRows.length },
  ] as const
  return <>
    {hint && <p className="text-xs text-luna-muted sm:col-span-2">Chọn tỉnh, quận, phường theo danh sách địa chỉ của GHN để giao hàng.</p>}
    {fields.map(field => <label key={field.key} className={labelClass}>{field.label}<select className={selectClass} value={address[field.key] ?? ''} disabled={field.disabled} onChange={e => {
      const next = { ...address, [field.key]: e.target.value }
      if (field.key === 'city') { next.district = ''; next.ward = '' }
      if (field.key === 'district') next.ward = ''
      onChange(next)
    }} required><option value="">Chọn {field.label.toLowerCase()}</option>{address[field.key] && !field.rows.some(r => r.name === address[field.key]) && <option value={address[field.key]}>{address[field.key]} (chọn lại theo danh sách GHN)</option>}{field.rows.map(row => <option key={row.id} value={row.name}>{row.name}</option>)}</select></label>)}
    {error && <p role="alert" className="text-xs text-luna-danger sm:col-span-2">{error} <button type="button" className="underline" onClick={() => setRetry(value => value + 1)}>Tải lại danh sách địa chỉ</button></p>}
  </>
}
