// API Staff nhóm AUCTION: dashboard điều hành phiên. Backend chưa có các endpoint này (đề xuất).
import type {
  AuctionOpsDashboard,
  AuctionOpsRange,
  AuctionMonitor,
  CancelReasonCode,
  BidAnomaly,
  ConsignmentAppraisal,
  ConsignmentQueueItem,
  ConsignmentQueueParams,
  ConsignmentQueueResponse,
  PricingProposal,
  SessionDraft,
  SessionListParams,
  SessionListResponse,
  SessionSaveResult,
  SessionSetup,
} from '../../types/staffAuction'
import { request, toQuery } from './httpClient'

/** GET /staff/auctions/dashboard — KPI ca trực, phiên đang chạy, ký gửi cần định giá gấp, cảnh báo giá (đề xuất) */
export const getAuctionOpsDashboard = (params: { range: AuctionOpsRange }) =>
  request<AuctionOpsDashboard>('GET', `/staff/auctions/dashboard${toQuery({ ...params })}`)

/** POST /staff/auctions/{id}/pause — tạm dừng phiên có bước giá bất thường (đề xuất, AUCTION.CANCEL) */
export const pauseAuction = (auctionId: string, reason: string) =>
  request<BidAnomaly>('POST', `/staff/auctions/${encodeURIComponent(auctionId)}/pause`, { reason })

/** POST /staff/auctions/{id}/bidder-verification — yêu cầu người trả giá xác thực OTP (đề xuất) */
export const requestBidderOtp = (auctionId: string) =>
  request<BidAnomaly>('POST', `/staff/auctions/${encodeURIComponent(auctionId)}/bidder-verification`)

/** GET /staff/auction/consignment-queue — task CONSIGNMENT_REQUEST của hàng AUCTION kèm thông tin hồ sơ ký gửi (đề xuất) */
export const listConsignmentQueue = (params: ConsignmentQueueParams) =>
  request<ConsignmentQueueResponse>('GET', `/staff/auction/consignment-queue${toQuery({ ...params })}`)

/**
 * POST /staff/tasks/claim-next — nhận hồ sơ OPEN kế tiếp của hàng AUCTION (FIFO, BR-TASK-01).
 * Lưu ý (cả claimConsignment): backend trả StaffTaskResponse (task chung). Từ SCRUM-552 có consignment_id
 * ("CSG-042") khi task tham chiếu ký gửi (ref_type CONSIGNMENT), null với loại khác. Nơi gọi vẫn dùng
 * pricingPathAfterClaim (utils/staffPaths) để không điều hướng tới ?consignment=undefined khi mã null.
 */
export const claimNextConsignment = () =>
  request<ConsignmentQueueItem>('POST', '/staff/tasks/claim-next', { queue: 'AUCTION' })

/** POST /staff/tasks/{id}/claim — nhận đích danh một hồ sơ */
export const claimConsignment = (taskId: string) =>
  request<ConsignmentQueueItem>('POST', `/staff/tasks/${encodeURIComponent(taskId)}/claim`)

/** POST /staff/tasks/{id}/release — trả hồ sơ về hàng đợi */
export const releaseConsignment = (taskId: string) =>
  request<ConsignmentQueueItem>('POST', `/staff/tasks/${encodeURIComponent(taskId)}/release`)

/** GET /staff/auction/consignments/{id}/appraisal — hồ sơ thẩm định: ảnh, nguồn gốc, kỳ vọng chủ hàng, gợi ý giá (đề xuất, CONSIGNMENT.VIEW) */
export const getConsignmentAppraisal = (consignmentId: string) =>
  request<ConsignmentAppraisal>('GET', `/staff/auction/consignments/${encodeURIComponent(consignmentId)}/appraisal`)

/** POST /staff/auction/consignments/{id}/proposal — duyệt & đề xuất giá lên phiên, đóng task (đề xuất, CONSIGNMENT.PROPOSE, audit PROPOSAL_CREATED) */
export const submitPricingProposal = (consignmentId: string, payload: PricingProposal) =>
  request<ConsignmentAppraisal>('POST', `/staff/auction/consignments/${encodeURIComponent(consignmentId)}/proposal`, payload)

