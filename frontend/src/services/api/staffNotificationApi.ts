// Gọi API thật — thông báo của Staff (SCRUM-558): /staff/notifications
import type { StaffNotificationList } from '../../types/staffNotification'
import { request, toQuery } from './httpClient'

/** GET /staff/notifications — của chính người gọi, mới nhất trước */
export const listNotifications = (params: { page?: number; size?: number } = {}) =>
  request<StaffNotificationList>('GET', `/staff/notifications${toQuery({ ...params })}`)

/** GET /staff/notifications/unread-count */
export const unreadCount = () => request<{ unread_count: number }>('GET', '/staff/notifications/unread-count')

/** POST /staff/notifications/{id}/read */
export const markRead = (notificationId: string) =>
  request<{ unread_count: number }>('POST', `/staff/notifications/${encodeURIComponent(notificationId)}/read`)

/** POST /staff/notifications/read-all */
export const markAllRead = () => request<{ unread_count: number }>('POST', '/staff/notifications/read-all')
