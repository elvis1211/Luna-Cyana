// Mock API — Nhật ký webhook / IPN trong 24 giờ gần nhất, có phát lại sự kiện lỗi.
import { ApiError } from '../apiError'
import type { WebhookEvent, WebhookList, WebhookParams, WebhookResult, WebhookSource, WebhookSummary } from '../../types/webhook'
import { mockDelay } from './mockUtils'

const PRODUCTS = ['Patek Philippe 6300G', 'Leica M6 TTL', 'Tranh sơn mài Tây Hồ', 'Rolex Daytona 116500LN', 'Bình gốm Chu Đậu', 'Hermès Kelly 28']
const PLACES = ['Kho Bảo Mật Sài Gòn', 'Kho Hà Nội', 'Hub GHN Tân Bình', 'Hub GHN Cầu Giấy']
const IPS: Record<WebhookSource, string[]> = { VNPAY: ['103.20.144.68', '113.160.92.202'], GHN: ['42.117.4.91', '42.117.4.92'] }

const pad = (n: number, w = 2) => String(n).padStart(w, '0')
const vnpDate = (d: Date) => `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}`
/** Băm giả lập đủ dài để trông như SHA-512 hex */
const fakeHash = (seed: number) => Array.from({ length: 128 }, (_, i) => '0123456789abcdef'[(seed * 31 + i * 17 + ((seed * i) % 13)) % 16]).join('')

function build(i: number, now: number): WebhookEvent {
  const source: WebhookSource = i % 5 === 1 || i % 5 === 3 ? 'GHN' : 'VNPAY'
  const at = new Date(now - (i * 11 + (i % 4) * 3) * 60_000 - (i % 60) * 1000)
  const product = PRODUCTS[i % PRODUCTS.length]
  let result: WebhookResult = 'SUCCESS'
  if (i % 17 === 0) result = 'FAILED'
  else if (i % 29 === 0) result = 'REJECTED'
  else if (i % 7 === 0) result = 'DUPLICATE'
  const signatureValid = !(result === 'REJECTED' && i % 2 === 0)

  if (source === 'VNPAY') {
    const topup = i % 6 === 2
    const amount = (topup ? 5_000_000 : 1_500_000 * ((i % 9) + 1)) * 100
    const ref = `ORD-2026-${pad(9942 - i, 4)}`
    const txnNo = String(14298124 - i * 37)
    const payload = {
      vnp_Amount: String(amount),
      vnp_BankCode: i % 3 ? 'NCB' : 'VCB',
      vnp_BankTranNo: `VNP${txnNo}`,
      vnp_CardType: 'ATM',
      vnp_OrderInfo: topup ? 'Nap tien vi BLUEMOON' : `Thanh toan coc dau gia ${product}`,
      vnp_PayDate: vnpDate(at),
      vnp_ResponseCode: '00',
      vnp_TmnCode: 'BLUEMOON_PROD',
      vnp_TransactionNo: txnNo,
      vnp_TxnRef: ref,
      vnp_SecureHash: fakeHash(i),
    }
    const failedLog = `HTTP 504 Gateway Timeout: DB connection pool exhausted lúc ${pad(at.getHours())}:${pad(at.getMinutes())}:${pad((at.getSeconds() + 2) % 60)} GMT+7. Worker không ghi được giao dịch ký quỹ sau 3000ms; khoá phân tán đã được giải phóng an toàn.`
    return {
      event_id: `WH-${pad(1000 - i, 4)}`,
      source,
      event_type: topup ? 'IPN_TOPUP_SUCCESS' : 'IPN_PAYMENT_SUCCESS',
      description:
        result === 'DUPLICATE' ? 'Trùng tin IPN gửi lại từ cổng VNPAY' : topup ? 'Nạp tiền vào ví người mua' : `Thanh toán cọc phiên ${product}`,
      reference: ref,
      received_at: at.toISOString(),
      http_method: 'GET',
      endpoint: topup ? '/wallet/topup/callback/VNPAY' : '/payments/vnpay/ipn',
      source_ip: IPS.VNPAY[i % 2],
      signature_valid: signatureValid,
      idempotency_key: `vnp_${txnNo}_${vnpDate(at).slice(0, 8)}`,
      result,
      http_status: result === 'FAILED' ? 504 : result === 'REJECTED' ? (signatureValid ? 409 : 401) : 200,
      result_note:
        result === 'FAILED' ? 'Thất bại (HTTP 504 Timeout)' : result === 'REJECTED' ? (signatureValid ? 'Từ chối (409 sai số tiền)' : 'Từ chối (401 sai chữ ký)') : result === 'DUPLICATE' ? 'Trùng lặp (idempotent)' : 'Thành công (200 OK)',
      attempts: result === 'FAILED' ? 3 : result === 'DUPLICATE' ? 0 : 1,
      max_attempts: 3,
      payload,
      response_log:
        result === 'FAILED'
          ? failedLog
          : result === 'REJECTED'
            ? signatureValid
              ? 'HTTP 409 Conflict: vnp_Amount không khớp số tiền của giao dịch. Trả RspCode=04 cho VNPAY.'
              : 'HTTP 401 Unauthorized: vnp_SecureHash không khớp HMAC-SHA512 với HashSecret. Trả RspCode=97 cho VNPAY.'
            : result === 'DUPLICATE'
              ? 'HTTP 200: Giao dịch đã được xác nhận trước đó. Trả RspCode=02, không cộng tiền lần hai.'
              : 'HTTP 200: Đã ghi nhận thanh toán. Trả RspCode=00.',
    }
  }

  const status = ['picked', 'delivering', 'delivered', 'return', 'cancel'][i % 5]
  const code = `GHN-VN-${8812301 - i * 21}`
  const label: Record<string, string> = {
    picked: `Đã lấy hàng từ ${PLACES[i % 2]}`,
    delivering: `Đang giao ${product}`,
    delivered: `Giao thành công ${product}`,
    return: `Hoàn hàng về ${PLACES[i % 2]}`,
    cancel: 'Đơn vận chuyển bị huỷ',
  }
  return {
    event_id: `WH-${pad(1000 - i, 4)}`,
    source,
    event_type: status,
    description: result === 'DUPLICATE' ? 'Trùng callback GHN gửi lại' : label[status],
    reference: code,
    received_at: at.toISOString(),
    http_method: 'POST',
    endpoint: '/shipping/callback/GHN',
    source_ip: IPS.GHN[i % 2],
    signature_valid: signatureValid,
    idempotency_key: `ghn_${code}_${status}`,
    result,
    http_status: result === 'FAILED' ? 503 : result === 'REJECTED' ? 401 : 200,
    result_note:
      result === 'FAILED' ? 'Thất bại (HTTP 503)' : result === 'REJECTED' ? 'Từ chối (401 sai chữ ký)' : result === 'DUPLICATE' ? 'Trùng lặp (idempotent)' : 'Thành công (200 OK)',
    attempts: result === 'FAILED' ? 3 : result === 'DUPLICATE' ? 0 : 1,
    max_attempts: 3,
    payload: {
      Type: 'switch_status',
      OrderCode: code,
      ClientOrderCode: `ORD-2026-${pad(9900 - i, 4)}`,
      Status: status,
      Warehouse: PLACES[(i + 1) % PLACES.length],
      Time: at.toISOString(),
      CODAmount: 0,
      Fee: { MainService: 32000 + (i % 5) * 1500, Insurance: 15000 },
    },
    response_log:
      result === 'FAILED'
        ? 'HTTP 503 Service Unavailable: không cập nhật được trạng thái vận đơn do hàng đợi xử lý quá tải. Đã thử lại 3/3 lần.'
        : result === 'REJECTED'
          ? 'HTTP 401 Unauthorized: Token callback không khớp cấu hình GHN.'
          : result === 'DUPLICATE'
            ? 'HTTP 200: Trạng thái này đã được ghi nhận, bỏ qua.'
            : 'HTTP 200: Đã cập nhật trạng thái vận đơn.',
  }
}

