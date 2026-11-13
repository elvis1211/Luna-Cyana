// Đường dẫn khu kiểm duyệt (REVIEW) của Staff
/** Hàng đợi chung REVIEW (trang chính) */
export const STAFF_REVIEW_PATH = '/staff/review'
/** Tiền tố chung của hàng đợi và trang chi tiết, dùng để tô sáng menu */
export const STAFF_REVIEW_PREFIX = '/staff/review'
/** Khu kho & vận hành (nhóm OPERATIONS) */
export const STAFF_WAREHOUSE_PATHS = {
  consignments: '/staff/warehouse/consignments',
  inbound: '/staff/warehouse/inbound',
  outbound: '/staff/warehouse/outbound',
  returns: '/staff/warehouse/returns',
} as const
/** Màn tiếp nhận (kiểm đếm, chụp ảnh, nhập kho) một đơn gửi kho */
export const staffInboundReceivePath = (orderId: string) => `${STAFF_WAREHOUSE_PATHS.inbound}/${encodeURIComponent(orderId)}`
/** Trang chi tiết một yêu cầu kiểm duyệt */
export const staffReviewDetailPath = (requestId: string) => `${STAFF_REVIEW_PATH}/${encodeURIComponent(requestId)}`
/** Khu đấu giá (nhóm AUCTION) */
export const STAFF_AUCTION_PATHS = {
  consignments: '/staff/auction/consignments',
  pricing: '/staff/auction/pricing',
  sessions: '/staff/auction/sessions',
  schedule: '/staff/auction/schedule',
  monitor: '/staff/auction/monitor',
} as const
/** Màn giám sát một phiên đang chạy */
export const staffAuctionMonitorPath = (auctionId: string) => `${STAFF_AUCTION_PATHS.monitor}?auction=${encodeURIComponent(auctionId)}`
/** Màn xét duyệt & đề xuất giá cho một hồ sơ ký gửi */
export const staffAuctionPricingPath = (consignmentId: string) => `${STAFF_AUCTION_PATHS.pricing}?consignment=${encodeURIComponent(consignmentId)}`
