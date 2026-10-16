# Ảnh sản phẩm giỏ hàng

Dán ảnh .jpg, .png hoặc .webp vào thư mục này, ví dụ patek-5270p.jpg.
Sau đó sửa src/utils/cartImages.ts:

'PRD-5270P-01': '/images/cart/patek-5270p.jpg'

Không thêm public/ vào URL. Mock API dùng bản đồ này cho image_url, các thẻ gợi ý cũng dùng cùng đường dẫn.
Ảnh SVG mặc định vẫn nằm ở public/cart-watch.svg và public/cart-ring.svg; đây là minh họa, không phải ảnh thật của sản phẩm.
