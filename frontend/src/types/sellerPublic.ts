// Hồ sơ công khai của người bán (xem từ trang phiên / tìm kiếm). API đề xuất, chưa có trong API_LIST v0.6.
import type { SellerReview } from './auction'
import type { LiveAuctionItem } from './liveAuction'
import type { Product } from './product'

export interface PublicSellerProfile {
  seller_id: string
  name: string
  avatar_url: string | null
  /** Đã xác minh danh tính (KYC) */
  verified: boolean
  bio: string | null
  member_since: string
  /** Điểm uy tín 0–100 */
  reputation_score: number | null
  rating: number | null
  review_count: number
  /** Số hiện vật đã ký gửi qua sàn */
  consigned_count: number
  completed_sales: number
  /** Tỷ lệ phiên bán thành công, 0–1 */
  sell_through_rate: number | null
  /** Phiên đang diễn ra / sắp diễn ra của người bán */
  auctions: LiveAuctionItem[]
  /** Sản phẩm Mua ngay đang niêm yết */
  products: Product[]
  /** Số phiên đã kết thúc có người mua */
  sold_count: number
  reviews: SellerReview[]
}