const NOW = Date.now()
const events: WebhookEvent[] = Array.from({ length: 140 }, (_, i) => build(i, NOW))

const vnDay = (iso: string) => new Date(iso).toLocaleDateString('sv-SE', { timeZone: 'Asia/Ho_Chi_Minh' })

export async function getWebhookSummary(): Promise<WebhookSummary> {
  await mockDelay()
  const day = events.filter((e) => Date.parse(e.received_at) >= Date.now() - 24 * 3600_000)
  const verified = day.filter((e) => e.signature_valid).length
  const failed = day.filter((e) => e.result === 'FAILED')
  return {
    total_24h: day.length,
    change_rate: 0.124,
    peak_per_minute: 12,
    peak_at: new Date(NOW - 5 * 3600_000).toISOString(),
    verified_rate: day.length ? verified / day.length : 1,
    verified_count: verified,
    signature_mismatch: day.length - verified,
    failed: failed.length,
    failed_by_source: { VNPAY: failed.filter((e) => e.source === 'VNPAY').length, GHN: failed.filter((e) => e.source === 'GHN').length },
    deduped: day.filter((e) => e.result === 'DUPLICATE').length,
  }
}

export async function listWebhookEvents(params: WebhookParams = {}): Promise<WebhookList> {
  await mockDelay()
  const kw = params.keyword?.trim().toLowerCase()
  const base = events.filter(
    (e) =>
      (!params.date || vnDay(e.received_at) === params.date) &&
      (!kw || e.reference.toLowerCase().includes(kw) || e.idempotency_key.toLowerCase().includes(kw) || e.event_type.toLowerCase().includes(kw)),
  )
  const rows = base.filter((e) => (!params.source || e.source === params.source) && (!params.result || e.result === params.result))
  const size = params.size ?? 25
  const total_pages = Math.max(1, Math.ceil(rows.length / size))
  const page = Math.min(Math.max(1, params.page ?? 1), total_pages)
  return {
    data: structuredClone(rows.slice((page - 1) * size, page * size)),
    pagination: { page, size, total_items: rows.length, total_pages },
    counts: {
      all: base.length,
      failed: base.filter((e) => e.result === 'FAILED').length,
      vnpay: base.filter((e) => e.source === 'VNPAY').length,
      ghn: base.filter((e) => e.source === 'GHN').length,
    },
  }
}

export async function replayWebhookEvent(eventId: string): Promise<WebhookEvent> {
  await mockDelay()
  const e = events.find((x) => x.event_id === eventId)
  if (!e) throw new ApiError(404, 'Không tìm thấy sự kiện')
  if (e.result === 'REJECTED') throw new ApiError(409, 'Sự kiện sai chữ ký hoặc sai số tiền không được phát lại')
  if (e.result !== 'FAILED') throw new ApiError(409, 'Chỉ phát lại sự kiện xử lý thất bại')
  const t = new Date().toLocaleTimeString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', hour12: false })
  Object.assign(e, {
    result: 'SUCCESS',
    http_status: 200,
    result_note: 'Thành công (phát lại)',
    attempts: e.attempts + 1,
    response_log: `${e.response_log}\n\nPhát lại thủ công lúc ${t} GMT+7: HTTP 200, đã xử lý xong. Idempotency key chưa từng được ghi nhận nên không bị cộng trùng.`,
  })
  return structuredClone(e)
}
