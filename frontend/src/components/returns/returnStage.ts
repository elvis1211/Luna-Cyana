/** Giai đoạn trả hàng của một đơn, dùng chung cho trang Doanh thu và Chi tiết đơn */
export interface ReturnProgress {
  status: string
  accepted_at?: string | null
  shipped_back_at?: string | null
  received_at?: string | null
  condition_ok?: boolean | null
  refunded_at?: string | null
}

export type ReturnTone = 'ok' | 'warn' | 'cyan' | 'mute' | 'alert'

export function returnStage(r: ReturnProgress, role: 'BUYER' | 'SELLER'): { label: string; tone: ReturnTone; note: string } {
  const seller = role === 'SELLER'
  if (r.status === 'REFUNDED') {
    return { label: 'Đã hoàn tiền', tone: 'mute', note: seller ? 'Người mua đã được hoàn tiền, khoản này không về ví bạn.' : 'Tiền đã được hoàn vào Ví Luna Cyana của bạn.' }
  }
  if (r.status === 'NEW') {
    return { label: 'Chờ CSKH duyệt trả hàng', tone: 'warn', note: seller ? 'Người mua yêu cầu trả hàng. Tiền của đơn tạm giữ cho tới khi CSKH quyết định.' : 'CSKH đang xem xét yêu cầu trả hàng của bạn.' }
  }
  if (r.received_at && r.condition_ok === false) {
    return { label: 'Hàng trả sai lệch · chờ CSKH', tone: 'alert', note: seller ? 'Bạn đã báo hàng trả về không đúng. CSKH sẽ xem lại trước khi quyết định hoàn tiền.' : 'Người bán báo hàng trả về không đúng, CSKH đang xem lại.' }
  }
  if (r.received_at) {
    return { label: 'Đã nhận hàng trả · chờ hoàn tiền', tone: 'cyan', note: seller ? 'Bạn đã xác nhận nhận hàng trả. Bộ phận Tài chính sẽ hoàn tiền cho người mua, khoản này không về ví bạn.' : 'Người bán đã nhận hàng trả. Tài chính đang hoàn tiền cho bạn.' }
  }
  if (r.shipped_back_at) {
    return { label: 'Hàng trả đang về', tone: 'cyan', note: seller ? 'Người mua đã giao hàng trả cho GHN. Khi nhận được, hãy xác nhận ở mục Trả hàng.' : 'Hàng trả đang được GHN chuyển về.' }
  }
  return { label: 'Chờ người mua gửi trả', tone: 'warn', note: seller ? 'CSKH đã chấp thuận trả hàng, đang chờ người mua giao hàng cho GHN. Tiền của đơn tạm giữ.' : 'Yêu cầu đã được chấp thuận, hãy đóng gói và giao hàng cho GHN.' }
}
