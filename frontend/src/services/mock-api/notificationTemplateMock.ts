// Mock API — Mẫu email & thông báo. Xuất bản tăng phiên bản và ghi audit; gửi thử trả về địa chỉ của Admin demo.
import { ApiError } from '../apiError'
import type { NotificationTemplate, TemplateList, TemplateUpdate, TemplateVariable, TestSendResult } from '../../types/notificationTemplate'
import { checkTemplate } from '../../utils/templateMarkdown'
import { recordAudit } from './adminStaffMock'
import { mockDelay } from './mockUtils'

const ADMIN = { user_id: 'USR-4', user_name: 'admin_demo' }
const ago = (days: number, hours = 0) => new Date(Date.now() - days * 86_400_000 - hours * 3_600_000).toISOString()

const v = (name: string, label: string, sample: string, required = false): TemplateVariable => ({ name, label, sample, required })
const USER = v('user_name', 'Tên khách hàng', 'Nguyễn Hoàng Nam', true)
const LOT = v('lot_name', 'Tên lô hiện vật', 'Bình gốm hoa lam thời Lê sơ', true)

const SECURITY = '> **Lưu ý bảo mật:** BLUEMOON không bao giờ yêu cầu mã OTP hay thông tin thẻ qua điện thoại hoặc email. Chỉ thao tác trên trang của sàn.'
const nb = (s: string) => s.replace(/ đ$/, '\u00a0đ')

