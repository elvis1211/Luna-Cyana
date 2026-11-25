import { useParams } from 'react-router-dom'
import { LunaLayout } from '../../components/guest/LunaLayout'
import { Breadcrumb } from '../../components/guest/LunaUi'
import { ShopView } from '../../components/shop/ShopView'

/** Trang cửa hàng công khai của người bán (khách chưa đăng nhập): /nguoi-ban/:sellerId */
export function SellerProfilePage() {
  const { sellerId = '' } = useParams()
  return (
    <LunaLayout title="Cửa hàng">
      <section className="mx-auto flex max-w-7xl flex-col gap-6 px-6 py-8 lg:px-12">
        <Breadcrumb items={[{ label: 'Trang chủ', to: '/' }, { label: 'Cửa hàng' }]} />
        <ShopView sellerId={sellerId} buyer={false} />
      </section>
    </LunaLayout>
  )
}
