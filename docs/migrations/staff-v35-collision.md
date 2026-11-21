# Nâng cấp database từng chạy Staff dưới phiên bản V35

Hai nhánh từng dùng cùng số `V35`. Bản gộp giữ `V35__order_line_identity.sql`, `V36__order_line_seller_ownership.sql`, `V37__direct_sale_order.sql` và đổi tên migration Staff thành `V38__staff_operations.sql`. Nội dung và checksum của SQL Staff không đổi.

Database mới, hoặc database đã chạy V35 **order line identity**, khởi động như bình thường. Chỉ database đã chạy `V35__staff_operations.sql` mới cần bước chuẩn hoá lịch sử bên dưới.

1. Dừng backend đang nối database cần nâng cấp. Kiểm tra đúng database và sao lưu bằng công cụ PostgreSQL đang dùng. Không đặt bản dump trong repository.
2. Chạy script một lần từ thư mục gốc repository, với host/port/user/database của môi trường cần nâng cấp:

   ```powershell
   psql -h localhost -p 5432 -U postgres -d Nexus -v ON_ERROR_STOP=1 -f backend/src/main/resources/db/maintenance/resolve_staff_v35_collision.sql
   ```

   Script chỉ chuyển dòng lịch sử Staff đã thành công từ V35 sang V38, giữ checksum và dữ liệu nghiệp vụ. Nếu V38 đã thuộc migration khác hoặc V35 không đúng migration đã biết, script dừng và rollback. Chạy lại không tạo thêm dòng lịch sử. Script này nằm ngoài thư mục Flyway migration và không tự chạy khi khởi động.
3. Khởi động backend với cấu hình database và profile thông thường, bật `SPRING_FLYWAY_OUT_OF_ORDER=true` cho lần nâng cấp này. Profile dev đã bật cấu hình tương đương. Flyway sẽ kiểm tra checksum Staff tại V38 và chạy các migration đơn hàng còn thiếu ở V35–V37; không chạy lại SQL Staff.
4. Sau khi Flyway hoàn tất và backend khởi động thành công, trả cấu hình `out-of-order` về chính sách thông thường của môi trường. Không cần chỉnh dữ liệu đơn hàng hay audit log.

Không chạy `flyway repair` để bỏ qua checksum không khớp. Nếu bước kiểm tra thất bại, giữ backend dừng và kiểm tra lịch sử/version/source thay vì xoá database.
