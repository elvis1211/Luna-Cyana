// API Staff nhóm SUPPORT (CSKH): khiếu nại trả hàng & hoàn tiền. Backend chưa có các endpoint này (đề xuất).
import type { ComplaintListParams, ComplaintListResponse, SupportDashboard } from '../../types/support'
import { request, toQuery } from './httpClient'

/** GET /staff/support/dashboard — KPI khiếu nại trong ca trực và 6 yêu cầu mới nhất (đề xuất, COMPLAINT.VIEW) */
export const getSupportDashboard = () => request<SupportDashboard>('GET', '/staff/support/dashboard')

/** GET /staff/complaints — danh sách khiếu nại theo trạng thái / từ khóa, kèm số đếm từng tab (đề xuất, COMPLAINT.VIEW) */
export const listComplaints = (params: ComplaintListParams) =>
  request<ComplaintListResponse>('GET', `/staff/complaints${toQuery({ ...params })}`)
