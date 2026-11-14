// Gọi API thật — Mẫu email & thông báo (API đề xuất, chưa có trong API_LIST v0.6)
import type { NotificationTemplate, TemplateList, TemplateUpdate, TestSendResult } from '../../types/notificationTemplate'
import { request } from './httpClient'

const key = (k: string) => encodeURIComponent(k)

export const listTemplates = () => request<TemplateList>('GET', '/admin/notification-templates')

/** Xuất bản phiên bản mới; backend từ chối biến lạ hoặc tên thương hiệu đối thủ, ghi audit kèm lý do */
export const publishTemplate = (templateKey: string, update: TemplateUpdate) =>
  request<NotificationTemplate>('PUT', `/admin/notification-templates/${key(templateKey)}`, update)

/** Gửi bản đang soạn (chưa lưu) tới email / số điện thoại của chính Admin, dùng giá trị mẫu */
export const sendTestTemplate = (templateKey: string, draft: Omit<TemplateUpdate, 'reason'>) =>
  request<TestSendResult>('POST', `/admin/notification-templates/${key(templateKey)}/test`, draft)
