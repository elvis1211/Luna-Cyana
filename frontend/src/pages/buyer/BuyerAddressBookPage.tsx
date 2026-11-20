import { useCallback, useEffect, useState } from 'react'
import { BuyerLayout } from '../../components/buyer/BuyerLayout'
import { BuyerAddressBook } from '../../components/buyer/BuyerAddressBook'
import { PageHeader } from '../../components/buyer/BuyerUi'
import { Icon } from '../../components/common/Icon'
import { addressService } from '../../services/addressService'
import { getErrorMessage } from '../../services/apiError'
import type { SavedAddress } from '../../types/address'

const NOTES = [
  { icon: 'lock', text: 'Địa chỉ chỉ dùng để giao hàng và in vận đơn' },
  { icon: 'local_shipping', text: 'Hàng giá trị cao được giao kèm bảo hiểm vận chuyển' },
  { icon: 'verified', text: 'Địa chỉ mặc định được chọn sẵn khi thanh toán' },
]

/** Sổ địa chỉ giao nhận (trang riêng /buyer/addresses, cùng dữ liệu với mục Sổ địa chỉ trong Hồ sơ). */
export function BuyerAddressBookPage() {
  return (
    <BuyerLayout title="Sổ địa chỉ">
      <AddressPage />
    </BuyerLayout>
  )
}

function AddressPage() {
  const [addresses, setAddresses] = useState<SavedAddress[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    let alive = true
    addressService.listAddresses()
      .then((rows) => alive && setAddresses(rows))
      .catch((e) => alive && setError(getErrorMessage(e)))
      .finally(() => alive && setLoading(false))
    return () => { alive = false }
  }, [])

  const reload = useCallback(async () => {
    setAddresses(await addressService.listAddresses())
    setError('')
  }, [])

  return (
    <div className="flex flex-col gap-6">
      <PageHeader trail={['Tài khoản', 'Sổ địa chỉ']} title="Sổ địa chỉ giao nhận" text="Quản lý địa chỉ nhận lô đấu giá đã thắng và sản phẩm đã mua." />
      <ul className="grid grid-cols-1 gap-3 md:grid-cols-3">
        {NOTES.map((n) => (
          <li key={n.icon} className="flex items-center gap-3 rounded-luna-sm border border-luna-line bg-luna-card/70 px-4 py-3 text-sm text-luna-body">
            <Icon name={n.icon} className="text-lg text-luna-primary" />{n.text}
          </li>
        ))}
      </ul>
      <BuyerAddressBook addresses={addresses} loading={loading} error={error} onChanged={reload} />
    </div>
  )
}
