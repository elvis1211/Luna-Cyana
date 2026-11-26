// Đường dẫn văn bản pháp lý; mọi liên kết tới đây trong ứng dụng mở ở tab mới (NEW_TAB)
export const LEGAL_PATHS = {
  terms: '/dieu-khoan-su-dung',
  privacy: '/chinh-sach-bao-mat',
} as const

/** Thuộc tính cho thẻ <a>/<Link> mở trang ở tab mới an toàn */
export const NEW_TAB = { target: '_blank', rel: 'noopener noreferrer' } as const
