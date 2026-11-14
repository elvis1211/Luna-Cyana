// Mock API — Hồ sơ công khai người bán: dùng lại phiên đấu giá và sản phẩm mẫu sẵn có.
import { ApiError } from '../apiError'
import type { PublicSellerProfile } from '../../types/sellerPublic'
import { list as listAuctions } from './liveAuctionMock'
import { list as listProducts } from './productMock'

export async function getSellerProfile(sellerId: string): Promise<PublicSellerProfile> {
  if (!sellerId.trim()) throw new ApiError(404, 'Không tìm thấy người bán')
  const [live, upcoming, products] = await Promise.all([
    listAuctions({ tab: 'LIVE_NOW', page: 1, page_size: 4 }),
    listAuctions({ tab: 'UPCOMING', page: 1, page_size: 2 }),
    listProducts({ page: 1, size: 3 }),
  ])
  return {
    seller_id: sellerId,
    name: 'Maison Aurelius Consignments',
    avatar_url: null,
    verified: true,
    bio: 'Nhà sưu tầm và ủy thác cổ vật Đông Dương, đồng hồ cổ điển Thụy Sĩ từ 2018. Mọi hiện vật ký gửi đều qua kiểm duyệt của sàn trước khi niêm yết.',
    member_since: '2021-03-14T00:00:00Z',
    reputation_score: 96,
    rating: 4.8,
    review_count: 214,
    consigned_count: 128,
    completed_sales: 487,
    sell_through_rate: 0.86,
    auctions: [...live.items, ...upcoming.items],
    products: products.items,
    sold_count: 114,
    reviews: [
      { reviewer: 'Người mua tại Hà Nội', rating: 5, comment: 'Hiện vật đúng như mô tả, đóng gói rất cẩn thận, giao trong hai ngày.', date: '2026-10-12T00:00:00Z' },
      { reviewer: 'Người mua tại TP. HCM', rating: 5, comment: 'Ảnh rõ, mô tả tình trạng trung thực. Sẽ tiếp tục ủng hộ.', date: '2026-09-28T00:00:00Z' },
      { reviewer: 'Người mua tại Đà Nẵng', rating: 4, comment: 'Trao đổi nhanh, thời gian giao lâu hơn dự kiến một chút.', date: '2026-09-03T00:00:00Z' },
    ],
  }
}
