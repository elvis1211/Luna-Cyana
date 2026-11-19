# SCRUM-544 — lọc sản phẩm theo kênh

## Danh sách Mua ngay

GET `/api/v1/product/product_list` chỉ trả sản phẩm đồng thời ACTIVE, APPROVED và DIRECT_SALE. Cùng điều kiện được dùng khi tính tổng số và lấy trang dữ liệu. Kênh NULL không được tự suy thành bán thẳng; sản phẩm DRAFT/INACTIVE không được đưa vào danh sách công khai, kể cả khi truyền tham số status.

Giữ nguyên cấu trúc response và các tham số tìm kiếm/phân trang. Không đổi API chi tiết hoặc ảnh: hàng ký gửi đã duyệt vẫn dùng được ở trang đấu giá.

## Kho riêng Seller

GET `/api/v1/product/my_products` lấy chủ sở hữu từ token:

- `sales_channel`: DIRECT_SALE hoặc CONSIGNMENT.
- `review_status`: DRAFT, PENDING_REVIEW, APPROVED hoặc REJECTED.
- `category_id`: CAT-001 hoặc số; `categoryId` cũ vẫn dùng được. Nếu cùng truyền, categoryId không rỗng được ưu tiên.
- `sortBy`: createdAt (mặc định), price hoặc quantity; `order`: asc/desc (mặc định desc).
- `page` bắt đầu 1; `size` tối đa 100. Có tổng số để client lấy tiếp các trang sau.

Không truyền bộ lọc thì vẫn thấy mọi kênh/trạng thái thuộc chính Seller, bao gồm dữ liệu cũ chưa có kênh. Tồn kho là tổng totalQuantity của các dòng inventory thuộc chính Seller; tồn kho của người khác không tham gia phép tính. Product ID là khoá phụ khi trùng giá/tồn kho, giúp phân trang ổn định.

## Kiểm thử

`ProductListSalesChannelIntegrationTest` kiểm tra ma trận kênh/trạng thái duyệt và chặn DRAFT/INACTIVE. `SellerMyProductsFilterIntegrationTest` kiểm tra kết hợp bộ lọc, quyền sở hữu, hai kho, sắp xếp và hơn 100 sản phẩm. Fixture của test danh sách công khai cũ được khai báo DIRECT_SALE rõ ràng, thay vì coi kênh NULL là bán thẳng.

Không sửa migration hoặc README. Jira: SCRUM-544, MR !98.
