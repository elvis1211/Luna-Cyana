// Gọi API thật — hàng đợi task dùng chung và kiểm duyệt sản phẩm (Đặc tả bàn giao Dev §5.3)
import type {
  ReviewHistoryParams,
  ReviewHistoryResponse,
  ReviewQueueParams,
  ReviewQueueResponse,
  ReviewRequestDetail,
  StaffTask,
} from '../../types/reviewTask'
import { request, toQuery } from './httpClient'

/** GET /staff/queues/REVIEW/tasks — FIFO theo created_at (BR-TASK-04) */
export const listReviewTasks = (params: ReviewQueueParams) =>
  request<ReviewQueueResponse>('GET', `/staff/queues/REVIEW/tasks${toQuery({ ...params })}`)

/**
 * GET /staff/review/requests/{id} — chi tiết hồ sơ kèm task.
 * Endpoint này chưa có trong danh sách §5.3 nhưng màn chi tiết cần; đã ghi nhận là API bổ sung.
 */
export const getReviewRequest = (requestId: string) =>
  request<ReviewRequestDetail>('GET', `/staff/review/requests/${encodeURIComponent(requestId)}`)

/** Claim nguyên tử; lease 2 giờ chỉ bắt đầu khi claim thành công (BR-TASK-01/02) */
export const claimTask = (taskId: string) =>
  request<StaffTask>('POST', `/staff/tasks/${encodeURIComponent(taskId)}/claim`)

/** Trả task về hàng đợi */
export const releaseTask = (taskId: string) =>
  request<StaffTask>('POST', `/staff/tasks/${encodeURIComponent(taskId)}/release`)

/** Phê duyệt: sản phẩm vào kho Seller tương ứng. Backend kiểm tra assignee + lease còn hạn */
export const approveReview = (requestId: string) =>
  request<ReviewRequestDetail>('POST', `/staff/review/requests/${encodeURIComponent(requestId)}/approve`)

/** Không đạt yêu cầu: bắt buộc phản hồi để Seller sửa và gửi lại */
export const rejectReview = (requestId: string, reason: string) =>
  request<ReviewRequestDetail>('POST', `/staff/review/requests/${encodeURIComponent(requestId)}/reject`, { reason })

/**
 * GET /staff/review/history — hồ sơ chính người gọi đã quyết định, mới nhất trước (Dashboard cá nhân, Lịch sử duyệt).
 * API bổ sung, chưa có trong §5.3; tổng số bản ghi khi lọc decided_from = đầu ngày là "hoàn thành hôm nay".
 */
export const listMyReviewHistory = (params: ReviewHistoryParams = {}) =>
  request<ReviewHistoryResponse>('GET', `/staff/review/history${toQuery({ ...params })}`)
