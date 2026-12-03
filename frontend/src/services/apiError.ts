export class ApiError extends Error {
  status: number
  /** Mã lỗi nghiệp vụ trong body chuẩn {code, message, details}, vd. BUY_NOW_CONFIRM_REQUIRED */
  code: string | null
  /** Dữ liệu kèm mã lỗi (details), vd. PENDING_VNPAY_HOLD: { order_id, checkout_id, hold_expires_at } */
  details: Record<string, unknown> | null

  constructor(status: number, message: string, code: string | null = null, details: Record<string, unknown> | null = null) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.code = code
    this.details = details
  }
}

export const DEFAULT_MESSAGES: Record<number, string> = {
  0: 'Không kết nối được máy chủ. Vui lòng thử lại.',
  400: 'Dữ liệu không hợp lệ.',
  401: 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.',
  403: 'Bạn không có quyền thực hiện thao tác này.',
  404: 'Không tìm thấy.',
  409: 'Yêu cầu xung đột với dữ liệu hiện có.',
  429: 'Thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại.',
  500: 'Máy chủ gặp lỗi.',
}

export function defaultMessage(status: number): string {
  return DEFAULT_MESSAGES[status] ?? 'Đã có lỗi xảy ra. Vui lòng thử lại.'
}

/** Mã lỗi nghiệp vụ v0.8 hiện câu tiếng Việt thay cho câu tiếng Anh của backend */
export const CODE_MESSAGES: Record<string, string> = {
  REPUTATION_RESTRICTED: 'Điểm uy tín của bạn đang ở mức hạn chế (dưới 50) nên chưa dùng được chức năng này. Xem chi tiết ở trang Điểm uy tín.',
  TASK_LIMIT_REACHED: 'Bạn đang giữ đủ 5 task. Hoàn thành hoặc trả bớt một task trước khi nhận thêm.',
}

/** Câu tiếng Anh cố định của backend (không có mã lỗi riêng) đổi sang tiếng Việt */
const TEXT_MESSAGES: Record<string, string> = {
  'Queue is empty': 'Hàng đợi đang trống, chưa có việc mới để nhận.',
  'Return is not on its way to the seller': 'Đơn trả hàng chưa được giao cho GHN nên chưa xác nhận đã nhận được.',
  'Return is not handed over to the carrier': 'Đơn trả hàng chưa bàn giao cho GHN.',
  'Seller has no delivery address for the return': 'Người bán chưa có địa chỉ nhận hàng nên chưa tạo được vận đơn trả. Liên hệ người bán bổ sung địa chỉ.',
  'The returned item has no warehouse stock record': 'Không tìm thấy bản ghi tồn kho của hiện vật nên chưa tạo được vận đơn trả.',
  'Return is not pending': 'Phiếu trả hàng này đã được bàn giao.',
  'desired_reserve is required': 'Nhập giá sàn mong muốn trước khi gửi yêu cầu ký gửi.',
  'Parcel is heavier than the slot weight limit': 'Kiện nặng hơn sức chịu tải của ô này. Đồ nặng phải để ở tầng thấp hơn.',
  'Warehouse slot is already occupied': 'Ô này đã đủ số kiện tối đa. Hãy chọn ô khác.',
  'Slot load would exceed its weight limit': 'Thêm kiện này thì pallet vượt sức chịu tải. Hãy chọn pallet khác.',
  'Unknown warehouse slot': 'Không có ô này trong sơ đồ kho.',
  'Parcel is not in the warehouse': 'Kiện này không còn nằm trong kho.',
  'Duplicate image: a product cannot have the same photo twice': 'Có ảnh bị trùng: mỗi sản phẩm không được đăng cùng một ảnh hai lần. Hãy bỏ ảnh trùng rồi thử lại.',
  'Not enough stock for this product': 'Sản phẩm không còn đủ hàng cho số lượng bạn chọn.',
  'This product has no packed parcel measurements yet': 'Người bán chưa cập nhật số đo đóng gói của sản phẩm nên chưa tính được phí giao hàng. Vui lòng quay lại sau hoặc liên hệ người bán.',
  'Insufficient wallet balance': 'Số dư Ví Luna Cyana không đủ. Nạp thêm tiền vào ví hoặc chọn cách thanh toán khác.',
  'This order has already been paid': 'Đơn này đã được thanh toán nên không huỷ được.',
  'This order is not waiting for VNPay payment': 'Đơn này không còn chờ thanh toán VNPay.',
  'GHN rejected the request. Check the shop, delivery address and parcel information':
    'GHN từ chối tạo vận đơn. Kiểm tra lại địa chỉ giao và thông tin kiện hàng rồi thử lại.',
  'GHN does not deliver to this area yet. Choose another delivery address':
    'GHN chưa giao tới khu vực này. Vui lòng chọn địa chỉ nhận hàng khác.',
  'GHN did not respond. Please try again later': 'GHN chưa phản hồi. Vui lòng thử lại sau.',
  'GHTK did not respond. Please try again later': 'GHTK chưa phản hồi. Vui lòng thử lại sau.',
  'VNPay is not configured': 'Cổng VNPay chưa sẵn sàng. Vui lòng chọn Ví Luna Cyana.',
  'productBranch is required': 'Chọn thương hiệu, hoặc chọn "Khác" nếu không có trong danh sách.',
  "productBranch must be one of the category brands or 'Khác'": 'Thương hiệu phải chọn trong danh sách của danh mục hoặc chọn "Khác".',
}

const GHN_REJECTED = 'GHN rejected the request:'
const OUT_OF_STOCK = 'Not enough stock for this product:'

/** Lấy câu thông báo hiển thị cho người dùng từ một lỗi bất kỳ. */
export function getErrorMessage(err: unknown): string {
  if (err instanceof ApiError) {
    const known = (err.code && CODE_MESSAGES[err.code]) || TEXT_MESSAGES[err.message]
    if (known) return known
    // Backend kèm lý do gốc của GHN (thường đã là tiếng Việt): "GHN rejected the request: <lý do>"
    if (err.message.startsWith(GHN_REJECTED)) return `GHN từ chối: ${err.message.slice(GHN_REJECTED.length).trim()}`
    // Hết hàng khi đặt từ giỏ: "Not enough stock for this product: <tên sản phẩm>"
    if (err.message.startsWith(OUT_OF_STOCK)) return `Không còn đủ hàng: ${err.message.slice(OUT_OF_STOCK.length).trim()}`
    return err.message
  }
  return 'Đã có lỗi xảy ra. Vui lòng thử lại.'
}
