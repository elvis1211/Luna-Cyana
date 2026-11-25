import { API_BASE_URL } from '../config'
import { ApiError, defaultMessage } from '../apiError'

/** Sự kiện phát ra khi máy chủ bảo trì (503 không phải lỗi nghiệp vụ của API) */
export const MAINTENANCE_EVENT = 'nexus:maintenance'

export type Method = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'

export function toQuery(params?: Record<string, string | number | undefined>): string {
  if (!params) return ''
  const sp = new URLSearchParams()
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== '') sp.set(k, String(v))
  }
  const s = sp.toString()
  return s ? `?${s}` : ''
}

export async function parseBody(res: Response): Promise<unknown> {
  const text = await res.text()
  if (!text) return null
  try {
    return JSON.parse(text)
  } catch {
    return text
  }
}

export function messageFrom(data: unknown): string | null {
  if (data && typeof data === 'object') {
    const d = data as Record<string, unknown>
    // 422 khi nộp duyệt: kèm danh sách lỗi theo từng trường {errors: [{field, message}]}
    if (typeof d.message === 'string' && Array.isArray(d.errors) && d.errors.length > 0) {
      const detail = d.errors
        .map((e) => (e && typeof e === 'object' ? (e as Record<string, unknown>).message : null))
        .filter((m): m is string => typeof m === 'string')
        .join('; ')
      if (detail) return `${d.message}: ${detail}`
    }
    if (typeof d.message === 'string') return d.message
    if (typeof d.error === 'string') return d.error
  }
  return typeof data === 'string' && data.length < 200 ? data : null
}

/** Mã lỗi nghiệp vụ trong body chuẩn {code, message, details} */
export function codeFrom(data: unknown): string | null {
  if (data && typeof data === 'object') {
    const code = (data as Record<string, unknown>).code
    if (typeof code === 'string') return code
  }
  return null
}

/** 503 là bảo trì khi có Retry-After hoặc không phải body lỗi JSON của API (trang lỗi của proxy / máy chủ dừng) */
export function isMaintenance(res: Response, data: unknown): boolean {
  if (res.headers.get('Retry-After')) return true
  const apiError = !!data && typeof data === 'object' && (codeFrom(data) !== null || messageFrom(data) !== null)
  return !apiError
}

/** details của body lỗi chuẩn {code, message, details} */
export function detailsFrom(data: unknown): Record<string, unknown> | null {
  if (data && typeof data === 'object') {
    const details = (data as Record<string, unknown>).details
    if (details && typeof details === 'object' && !Array.isArray(details)) return details as Record<string, unknown>
  }
  return null
}

let refreshing: Promise<boolean> | null = null

export function refreshOnce(): Promise<boolean> {
  refreshing ??= fetch(`${API_BASE_URL}/auth/refresh`, { method: 'POST', credentials: 'include' })
    .then((r) => r.ok)
    .catch(() => false)
    .finally(() => {
      refreshing = null
    })
  return refreshing
}

export async function request<T>(
  method: Method,
  path: string,
  body?: unknown,
  headers?: Record<string, string>,
  retried = false,
): Promise<T> {
  const isForm = body instanceof FormData

  let res: Response
  try {
    res = await fetch(`${API_BASE_URL}${path}`, {
      method,
      credentials: 'include',
      // FormData: để trình duyệt tự đặt Content-Type (kèm boundary) — không stringify
      headers: { ...(body !== undefined && !isForm ? { 'Content-Type': 'application/json' } : {}), ...headers },
      body: body === undefined ? undefined : isForm ? (body as FormData) : JSON.stringify(body),
    })
  } catch {
    throw new ApiError(0, defaultMessage(0))
  }

  // Access token hết hạn -> thử refresh 1 lần (bỏ qua các endpoint auth, trừ /auth/me)
  const canRefresh = !path.startsWith('/auth/') || path.startsWith('/auth/me')
  if (res.status === 401 && canRefresh && !retried) {
    if (await refreshOnce()) return request<T>(method, path, body, headers, true)
  }

  const data = await parseBody(res)

  // Máy chủ bảo trì: báo cho App hiển thị trang bảo trì (kèm Retry-After nếu có).
  // 503 kèm lỗi JSON của API (GHN, VNPay... tạm lỗi) là lỗi nghiệp vụ của riêng thao tác đó, để trang tự báo lỗi.
  if (res.status === 503 && isMaintenance(res, data)) {
    const retry = Number(res.headers.get('Retry-After'))
    window.dispatchEvent(new CustomEvent(MAINTENANCE_EVENT, { detail: { retryAfterSeconds: Number.isFinite(retry) && retry > 0 ? retry : null } }))
  }
  if (!res.ok) throw new ApiError(res.status, messageFrom(data) ?? defaultMessage(res.status), codeFrom(data), detailsFrom(data))
  return data as T
}
