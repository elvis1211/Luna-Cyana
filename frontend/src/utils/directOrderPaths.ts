// Đường dẫn trang đơn Mua trên sàn (tách khỏi file trang để giữ fast refresh)
export const buyerDirectOrderHref = (orderId: string) => `/buyer/don-mua-tren-san/${encodeURIComponent(orderId)}`
export const sellerDirectOrderHref = (orderId: string) => `/seller/don-mua-tren-san/${encodeURIComponent(orderId)}`
export const BUYER_DIRECT_CART_PATH = '/buyer/gio-hang'
