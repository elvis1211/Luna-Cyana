# Kiểm thử Staff Sprint 4 (SCRUM-520)

1. Tạo database PostgreSQL riêng cho QA và đặt `DB_NAME`, `DB_HOST`, `DB_PORT`, `DB_USERNAME`, `DB_PASSWORD` theo máy. Mở PowerShell ở thư mục gốc repo và chạy backend từ thư mục `backend`.

   ```powershell
   cd backend
   $env:APP_SEED_STAFF_ENABLED = "true"
   $env:IMAGE_DIR = (New-Item -ItemType Directory -Force ./target/staff-qa-images).FullName
   mvn.cmd spring-boot:run "-Dspring-boot.run.arguments=--server.address=127.0.0.1 --app.task.lease.REVIEW=30s"
   ```

   Seeder mặc định tắt. Các tài khoản gồm `staff.support@nexus.test`, `staff.review@nexus.test`, `staff.auction@nexus.test`, `staff.operations@nexus.test`, `staff.finance@nexus.test` và `admin@nexus.test`. Mật khẩu dev mặc định là `Abc@1234`. Để đổi mật khẩu cho lần tạo tài khoản đầu tiên, đặt `STAFF_SEED_PASSWORD` trước khi chạy backend.

2. Sau khi backend khởi động, chạy `seed data/seed_data_all_tables.sql` trên cùng database QA để tạo `seller@gmail.com` và `buyer@gmail.com`, cùng mật khẩu demo `Abc@1234`. Có thể chạy file này trong pgAdmin hoặc dùng `psql -v ON_ERROR_STOP=1 -f` với thông tin kết nối của database QA.

3. Từ thư mục gốc repo, chạy một lệnh Newman. Dùng đúng thư mục gốc để Newman tìm được ba ảnh mẫu. Nếu đã đổi mật khẩu dev hoặc cổng, cập nhật các giá trị tương ứng trong lệnh.

   ```powershell
   npx.cmd --yes newman@6.2.2 run backend/src/test/postman/nexus-staff-matrix.json -e backend/src/test/postman/env.dev.json --env-var "staff_password=Abc@1234" --env-var "seller_password=Abc@1234" --env-var "buyer_password=Abc@1234" --timeout-script 60000
   ```

   Newman in kết quả từng request và bảng tổng hợp. Bộ test tự tạo bản nháp, tải ảnh, nộp duyệt, kiểm tra quyền, lease, audit và thu hồi task khi đổi nhóm. Nếu dùng Postman, import collection và environment trong `backend/src/test/postman`, điền mật khẩu dev và chọn thư mục gốc repo làm thư mục làm việc.

4. Để chạy lại cả bộ, dừng backend, tạo database QA mới, trỏ `DB_NAME` sang database mới rồi lặp lại từ bước 1. Các bước claim và duyệt thay đổi dữ liệu mẫu. Audit log có trigger bảo vệ lịch sử, nên dùng database QA mới để đặt lại.