/** POST /staff/auction/consignments/{id}/inspection — yêu cầu kiểm định trực tiếp tại kho trước khi định giá (đề xuất) */
export const requestWarehouseInspection = (consignmentId: string, note: string) =>
  request<ConsignmentAppraisal>('POST', `/staff/auction/consignments/${encodeURIComponent(consignmentId)}/inspection`, { note })

/** POST /staff/auction/consignments/{id}/reject — từ chối ký gửi, gửi lý do cho chủ hàng (đề xuất) */
export const rejectConsignment = (consignmentId: string, reason: string) =>
  request<ConsignmentAppraisal>('POST', `/staff/auction/consignments/${encodeURIComponent(consignmentId)}/reject`, { reason })

/** GET /staff/auctions/{id}/monitor — trạng thái phiên đang chạy, lot hiện tại, lịch sử bid, lot kế tiếp (đề xuất, AUCTION.VIEW) */
export const getAuctionMonitor = (auctionId: string) =>
  request<AuctionMonitor>('GET', `/staff/auctions/${encodeURIComponent(auctionId)}/monitor`)

/** POST /staff/auctions/{id}/suspend — tạm dừng nhận giá để xử lý sự cố (đề xuất, AUCTION.CANCEL) */
export const suspendAuction = (auctionId: string, reason: string) =>
  request<AuctionMonitor>('POST', `/staff/auctions/${encodeURIComponent(auctionId)}/suspend`, { reason })

/** POST /staff/auctions/{id}/resume — mở lại phiên đang tạm dừng (đề xuất) */
export const resumeAuction = (auctionId: string) =>
  request<AuctionMonitor>('POST', `/staff/auctions/${encodeURIComponent(auctionId)}/resume`)

/** POST /staff/auctions/{id}/bids/{bidId}/retract — rút lượt đặt giá do lỗi nhập liệu (đề xuất, ghi audit) */
export const retractBid = (auctionId: string, bidId: string, reason: string) =>
  request<AuctionMonitor>('POST', `/staff/auctions/${encodeURIComponent(auctionId)}/bids/${encodeURIComponent(bidId)}/retract`, { reason })

/** POST /staff/auctions/{id}/bidders/{alias}/suspend — khóa quyền đặt giá & giữ tiền cọc của người quấy rối (đề xuất) */
export const suspendBidder = (auctionId: string, alias: string, reason: string) =>
  request<AuctionMonitor>('POST', `/staff/auctions/${encodeURIComponent(auctionId)}/bidders/${encodeURIComponent(alias)}/suspend`, { reason })

/** POST /staff/auctions/{id}/cancel — hủy phiên khẩn cấp, hoàn 100% tiền cọc; cần OTP vận hành (đề xuất, AUCTION.CANCEL, audit AUCTION_CANCELLED) */
export const cancelAuction = (auctionId: string, payload: { reason_code: CancelReasonCode; otp: string }) =>
  request<AuctionMonitor>('POST', `/staff/auctions/${encodeURIComponent(auctionId)}/cancel`, payload)

/** GET /staff/auction/sessions/setup — dữ liệu khởi tạo phiên: bản nháp, mặc định quy chế, hiện vật đã duyệt giá (đề xuất, AUCTION.SETUP) */
export const getSessionSetup = () => request<SessionSetup>('GET', '/staff/auction/sessions/setup')

/** PUT /staff/auction/sessions/draft — lưu nháp nội bộ, chưa công khai (đề xuất, AUCTION.SETUP) */
export const saveSessionDraft = (draft: SessionDraft) => request<SessionSaveResult>('PUT', '/staff/auction/sessions/draft', draft)

/** POST /staff/auction/sessions — xuất bản & lên lịch phiên (đề xuất, AUCTION.SCHEDULE, audit AUCTION_SCHEDULED) */
export const publishSession = (draft: SessionDraft) => request<SessionSaveResult>('POST', '/staff/auction/sessions', draft)

/** GET /staff/auction/sessions — danh sách phiên theo trạng thái, kèm KPI chu kỳ (đề xuất, AUCTION.VIEW) */
export const listSessions = (params: SessionListParams) =>
  request<SessionListResponse>('GET', `/staff/auction/sessions${toQuery({ ...params })}`)