const templates: NotificationTemplate[] = [
  {
    key: 'OTP_VERIFY',
    name: 'Mã xác thực',
    trigger: 'Đăng ký, đăng nhập thiết bị lạ hoặc đổi mật khẩu',
    audience: 'USER',
    channels: ['EMAIL', 'SMS'],
    variables: [USER, v('otp_code', 'Mã OTP', '849206', true), v('expires_minutes', 'Hiệu lực (phút)', '5', true)],
    email: {
      subject: 'Mã xác thực BLUEMOON của bạn',
      body: `Xin chào {{user_name}},\n\nDùng mã dưới đây để hoàn tất xác thực tài khoản:\n\n!! {{otp_code}}\n\nMã có hiệu lực trong **{{expires_minutes}} phút** và chỉ dùng được một lần. Nếu bạn không yêu cầu mã này, hãy bỏ qua email và đổi mật khẩu.\n\n${SECURITY}`,
      cta_label: '',
    },
    short_text: 'BLUEMOON: Ma xac thuc cua ban la {{otp_code}}, hieu luc {{expires_minutes}} phut. Khong chia se ma nay cho bat ky ai.',
    version: '2.1',
    updated_at: ago(215),
    updated_by: 'Demo Admin',
  },
  {
    key: 'ORDER_CONFIRMED',
    name: 'Xác nhận thanh toán',
    trigger: 'Đơn hàng được cổng thanh toán xác nhận thành công',
    audience: 'BUYER',
    channels: ['EMAIL'],
    variables: [
      USER,
      LOT,
      v('order_code', 'Mã đơn hàng', 'ORD-2026-8812', true),
      v('paid_at', 'Thời điểm thanh toán', '17:12 · 24/02/2026 (GMT+7)'),
      v('payment_method', 'Phương thức', 'VNPAY'),
      v('total_vnd', 'Tổng thanh toán', nb('11.250.000 đ'), true),
    ],
    email: {
      subject: 'Cảm ơn bạn đã giao dịch – đơn {{order_code}} đã được xác nhận',
      body: 'Kính gửi {{user_name}},\n\nBLUEMOON đã nhận đủ thanh toán cho đơn hàng của bạn.\n\n- Mã đơn hàng: {{order_code}}\n- Hiện vật: {{lot_name}}\n- Thời điểm thanh toán: {{paid_at}}\n- Phương thức: {{payment_method}}\n- Tổng thanh toán: **{{total_vnd}}**\n\nChúng tôi sẽ thông báo ngay khi hiện vật được bàn giao cho đơn vị vận chuyển GHN.',
      cta_label: 'Xem đơn hàng',
    },
    short_text: null,
    version: '1.5',
    updated_at: ago(213),
    updated_by: 'Demo Admin',
  },
  {
    key: 'STAFF_NEW_ORDER',
    name: 'Đơn mới chờ xử lý',
    trigger: 'Đơn đã thanh toán cần nhóm Kho & Vận hành đóng gói, bàn giao',
    audience: 'STAFF',
    channels: ['EMAIL'],
    variables: [
      v('staff_name', 'Tên nhân viên', 'Hoàng Nam', true),
      v('order_code', 'Mã đơn hàng', 'ORD-2026-8812', true),
      LOT,
      v('handle_within', 'Thời hạn xử lý', '30 phút'),
      v('insured_vnd', 'Giá trị bảo hiểm', nb('12.500.000 đ')),
    ],
    email: {
      subject: 'Đơn {{order_code}} đang chờ đóng gói và bàn giao',
      body: 'Chào {{staff_name}},\n\nĐơn {{order_code}} vừa được thanh toán và đang chờ xử lý trong ca trực.\n\n!! Còn {{handle_within}}\n\n- Hiện vật: {{lot_name}}\n- Giá trị bảo hiểm: {{insured_vnd}}\n\nQuay video khi đóng gói và niêm phong trước khi bàn giao cho bưu tá.',
      cta_label: 'Mở hàng đợi xuất kho',
    },
    short_text: null,
    version: '1.1',
    updated_at: ago(217),
    updated_by: 'Trần Thu Trang',
  },
  {
    key: 'OUTBID',
    name: 'Bị vượt giá',
    trigger: 'Có người đặt giá cao hơn bạn',
    audience: 'BUYER',
    channels: ['PUSH', 'EMAIL'],
    variables: [
      USER,
      LOT,
      v('your_bid_vnd', 'Giá bạn đã đặt', nb('11.500.000 đ'), true),
      v('new_price_vnd', 'Giá dẫn đầu mới', nb('12.000.000 đ'), true),
      v('min_next_vnd', 'Giá tối thiểu kế tiếp', nb('12.600.000 đ')),
      v('ends_at', 'Kết thúc lúc', '16:45 · 24/02/2026 (GMT+7)'),
    ],
    email: {
      subject: 'Giá đặt của bạn cho lô {{lot_name}} vừa bị vượt qua',
      body: 'Kính gửi {{user_name}},\n\nĐã có người đặt giá cao hơn bạn.\n\n- Hiện vật: {{lot_name}}\n- Giá bạn đã đặt: {{your_bid_vnd}}\n- Giá dẫn đầu hiện tại: **{{new_price_vnd}}**\n- Giá tối thiểu kế tiếp: {{min_next_vnd}}\n- Phiên kết thúc: {{ends_at}}\n\nĐặt giá trong 5 phút cuối sẽ gia hạn phiên thêm 5 phút.',
      cta_label: 'Đặt giá ngay',
    },
    short_text: 'Bạn vừa bị vượt giá ở {{lot_name}}. Giá dẫn đầu: {{new_price_vnd}}.',
    version: '1.3',
    updated_at: ago(212),
    updated_by: 'Demo Admin',
  },
  {
    key: 'AUCTION_WIN',
    name: 'Xác nhận thắng đấu giá',
    trigger: 'Phiên đấu giá kết thúc, xác định người thắng',
    audience: 'BUYER',
    channels: ['EMAIL', 'PUSH'],
    variables: [
      USER,
      LOT,
      v('ended_at', 'Thời điểm kết thúc phiên', '16:45 · 24/02/2026 (GMT+7)'),
      v('hammer_price_vnd', 'Giá gõ búa', nb('12.500.000 đ'), true),
      v('deposit_deducted_vnd', 'Cọc đã trừ', nb('1.250.000 đ')),
      v('amount_due_vnd', 'Số tiền còn lại', nb('11.250.000 đ'), true),
      v('payment_deadline', 'Hạn thanh toán', '16:45 · 25/02/2026 (GMT+7)', true),
    ],
    email: {
      subject: 'Chúc mừng bạn đã trúng đấu giá lô {{lot_name}}',
      body: `Kính gửi {{user_name}},\n\nPhiên đấu giá đã khép lại với lượt trả giá cao nhất thuộc về bạn. Thông tin giao dịch:\n\n- Hiện vật: {{lot_name}}\n- Thời điểm kết thúc phiên: {{ended_at}}\n- Giá gõ búa: {{hammer_price_vnd}}\n- Tiền cọc đã trừ: {{deposit_deducted_vnd}}\n- Số tiền cần thanh toán: **{{amount_due_vnd}}**\n\nVui lòng hoàn tất thanh toán trước **{{payment_deadline}}**. Quá hạn, tiền cọc sẽ không được hoàn lại và lô được chuyển cho người trả giá kế tiếp.\n\n${SECURITY}`,
      cta_label: 'Thanh toán đơn hàng',
    },
    short_text: 'Chúc mừng! Bạn đã thắng {{lot_name}} với giá {{hammer_price_vnd}}. Thanh toán trước {{payment_deadline}}.',
    version: '3.2',
    updated_at: ago(211, 4),
    updated_by: 'Demo Admin',
  },
  {
    key: 'PAYMENT_REMINDER',
    name: 'Nhắc hạn thanh toán',
    trigger: 'Trước hạn thanh toán lô đã thắng 12 giờ và 1 giờ',
    audience: 'BUYER',
    channels: ['EMAIL', 'SMS'],
    variables: [
      USER,
      LOT,
      v('time_left', 'Thời gian còn lại', '12 giờ', true),
      v('amount_due_vnd', 'Số tiền còn lại', nb('11.250.000 đ'), true),
      v('deposit_vnd', 'Tiền cọc', nb('1.250.000 đ')),
      v('payment_deadline', 'Hạn thanh toán', '16:45 · 25/02/2026 (GMT+7)', true),
    ],
    email: {
      subject: 'Còn {{time_left}} để thanh toán lô {{lot_name}}',
      body: 'Kính gửi {{user_name}},\n\nĐơn hàng lô {{lot_name}} sắp hết hạn thanh toán.\n\n!! Còn {{time_left}}\n\n- Số tiền cần thanh toán: **{{amount_due_vnd}}**\n- Hạn chót: {{payment_deadline}}\n\n!> Quá hạn, tiền cọc {{deposit_vnd}} sẽ bị tịch thu và lô được chuyển cho người trả giá kế tiếp.',
      cta_label: 'Thanh toán ngay',
    },
    short_text: 'BLUEMOON: Con {{time_left}} de thanh toan {{amount_due_vnd}} cho lo da thang. Han: {{payment_deadline}}.',
    version: '1.4',
    updated_at: ago(216),
    updated_by: 'Demo Admin',
  },
  {
    key: 'DEPOSIT_FORFEITED',
    name: 'Giao dịch không hoàn tất',
    trigger: 'Người thắng không thanh toán đúng hạn',
    audience: 'BUYER',
    channels: ['EMAIL', 'SMS'],
    variables: [USER, LOT, v('deposit_vnd', 'Tiền cọc', nb('1.250.000 đ'), true), v('payment_deadline', 'Hạn thanh toán', '16:45 · 25/02/2026 (GMT+7)')],
    email: {
      subject: 'Giao dịch lô {{lot_name}} không hoàn tất',
      body: 'Kính gửi {{user_name}},\n\nĐơn hàng lô {{lot_name}} đã quá hạn thanh toán lúc {{payment_deadline}}.\n\n- Hiện vật: {{lot_name}}\n- Tiền cọc bị tịch thu: **{{deposit_vnd}}**\n\n!> Theo quy chế, tiền cọc không được hoàn lại và quyền mua đã chuyển cho người trả giá kế tiếp.\n\nNếu bạn đã thanh toán nhưng gặp lỗi cổng thanh toán, hãy liên hệ bộ phận Chăm sóc khách hàng để được xác minh.',
      cta_label: 'Xem quy chế đấu giá',
    },
    short_text: 'BLUEMOON: Lo {{lot_name}} qua han thanh toan, tien coc {{deposit_vnd}} khong duoc hoan lai.',
    version: '1.2',
    updated_at: ago(220),
    updated_by: 'Phạm Minh Quân',
  },
  {
    key: 'RETURN_APPROVED',
    name: 'Đổi trả được chấp thuận',
    trigger: 'CSKH chấp thuận yêu cầu trả hàng',
    audience: 'BUYER',
    channels: ['EMAIL'],
    variables: [
      USER,
      LOT,
      v('tracking_code', 'Mã vận đơn hoàn', 'GHN026094RT', true),
      v('return_deadline', 'Hạn gửi hàng', '18/03/2026', true),
      v('refund_vnd', 'Số tiền hoàn dự kiến', nb('12.500.000 đ'), true),
    ],
    email: {
      subject: 'Yêu cầu trả hàng lô {{lot_name}} đã được chấp thuận',
      body: 'Kính gửi {{user_name}},\n\nBộ phận Chăm sóc khách hàng đã chấp thuận yêu cầu trả hàng của bạn.\n\n- Hiện vật: {{lot_name}}\n- Mã vận đơn hoàn (GHN): {{tracking_code}}\n- Gửi hàng trước: {{return_deadline}}\n- Số tiền hoàn dự kiến: **{{refund_vnd}}**\n\nVui lòng đóng gói kèm hộp gốc, giữ nguyên tem niêm phong và quay video khi đóng gói. Tiền được hoàn vào ví sau khi kho nhận và giám định hiện vật khớp với khiếu nại.',
      cta_label: 'Xem hướng dẫn gửi trả',
    },
    short_text: null,
    version: '1.0',
    updated_at: ago(30),
    updated_by: 'Minh Trang',
  },
  {
    key: 'PAYOUT_RELEASED',
    name: 'Xác nhận giải ngân',
    trigger: 'Tài chính giải ngân tiền bán cho người bán',
    audience: 'SELLER',
    channels: ['EMAIL'],
    variables: [
      v('seller_name', 'Tên người bán', 'Trần Vĩnh Hưng', true),
      LOT,
      v('gross_vnd', 'Giá bán', nb('12.500.000 đ'), true),
      v('fee_vnd', 'Phí và hoa hồng', nb('1.003.000 đ'), true),
      v('net_vnd', 'Số tiền thực nhận', nb('11.497.000 đ'), true),
      v('bank_account', 'Tài khoản nhận', 'TPBank •••• 9284', true),
      v('released_at', 'Thời điểm giải ngân', '10:20 · 04/03/2026 (GMT+7)'),
    ],
    email: {
      subject: 'Đã giải ngân tiền bán lô {{lot_name}}',
      body: 'Kính gửi {{seller_name}},\n\nĐơn hàng đã hoàn tất và BLUEMOON đã chuyển tiền bán hiện vật cho bạn.\n\n- Hiện vật: {{lot_name}}\n- Giá bán: {{gross_vnd}}\n- Phí và hoa hồng: −{{fee_vnd}}\n- Số tiền thực nhận: **{{net_vnd}}**\n- Tài khoản nhận: {{bank_account}}\n- Thời điểm giải ngân: {{released_at}}\n\nTiền thường về tài khoản trong 1–2 ngày làm việc tuỳ ngân hàng.',
      cta_label: 'Xem chi tiết giải ngân',
    },
    short_text: null,
    version: '1.0',
    updated_at: ago(25),
    updated_by: 'Mai Linh',
  },
  {
    key: 'AUCTION_STARTING',
    name: 'Phiên sắp bắt đầu',
    trigger: 'Còn 15 phút trước giờ mở phiên đã theo dõi',
    audience: 'BUYER',
    channels: ['PUSH'],
    variables: [LOT, v('start_time', 'Giờ mở phiên', '20:00 hôm nay', true)],
    email: null,
    short_text: 'Phiên {{lot_name}} mở lúc {{start_time}}. Vào phòng đấu giá ngay!',
    version: '1.0',
    updated_at: ago(218),
    updated_by: 'Demo Admin',
  },
]

