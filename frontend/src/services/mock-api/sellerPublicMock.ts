// Mock API — Trang cửa hàng công khai của người bán.
import { ApiError } from '../apiError'
import type { PublicSellerProfile } from '../../types/sellerPublic'

export async function getSellerProfile(sellerId: string): Promise<PublicSellerProfile> {
  if (!sellerId.trim()) throw new ApiError(404, 'Không tìm thấy người bán')
  return {
    seller_id: sellerId,
    name: 'Maison Aurelius Consignments',
    avatar_url: null,
    member_since: '2021-03-14T00:00:00Z',
    reputation_score: 96,
    rating: 4.8,
    review_count: 214,
    product_count: 3,
    auction_count: 6,
    completed_sales: 487,
    sold_count: 114,
    consigned_count: 128,
    sell_through_rate: 0.86,
    reviews: [
      { reviewer: 'N***n', rating: 5, comment: 'Hiện vật đúng như mô tả, đóng gói rất cẩn thận, giao trong hai ngày.', date: '2026-10-12T00:00:00Z' },
      { reviewer: 'T***g', rating: 5, comment: 'Ảnh rõ, mô tả tình trạng trung thực. Sẽ tiếp tục ủng hộ.', date: '2026-09-28T00:00:00Z' },
      { reviewer: 'L***h', rating: 4, comment: 'Trao đổi nhanh, thời gian giao lâu hơn dự kiến một chút.', date: '2026-09-03T00:00:00Z' },
    ],
  }
}
