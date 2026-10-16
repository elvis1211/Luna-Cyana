// ẢNH DÙNG CHUNG CHO MOCK API
// Đặt file ảnh tại:  frontend/public/images/product.png
// (Vite phục vụ thư mục public/ ở gốc site, nên URL là /images/product.png)
// Muốn đổi ảnh: chép đè file product.png, không cần sửa code.
export const MOCK_PRODUCT_IMAGE = `${import.meta.env.BASE_URL}images/product.png`

export const MOCK_WATCH_GALLERY_IMAGES = [
  MOCK_PRODUCT_IMAGE,
  'https://images.unsplash.com/photo-1523170335258-f5ed11844a49?auto=format&fit=crop&w=1200&q=85',
  'https://images.unsplash.com/photo-1524592094714-0f0654e20314?auto=format&fit=crop&w=1200&q=85',
  'https://images.unsplash.com/photo-1508685096489-7aacd43bd3b1?auto=format&fit=crop&w=1200&q=85',
  'https://images.unsplash.com/photo-1524805444758-089113d48a6d?auto=format&fit=crop&w=1200&q=85',
  'https://images.unsplash.com/photo-1547996160-81dfa63595aa?auto=format&fit=crop&w=1200&q=85',
]
