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
  /** Đơn Mua trên sàn do người bán gửi GHN: tab thứ hai của "Xuất kho & Vận chuyển" */
  directOrders: '/staff/warehouse/direct-orders',
  returns: '/staff/warehouse/returns',
  adjustments: '/staff/warehouse/adjustments',
  /** Sơ đồ kho: dãy > kệ > tầng > ô, xem 3D / 2D */
  map: '/staff/warehouse/map',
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
  /** Huỷ phiên (v0.8 mục 6.8): Reserve dưới ngưỡng tự quyết, từ ngưỡng trình Admin */
  cancellations: '/staff/auction/cancellations',
} as const
/** Khu tài chính (nhóm FINANCE) */
export const STAFF_FINANCE_PATHS = {
  payouts: '/staff/finance/payouts',
  cod: '/staff/finance/cod',
  refunds: '/staff/finance/refunds',
  reports: '/staff/finance/reports',
  incidents: '/staff/finance/incidents',
} as const
/** Khu chăm sóc khách hàng (nhóm SUPPORT) */
export const STAFF_SUPPORT_PATHS = {
  complaints: '/staff/support/complaints',
} as const
/** Màn xử lý một khiếu nại */
export const staffComplaintPath = (complaintId: string) => `${STAFF_SUPPORT_PATHS.complaints}/${encodeURIComponent(complaintId)}`
/** Chi tiết một khoản giải ngân */
export const staffPayoutDetailPath = (payoutId: string) => `${STAFF_FINANCE_PATHS.payouts}/${encodeURIComponent(payoutId)}`
/** Mở lại một bản nháp phiên của mình */
export const staffSessionDraftPath = (draftId: string) => `${STAFF_AUCTION_PATHS.schedule}?draft=${encodeURIComponent(draftId)}`
/** Sửa một phiên đã lên lịch (nạp đúng thông tin phiên đó) */
export const staffSessionEditPath = (sessionId: string) => `${STAFF_AUCTION_PATHS.schedule}?session=${encodeURIComponent(sessionId)}`
/** Màn giám sát một phiên đang chạy */
export const staffAuctionMonitorPath = (auctionId: string) => `${STAFF_AUCTION_PATHS.monitor}?auction=${encodeURIComponent(auctionId)}`
/** Màn xét duyệt & đề xuất giá cho một hồ sơ ký gửi */
export const staffAuctionPricingPath = (consignmentId: string) => `${STAFF_AUCTION_PATHS.pricing}?consignment=${encodeURIComponent(consignmentId)}`

/**
 * Đường dẫn thẩm định sau khi nhận hồ sơ ký gửi. Backend có thể trả task chung (StaffTaskResponse) không kèm
 * consignment_id: khi đó trả về null để nơi gọi chặn điều hướng, không mở ?consignment=undefined.
 */
export function pricingPathAfterClaim(task: { consignment_id?: string | null } | null | undefined, fallbackConsignmentId?: string): string | null {
  const id = task?.consignment_id || fallbackConsignmentId
  return id ? staffAuctionPricingPath(id) : null
}

export const MISSING_CONSIGNMENT_MESSAGE =
  'Đã nhận hồ sơ nhưng hệ thống chưa trả mã hồ sơ ký gửi nên chưa mở được trang thẩm định. Hồ sơ đang nằm trong mục bạn đang xử lý.'
