# Luna Cyana

Nền tảng thương mại điện tử kết hợp **mua hàng giá cố định** và **đấu giá Online / Premium**, được phát triển trong dự án nhóm. Tên Nexus vẫn được giữ trong package, database và một số tài liệu kỹ thuật cũ.

## Chức năng chính

- Guest: khám phá danh mục, tìm kiếm, xem sản phẩm và phiên công khai.
- Buyer: giỏ hàng, ví, thanh toán, đặt cọc, Manual Bid, Auto-bid, theo dõi đơn và trả hàng.
- Seller: kho bán trực tiếp / kho ký gửi, đăng sản phẩm, đăng ký Online / Premium, xử lý đơn và theo dõi giải ngân.
- Staff: năm nhóm Review, Auction, Operations, Support và Finance.
- Admin: quản lý Staff, điều phối task, giám sát, biểu phí, ngoại lệ và nhật ký hoạt động.
- Tích hợp VNPay sandbox và GHN staging. Một số phương thức thanh toán khác đang hiển thị “Sắp có”.

Xem [đặc tả Luna Cyana](docs/Luna_Cyana_V0.8.md) để hiểu quy tắc và giới hạn. Có chức năng trong source không đồng nghĩa mọi tình huống đã được nghiệm thu hoặc sẵn sàng production.

## Công nghệ và yêu cầu

| Thành phần | Yêu cầu |
| --- | --- |
| Backend | Java **25**, Spring Boot, Spring Security, JPA, Flyway |
| Build backend | Maven hoặc Maven Wrapper đi kèm |
| Frontend | React, TypeScript, Vite, Tailwind CSS |
| Runtime frontend | Node.js **22.12+** hoặc LTS mới tương thích; npm |
| Database | PostgreSQL; môi trường phát triển đã dùng PostgreSQL 17/18 |
| Công cụ hỗ trợ | Git, pgAdmin hoặc psql; SMTP để gửi OTP |

Kiểm tra công cụ trong PowerShell:

~~~powershell
java -version
mvn -version
node --version
npm.cmd --version
~~~

Nếu PowerShell chặn npm.ps1, dùng **npm.cmd** như bên dưới, không cần đổi Execution Policy.

## Cấu trúc thư mục

~~~text
Luna-Cyana/
├── backend/
│   ├── pom.xml, mvnw, mvnw.cmd
│   └── src/
│       ├── main/java/com/nexus/backend/  # Module nghiệp vụ, controller, service, repository
│       ├── main/resources/
│       │   ├── application*.yml         # Cấu hình và profile
│       │   └── db/migration/            # Migration Flyway
│       └── test/                       # Kiểm thử backend
├── frontend/
│   ├── package.json, vite.config.ts
│   ├── public/
│   └── src/                            # Trang, component, API, type và router
├── docs/                               # Nghiệp vụ và tài liệu kỹ thuật
├── seed data/                          # Dữ liệu mẫu tùy chọn cho QA
└── tests/                              # Kịch bản kiểm thử trong repository
~~~

## Chạy dự án với backend thật

Mở **hai terminal riêng** cho backend và frontend. Các lệnh bắt đầu từ thư mục repository.

### 1. Clone source

~~~powershell
git clone https://github.com/elvis1211/Luna-Cyana.git
cd Luna-Cyana
~~~

### 2. Chuẩn bị PostgreSQL

Khởi động dịch vụ PostgreSQL. Trong pgAdmin Query Tool, kết nối database postgres và tạo database trống:

~~~sql
CREATE DATABASE "Nexus";
~~~

Nếu đã có database đúng phiên bản của nhóm, dùng thông tin do nhóm cung cấp và không tạo lại. Mật khẩu kết nối là mật khẩu PostgreSQL của môi trường đang dùng, không phải mật khẩu tài khoản đăng nhập website.

Flyway tự chạy migration khi backend khởi động. Database cũ lỗi migration cần được kiểm tra phiên bản schema; không xóa bảng hoặc lịch sử Flyway để bỏ qua lỗi.

### 3. Chạy backend bằng Maven

Terminal thứ nhất:

~~~powershell
cd backend
$env:DB_HOST = "localhost"
$env:DB_PORT = "5432"
$env:DB_NAME = "Nexus"
$env:DB_USERNAME = "postgres"
$dbPassword = Read-Host "Mat khau PostgreSQL" -AsSecureString
$env:DB_PASSWORD = ([System.Net.NetworkCredential]::new("", $dbPassword)).Password
$env:SPRING_PROFILES_ACTIVE = "dev,local"
mvn spring-boot:run
~~~

Nếu chưa cài Maven, thay lệnh cuối bằng:

~~~powershell
.\mvnw.cmd spring-boot:run
~~~

- Backend: **http://localhost:5000**
- Swagger UI: **http://localhost:5000/swagger-ui/index.html**

Biến môi trường chỉ áp dụng cho terminal hiện tại. Terminal mới cần đặt lại hoặc dùng cấu hình local riêng trên máy.

### 4. Chạy frontend bằng npm

Terminal thứ hai, từ thư mục gốc repository:

~~~powershell
cd frontend
Copy-Item .env.example .env
~~~

Nếu .env đã có, giữ file hiện tại. Sửa hai giá trị sau để gọi backend thật:

~~~dotenv
VITE_API_BASE_URL=/api/v1
VITE_USE_MOCK_API=false
~~~

