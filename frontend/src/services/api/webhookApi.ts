// Gọi API thật — Nhật ký webhook / IPN và phát lại sự kiện (API đề xuất, chưa có trong API_LIST v0.6)
import type { WebhookEvent, WebhookList, WebhookParams, WebhookSummary } from '../../types/webhook'
import { request, toQuery } from './httpClient'

export const getWebhookSummary = () => request<WebhookSummary>('GET', '/admin/webhooks/summary')

/** Mới nhất trước; lọc theo nguồn, kết quả, ngày và mã tham chiếu */
export const listWebhookEvents = (params: WebhookParams = {}) => request<WebhookList>('GET', `/admin/webhooks${toQuery({ ...params })}`)

/** Đưa sự kiện FAILED vào hàng xử lý lại; an toàn nhờ idempotency key (trùng thì trả DUPLICATE) */
export const replayWebhookEvent = (eventId: string) =>
  request<WebhookEvent>('POST', `/admin/webhooks/${encodeURIComponent(eventId)}/replay`)
