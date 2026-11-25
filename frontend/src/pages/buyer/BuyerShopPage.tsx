import { useParams } from 'react-router-dom'
import { BuyerLayout } from '../../components/buyer/BuyerLayout'
import { ShopView } from '../../components/shop/ShopView'

/** Trang cửa hàng của người bán trong khung Buyer: /buyer/cua-hang/:sellerId */
export function BuyerShopPage() {
  const { sellerId = '' } = useParams()
  return (
    <BuyerLayout title="Cửa hàng">
      <ShopView sellerId={sellerId} buyer />
    </BuyerLayout>
  )
}
