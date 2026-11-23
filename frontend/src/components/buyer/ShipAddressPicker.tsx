import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { addressService } from '../../services/addressService'
import { getErrorMessage } from '../../services/apiError'
import { Icon } from '../common/Icon'
import type { SavedAddress } from '../../types/address'
import type { ShipAddress } from '../../types/directOrder'

/** Đổi địa chỉ trong sổ địa chỉ sang địa chỉ giao GHN của đơn */
const toShipAddress = (a: SavedAddress): ShipAddress => ({
  name: a.receiver_name, phone: a.receiver_phone, street: a.street_detail, city: a.province, district: a.district, ward: a.ward,
})

/**
 * Chọn địa chỉ giao hàng từ sổ địa chỉ của Buyer (GHN cần đủ quận/huyện và phường/xã). Chưa có địa chỉ thì dẫn tới sổ địa chỉ.
 * onChange nhận null khi chưa chọn được địa chỉ hợp lệ.
 */
export function ShipAddressPicker({ value, onChange }: { value: ShipAddress | null; onChange: (a: ShipAddress | null) => void }) {
  const [list, setList] = useState<SavedAddress[] | null>(null)
  const [error, setError] = useState('')
  const [selected, setSelected] = useState('')

  useEffect(() => {
    let alive = true
    addressService.listAddresses()
      .then((rows) => {
        if (!alive) return
        const usable = rows.filter((r) => r.status !== 'ARCHIVED')
        setList(usable)
        const first = usable.find((r) => r.is_default) ?? usable[0]
        if (first && !value) {
          setSelected(first.address_id)
          onChange(first.district && first.ward ? toShipAddress(first) : null)
        }
      })
      .catch((err) => { if (alive) setError(getErrorMessage(err)) })
    return () => { alive = false }
    // Chỉ tải một lần khi mở; value/onChange không cần là phụ thuộc
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  if (error) return <p role="alert" className="text-xs text-luna-danger">{error}</p>
  if (list === null) return <div className="h-14 rounded-luna-sm bg-luna-surface/60 motion-safe:animate-pulse" aria-busy="true" />
  if (list.length === 0) {
    return (
      <div className="flex items-center justify-between gap-3 rounded-luna-sm border border-dashed border-luna-line p-3 text-xs text-luna-body">
        <span>Bạn chưa có địa chỉ giao hàng.</span>
        <Link to="/buyer/addresses" className="font-semibold text-luna-primary hover:underline">Thêm địa chỉ</Link>
      </div>
    )
  }
  const current = list.find((a) => a.address_id === selected)
  const incomplete = current && (!current.district || !current.ward)
  return (
    <div className="flex flex-col gap-2">
      <select
        aria-label="Địa chỉ giao hàng"
        value={selected}
        onChange={(e) => {
          setSelected(e.target.value)
          const a = list.find((x) => x.address_id === e.target.value)
          onChange(a && a.district && a.ward ? toShipAddress(a) : null)
        }}
        className="w-full rounded-luna-sm border border-luna-line bg-luna-input px-3 py-2.5 text-sm text-luna-input-ink outline-none focus:border-luna-primary"
      >
        {list.map((a) => (
          <option key={a.address_id} value={a.address_id}>
            {a.receiver_name} · {[a.street_detail, a.ward, a.district, a.province].filter(Boolean).join(', ')}{a.is_default ? ' (mặc định)' : ''}
          </option>
        ))}
      </select>
      {incomplete && (
        <p className="flex items-center gap-1.5 text-xs text-luna-danger"><Icon name="error" className="text-sm" />Địa chỉ này thiếu quận/huyện hoặc phường/xã, GHN không giao được. <Link to="/buyer/addresses" className="underline">Sửa địa chỉ</Link></p>
      )}
    </div>
  )
}
