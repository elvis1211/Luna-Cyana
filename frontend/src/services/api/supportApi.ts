// API Staff nhóm SUPPORT (CSKH): khiếu nại trả hàng & hoàn tiền. Backend chưa có các endpoint này (đề xuất).
import type { ComplaintDetail, ComplaintListParams, ComplaintListResponse, SupportDashboard } from '../../types/support'
import { request, toQuery } from './httpClient'

/** GET /staff/support/dashboard — KPI khiếu nại trong ca trực và 6 yêu cầu mới nhất (đề xuất, COMPLAINT.VIEW) */
export const getSupportDashboard = () => request<SupportDashboard>('GET', '/staff/support/dashboard')

/** GET /staff/complaints — danh sách khiếu nại theo trạng thái / từ khóa, kèm số đếm từng tab (đề xuất, COMPLAINT.VIEW) */
export const listComplaints = (params: ComplaintListParams) =>
  request<ComplaintListResponse>('GET', `/staff/complaints${toQuery({ ...params })}`)

/** GET /staff/complaints/{id} — chi tiết khiếu nại kèm minh chứng, vận đơn hoàn, giá trị hoàn (đề xuất, COMPLAINT.VIEW) */
export const getComplaint = (complaintId: string) => request<ComplaintDetail>('GET', `/staff/complaints/${encodeURIComponent(complaintId)}`)

/** Chấp thuận trả hàng: tạo vận đơn GHN gửi hàng về kho (đề xuất, COMPLAINT.RESOLVE) */
export const acceptComplaint = (complaintId: string, note: string) =>
  request<ComplaintDetail>('POST', `/staff/complaints/${encodeURIComponent(complaintId)}/accept`, { note })

/** Từ chối khiếu nại, bắt buộc lý do gửi cho người mua (đề xuất, COMPLAINT.RESOLVE) */
export const rejectComplaint = (complaintId: string, reason: string) =>
  request<ComplaintDetail>('POST', `/staff/complaints/${encodeURIComponent(complaintId)}/reject`, { reason })

/** Đồng bộ hành trình vận đơn hoàn từ GHN (đề xuất) */
export const refreshReturnShipment = (complaintId: string) =>
  request<ComplaintDetail>('POST', `/staff/complaints/${encodeURIComponent(complaintId)}/return-shipment/refresh`)