~~~powershell
npm.cmd ci
npm.cmd run dev
~~~

Mở **http://localhost:1000**. Vite chuyển tiếp /api và ảnh backend tới cổng 5000. Khởi động lại Vite sau khi đổi .env.

### 5. Tài khoản, OTP và dữ liệu

- Buyer và Seller đăng ký trên giao diện, xác minh email OTP; cần SMTP hoạt động.
- Staff/Admin được khởi tạo theo quy trình quản trị hoặc dữ liệu nhóm cung cấp. Source không tự đồng bộ tài khoản từ máy khác.
- SMTP dùng các biến Spring như SPRING_MAIL_HOST, SPRING_MAIL_PORT và MAIL_USERNAME / MAIL_PASSWORD. SMTP nội bộ cần điều chỉnh cả xác thực và TLS cho phù hợp.
- Ảnh upload mặc định ở backend/uploads/images nếu chạy từ backend; có thể đặt IMAGE_DIR và IMAGE_BASE_URL.
- **Clone/push Git không sao chép dữ liệu PostgreSQL hay ảnh upload ngoài Git.** Nhóm cần database/kho ảnh chung hoặc quy trình bàn giao dữ liệu riêng.
- Các file trong seed data/ là dữ liệu QA tùy chọn, không bắt buộc để khởi động. Chỉ import vào database QA riêng, không chạy toàn bộ trên database đang sử dụng.
- Khởi tạo tài khoản và kiểm thử Staff: [docs/staff-testing.md](docs/staff-testing.md).

## Thanh toán và vận chuyển

Đặt cấu hình bằng biến môi trường hoặc backend/src/main/resources/application-local.yml; file local đã được Git bỏ qua.

| Tích hợp | Cấu hình |
| --- | --- |
| VNPay sandbox | VNPAY_TMN_CODE, VNPAY_HASH_SECRET, VNPAY_RETURN_URL; return URL của luồng ví/đơn phải khớp cấu hình ứng dụng |
| VNPay IPN | URL HTTPS công khai trỏ tới /api/v1/payments/vnpay/ipn; localhost cần tunnel hoặc môi trường triển khai phù hợp |
| GHN staging | GHN_TOKEN, GHN_SHOP_ID, thông tin kho lấy hàng và mã địa chỉ tương ứng |
| Nạp ví | WALLET_TOPUP_ENABLED; profile dev bật mặc định, cấu hình chung mặc định tắt |

GHN cần địa chỉ hợp lệ, cân nặng đóng gói bằng gam và kích thước bằng cm. Token đúng nhưng sai môi trường, Shop ID hoặc địa chỉ vẫn có thể bị từ chối. VNPay xác nhận qua dữ liệu đã kiểm tra; trình duyệt quay về không tự chứng minh giao dịch thành công.

Xem [tài liệu tích hợp](docs/payment-integrations.md). Khi tài liệu kỹ thuật cũ khác đặc tả nghiệp vụ hiện hành, cần đối chiếu đúng phiên bản.

Không commit token, mật khẩu SMTP/database hoặc application-local.yml. Biến **VITE_*** được đưa vào trình duyệt, chỉ chứa thông tin công khai.

## Kiểm tra và build

Từ frontend:

~~~powershell
npm.cmd run lint
npm.cmd run build
~~~

Từ backend:

~~~powershell
mvn test
mvn clean package
~~~

Có thể thay mvn bằng .\mvnw.cmd. Các integration test có thể cần PostgreSQL và database QA riêng; kiểm tra cấu hình từng bộ trước khi chạy trên dữ liệu dùng chung.

## Xử lý lỗi thường gặp

| Hiện tượng | Kiểm tra |
| --- | --- |
| ECONNREFUSED khi frontend gọi /api | Backend đã khởi động thành công ở cổng 5000 chưa; xem log Maven và PostgreSQL. |
| password authentication failed | DB_USERNAME, DB_PASSWORD, cổng và đúng PostgreSQL instance. |
| Cổng 5000 hoặc 1000 đang dùng | Dừng tiến trình dự án cũ bằng Ctrl+C ở terminal đã chạy rồi khởi động lại. |
| UI vẫn dùng mock | Đặt VITE_USE_MOCK_API=false và khởi động lại frontend. |
| Không nhận OTP | SMTP, tài khoản gửi, App Password nếu nhà cung cấp yêu cầu và thư rác. |
| Lỗi cookie / quay về VNPay | Dùng nhất quán localhost hoặc 127.0.0.1 trước/sau thanh toán; return URL phải tương ứng. |
| Máy khác không có sản phẩm/ảnh | Database và file upload ngoài Git không tự đi theo source. |

Dừng dự án bằng Ctrl+C ở cả hai terminal. PostgreSQL là dịch vụ riêng.

## Tài liệu

- [Đặc tả nghiệp vụ hiện hành](docs/Luna_Cyana_V0.8.md)
- [Quy tắc nghiệp vụ](docs/business-rules.md)
- [Thanh toán và vận chuyển](docs/payment-integrations.md)
- [Kiểm thử Staff](docs/staff-testing.md)

Bản GitHub sao chép dự án nhóm từ GitLab và giữ lịch sử tác giả. Các báo cáo kiểm thử phản ánh phiên bản/thời điểm được ghi trong từng báo cáo, không phải cam kết hệ thống không còn lỗi.
