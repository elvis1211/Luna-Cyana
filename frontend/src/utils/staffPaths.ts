// Đường dẫn khu kiểm duyệt (REVIEW) của Staff
/** Hàng đợi chung REVIEW (trang chính) */
export const STAFF_REVIEW_PATH = '/staff/review'
/** Tiền tố chung của hàng đợi và trang chi tiết, dùng để tô sáng menu */
export const STAFF_REVIEW_PREFIX = '/staff/review'
/** Trang chi tiết một yêu cầu kiểm duyệt */
export const staffReviewDetailPath = (requestId: string) => `${STAFF_REVIEW_PATH}/${encodeURIComponent(requestId)}`
