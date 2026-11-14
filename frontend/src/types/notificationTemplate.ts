// Mẫu email / SMS / Push gửi tự động theo sự kiện. API dưới đây là đề xuất, chưa có trong API_LIST v0.6.

export type TemplateChannel = 'EMAIL' | 'SMS' | 'PUSH'

export interface TemplateVariable {
  name: string
  label: string
  /** Giá trị mẫu dùng cho xem trước và email thử */
  sample: string
  required: boolean
}

export interface EmailContent {
  subject: string
  /** Markdown rút gọn: **đậm**, *nghiêng*, [liên kết](https://…), danh sách "- ", trích dẫn "> ", "---" */
  body: string
  /** Nhãn nút hành động; rỗng = không có nút */
  cta_label: string
}

export interface NotificationTemplate {
  key: string
  name: string
  /** Sự kiện kích hoạt, mô tả cho Admin */
  trigger: string
  audience: 'BUYER' | 'SELLER' | 'STAFF' | 'USER'
  channels: TemplateChannel[]
  variables: TemplateVariable[]
  email: EmailContent | null
  /** Nội dung ngắn cho SMS / Push */
  short_text: string | null
  version: string
  updated_at: string
  updated_by: string
}

export interface TemplateList {
  templates: NotificationTemplate[]
}

export interface TemplateUpdate {
  email: EmailContent | null
  short_text: string | null
  /** Lý do cập nhật, lưu vào nhật ký audit */
  reason: string
}

export interface TestSendResult {
  sent_to: string[]
}
