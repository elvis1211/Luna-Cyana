// API Staff nhóm AUCTION: dashboard điều hành phiên. Backend chưa có các endpoint này (đề xuất).
import type {
  AuctionOpsDashboard,
  AuctionOpsRange,
  AuctionMonitor,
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

/** POST /staff/auction/consignments/{id}/reject — từ chối ký gửi, gửi lý do cho chủ hàng (đề xuất) */
export const rejectConsignment = (consignmentId: string, reason: string) =>
  request<ConsignmentAppraisal>('POST', `/staff/auction/consignments/${encodeURIComponent(consignmentId)}/reject`, { reason })

/** GET /staff/auctions/{id}/monitor — trạng thái phiên đang chạy, lot hiện tại, lịch sử bid, lot kế tiếp (đề xuất, AUCTION.VIEW) */
export const getAuctionMonitor = (auctionId: string) =>
  request<AuctionMonitor>('GET', `/staff/auctions/${encodeURIComponent(auctionId)}/monitor`)

/** GET /staff/auction/sessions/setup — dữ liệu khởi tạo phiên: bản nháp, mặc định quy chế, hiện vật đã duyệt giá (đề xuất, AUCTION.SETUP) */
/** sessionId: sửa phiên đã lên lịch; draftId: mở lại một bản nháp của mình; không có cả hai: phiên mới trống */
export const getSessionSetup = (sessionId?: string, draftId?: string) =>
  request<SessionSetup>('GET', `/staff/auction/sessions/setup${toQuery({ session: sessionId, draft: draftId })}`)

/** BR-BID-02 is mandatory, including when reopening a legacy disabled draft. */
const mandatoryAntiSnipe = (draft: SessionDraft): SessionDraft => ({
  ...draft, anti_snipe: { ...draft.anti_snipe, enabled: true },
})

/** PUT /staff/auction/sessions/draft — lưu nháp nội bộ, chưa công khai (đề xuất, AUCTION.SETUP) */
export const saveSessionDraft = (draft: SessionDraft, draftId?: string | null) =>
  request<SessionSaveResult>('PUT', '/staff/auction/sessions/draft', { ...mandatoryAntiSnipe(draft), draft_id: draftId ?? null })

/** DELETE /staff/auction/sessions/drafts/{id} — xoá một bản nháp của mình */
export const deleteSessionDraft = (draftId: string) => request<void>('DELETE', `/staff/auction/sessions/drafts/${encodeURIComponent(draftId)}`)

/** POST /staff/auction/sessions — xuất bản & lên lịch phiên (đề xuất, AUCTION.SCHEDULE, audit AUCTION_SCHEDULED) */
export const publishSession = (draft: SessionDraft, draftId?: string | null) =>
  request<SessionSaveResult>('POST', '/staff/auction/sessions', { ...mandatoryAntiSnipe(draft), draft_id: draftId ?? null })

/** PUT /staff/auction/sessions/{id} — sửa phiên đã lên lịch khi còn hơn 24 giờ trước giờ mở (AUCTION.SCHEDULE) */
export const updateSession = (sessionId: string, draft: SessionDraft) =>
  request<SessionSaveResult>('PUT', `/staff/auction/sessions/${encodeURIComponent(sessionId)}`, mandatoryAntiSnipe(draft))

/** GET /staff/auction/sessions — danh sách phiên theo trạng thái, kèm KPI chu kỳ (đề xuất, AUCTION.VIEW) */
export const listSessions = (params: SessionListParams) =>
  request<SessionListResponse>('GET', `/staff/auction/sessions${toQuery({ ...params })}`)
