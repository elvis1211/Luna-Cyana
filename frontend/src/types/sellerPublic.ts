// Trang cửa hàng công khai của người bán: GET /sellers/{sellerId}/profile.
// Danh sách hàng lấy riêng: GET /product/product_list?sellerId= và GET /auction/auction_list?seller_id=
import type { SellerReview } from './auction'

export interface PublicSellerProfile {
  seller_id: string
  name: string
  avatar_url: string | null
  /** ISO, ngày tạo tài khoản */
  member_since: string
  /** Điểm uy tín vai trò Seller 0–100 (BR-REP-01) */
  reputation_score: number | null
  /** Điểm đánh giá sao trung bình; null khi chưa có đánh giá */
  rating: number | null
  review_count: number
  /** Sản phẩm Mua trên sàn đang bán */
  product_count: number
  /** Phiên đấu giá đang diễn ra hoặc sắp diễn ra */
  auction_count: number
  /** Đơn Mua trên sàn đã giao thành công */
  completed_sales: number
  /** Phiên đã kết thúc có người thắng */
  sold_count: number
  /** Số hồ sơ ký gửi đấu giá */
  consigned_count: number
  /** Tỷ lệ phiên kết thúc có người thắng, 0–1; null khi chưa có phiên kết thúc */
  sell_through_rate: number | null
  /** Đánh giá gần nhất (tên người mua đã che bớt) */
  reviews: SellerReview[]
  /** Giới thiệu cửa hàng (backend chưa có, để trống) */
  bio?: string | null
}