function bump(version: string) {
  const [major, minor] = version.split('.').map(Number)
  return `${major}.${(minor || 0) + 1}`
}

function validate(t: NotificationTemplate, update: Omit<TemplateUpdate, 'reason'>) {
  if (t.channels.includes('EMAIL') && (!update.email?.subject.trim() || !update.email.body.trim())) throw new ApiError(400, 'Tiêu đề và nội dung email không được trống')
  if ((t.channels.includes('SMS') || t.channels.includes('PUSH')) && !update.short_text?.trim()) throw new ApiError(400, 'Nội dung SMS / Push không được trống')
  const c = checkTemplate(t, update.email, update.short_text)
  if (c.brands.length) throw new ApiError(400, `Nội dung chứa tên thương hiệu khác: ${c.brands.join(', ')}`)
  if (c.unknownVars.length) throw new ApiError(400, `Biến không tồn tại: ${c.unknownVars.join(', ')}`)
}

export async function listTemplates(): Promise<TemplateList> {
  await mockDelay()
  return { templates: structuredClone(templates) }
}

export async function publishTemplate(key: string, update: TemplateUpdate): Promise<NotificationTemplate> {
  await mockDelay()
  const t = templates.find((x) => x.key === key)
  if (!t) throw new ApiError(404, 'Không tìm thấy mẫu thông báo')
  if (update.reason.trim().length < 10) throw new ApiError(400, 'Lý do cập nhật tối thiểu 10 ký tự')
  validate(t, update)
  const before = t.version
  Object.assign(t, { email: update.email, short_text: update.short_text, version: bump(t.version), updated_at: new Date().toISOString(), updated_by: 'Demo Admin' })
  recordAudit(ADMIN, 'NOTIFICATION_TEMPLATE_UPDATED', 'TEMPLATE', key, update.reason.trim(), { version: before }, { version: t.version, title: t.name })
  return structuredClone(t)
}

export async function sendTestTemplate(key: string, draft: Omit<TemplateUpdate, 'reason'>): Promise<TestSendResult> {
  await mockDelay()
  const t = templates.find((x) => x.key === key)
  if (!t) throw new ApiError(404, 'Không tìm thấy mẫu thông báo')
  validate(t, draft)
  const to: string[] = []
  if (t.channels.includes('EMAIL')) to.push('admin@gmail.com')
  if (t.channels.includes('SMS')) to.push('SMS tới 090****321')
  if (t.channels.includes('PUSH')) to.push('Push tới thiết bị của bạn')
  return { sent_to: to }
}
