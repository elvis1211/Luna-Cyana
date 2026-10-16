# Nexus -- Backend Structure (Java Spring Boot)

Tài liệu này quy định cách tổ chức source code backend cho dự án
**Nexus** sử dụng **Java Spring Boot**. Cấu trúc được chia theo từng
nghiệp vụ (feature/domain) để dễ phát triển song song, bảo trì và mở
rộng theo ERD của hệ thống đấu giá.

## 1. Cấu trúc thư mục đề xuất

``` text
Nexus/
└── Backend/
    ├── pom.xml
    ├── README.md
    └── src/
        └── main/
            ├── java/
            │   └── com/
            │       └── nexus/
            │           └── backend/
            │               ├── NexusBackendApplication.java
            │               │
            │               ├── entity/
            │               │   ├── User.java
            │               │   ├── Profile.java
            │               │   ├── Role.java
            │               │   ├── Permission.java
            │               │   ├── Product.java
            │               │   ├── Category.java
            │               │   ├── Auction.java
            │               │   ├── Bid.java
            │               │   ├── AuctionDeposit.java
            │               │   ├── Cart.java
            │               │   ├── CartProduct.java
            │               │   ├── Order.java
            │               │   ├── OrderProduct.java
            │               │   ├── Payment.java
            │               │   ├── PaymentTransaction.java
            │               │   ├── PaymentMethod.java
            │               │   ├── Wallet.java
            │               │   ├── WalletTransaction.java
            │               │   ├── Shipment.java
            │               │   ├── Inventory.java
            │               │   ├── Warehouse.java
            │               │   ├── ProductImage.java
            │               │   ├── Campaign.java
            │               │   ├── CampaignProduct.java
            │               │   ├── DiscountCode.java
            │               │   ├── UserAddress.java
            │               │   ├── UserReview.java
            │               │   └── Refund.java
            │               │
            │               ├── auth/
            │               │   ├── controller/
            │               │   ├── service/
            │               │   ├── interface/
            │               │   ├── repository/
            │               │   └── dto/
            │               │
            │               ├── user/
            │               │   ├── controller/
            │               │   ├── service/
            │               │   ├── interface/
            │               │   ├── repository/
            │               │   └── dto/
            │               │
            │               ├── role/
            │               │   ├── controller/
            │               │   ├── service/
            │               │   ├── interface/
            │               │   ├── repository/
            │               │   └── dto/
            │               │
            │               ├── product/
            │               │   ├── controller/
            │               │   ├── service/
            │               │   ├── interface/
            │               │   ├── repository/
            │               │   └── dto/
            │               │
            │               ├── category/
            │               │   ├── controller/
            │               │   ├── service/
            │               │   ├── interface/
            │               │   ├── repository/
            │               │   └── dto/
            │               │
            │               ├── auction/
            │               │   ├── controller/
            │               │   ├── service/
            │               │   ├── interface/
            │               │   ├── repository/
            │               │   └── dto/
            │               │
            │               ├── bid/
            │               │   ├── controller/
            │               │   ├── service/
            │               │   ├── interface/
            │               │   ├── repository/
            │               │   └── dto/
            │               │
            │               ├── auctiondeposit/
            │               │   ├── controller/
            │               │   ├── service/
            │               │   ├── interface/
            │               │   ├── repository/
            │               │   └── dto/
            │               │
            │               ├── wallet/
            │               │   ├── controller/
            │               │   ├── service/
            │               │   ├── interface/
            │               │   ├── repository/
            │               │   └── dto/
            │               │
            │               ├── cart/
            │               │   ├── controller/
            │               │   ├── service/
            │               │   ├── interface/
            │               │   ├── repository/
            │               │   └── dto/
            │               │
            │               ├── order/
            │               │   ├── controller/
            │               │   ├── service/
            │               │   ├── interface/
            │               │   ├── repository/
            │               │   └── dto/
            │               │
            │               ├── payment/
            │               │   ├── controller/
            │               │   ├── service/
            │               │   ├── interface/
            │               │   ├── repository/
            │               │   └── dto/
            │               │
            │               ├── refund/
            │               │   ├── controller/
            │               │   ├── service/
            │               │   ├── interface/
            │               │   ├── repository/
            │               │   └── dto/
            │               │
            │               ├── shipping/
            │               │   ├── controller/
            │               │   ├── service/
            │               │   ├── interface/
            │               │   ├── repository/
            │               │   ├── dto/
            │               │   └── adapter/
            │               │
            │               ├── inventory/
            │               │   ├── controller/
            │               │   ├── service/
            │               │   ├── interface/
            │               │   ├── repository/
            │               │   └── dto/
            │               │
            │               ├── campaign/
            │               │   ├── controller/
            │               │   ├── service/
            │               │   ├── interface/
            │               │   ├── repository/
            │               │   └── dto/
            │               │
            │               ├── discount/
            │               │   ├── controller/
            │               │   ├── service/
            │               │   ├── interface/
            │               │   ├── repository/
            │               │   └── dto/
            │               │
            │               ├── address/
            │               │   ├── controller/
            │               │   ├── service/
            │               │   ├── interface/
            │               │   ├── repository/
            │               │   └── dto/
            │               │
            │               ├── review/
            │               │   ├── controller/
            │               │   ├── service/
            │               │   ├── interface/
            │               │   ├── repository/
            │               │   └── dto/
            │               │
            │               └── common/
            │                   ├── config/
            │                   ├── exception/
            │                   ├── response/
            │                   ├── security/
            │                   ├── util/
            │                   └── validation/
            │
            └── resources/
                ├── application.yml
                ├── application-dev.yml
                └── db/
                    └── migration/
```

> **Lưu ý:** `interface/` là tên thư mục theo yêu cầu tổ chức dự án,
> nhưng `interface` là từ khóa trong Java nên không dùng làm tên package
> Java hợp lệ. Nên đặt thư mục/package này là **`service/` chứa
> interface** hoặc đặt tên package **`serviceapi/`**. Cấu trúc Java hợp
> lệ được khuyến nghị ở phần tiếp theo.

## 2. Cấu trúc Java hợp lệ cho mỗi nghiệp vụ

Để tránh dùng `interface` làm tên package, mỗi feature nên dùng
`service/` và đặt interface cùng các implementation trong đó:

``` text
auction/
├── controller/
│   └── AuctionController.java
├── service/
│   ├── AuctionService.java          # Interface: khai báo các nghiệp vụ
│   └── impl/
│       └── AuctionServiceImpl.java  # Implementation: xử lý nghiệp vụ
├── repository/
│   └── AuctionRepository.java
└── dto/
    ├── request/
    │   ├── CreateAuctionRequest.java
    │   └── UpdateAuctionRequest.java
    └── response/
        └── AuctionResponse.java
```

Áp dụng mẫu này cho các folder nghiệp vụ khác; tên class phải phản ánh
đúng nghiệp vụ cha, ví dụ `WalletService`, `WalletServiceImpl`,
`WalletController`, `WalletRepository`, `CreateWalletTopUpRequest`.

## 3. Vai trò của từng folder

  -----------------------------------------------------------------------
  Folder                              Trách nhiệm
  ----------------------------------- -----------------------------------
  `entity/`                           Các entity ánh xạ bảng trong
                                      database/ERD, thường dùng JPA
                                      annotations như `@Entity`,
                                      `@Table`, `@ManyToOne`.

  `auth/`                             Đăng nhập, đăng xuất, đăng ký,
                                      refresh token, xác thực và cấp
                                      token.

  `controller/`                       Nhận HTTP request từ frontend, gọi
                                      service và trả HTTP response. Không
                                      đặt nghiệp vụ phức tạp tại đây.

  `service/`                          Chứa interface định nghĩa nghiệp vụ
                                      và thư mục `impl/` chứa code triển
                                      khai nghiệp vụ.

  `repository/`                       Truy vấn database thông qua Spring
                                      Data JPA.

  `dto/request/`                      Định nghĩa dữ liệu JSON frontend
                                      gửi lên backend.

  `dto/response/`                     Định nghĩa dữ liệu JSON backend trả
                                      về frontend.

  `adapter/`                          Tích hợp bên thứ ba theo adapter,
                                      ví dụ các hãng vận chuyển trong
                                      `shipping/`.

  `common/`                           Thành phần dùng chung như cấu hình,
                                      xử lý exception, response chuẩn,
                                      bảo mật và validation.
  -----------------------------------------------------------------------

## 4. Mapping các bảng ERD vào nghiệp vụ

  -----------------------------------------------------------------------
  Nghiệp vụ / package                 Entity hoặc nhóm bảng chính
  ----------------------------------- -----------------------------------
  `auth/`                             `User`, `RefreshToken` (nếu có bảng
                                      refresh token)

  `user/`                             `User`, `Profile`, `UserRating`

  `role/`                             `Role`, `Permission`, `RoleUser`,
                                      `RolePermission`, `PermissionUser`

  `address/`                          `UserAddress`

  `product/`                          `Product`, `ProductImage`

  `category/`                         `Category`

  `auction/`                          `Auction`

  `bid/`                              `Bid`

  `auctiondeposit/`                   `AuctionDeposit`

  `wallet/`                           `Wallet`, `WalletTransaction`

  `cart/`                             `Cart`, `CartProduct`

  `order/`                            `Order`, `OrderProduct`

  `payment/`                          `Payment`, `PaymentTransaction`,
                                      `PaymentMethod`

  `refund/`                           `Refund`

  `shipping/`                         `Shipment`

  `inventory/`                        `Inventory`, `Warehouse`

  `campaign/`                         `Campaign`, `CampaignProduct`

  `discount/`                         `DiscountCode`

  `review/`                           `UserReview`
  -----------------------------------------------------------------------

Danh sách này là gợi ý tổ chức package; không bắt buộc mỗi bảng phải có
một package riêng. Các bảng liên kết như `CartProduct`, `OrderProduct`,
`CampaignProduct` thường được quản lý trong nghiệp vụ sở hữu quan hệ đó.

## 5. Quy tắc đặt tên

-   Package/folder dùng **chữ thường**, ví dụ `auctiondeposit`,
    `wallet`, `shipping`.
-   Class Java dùng **PascalCase**, ví dụ `AuctionController`,
    `WalletTransaction`.
-   Interface service dùng hậu tố `Service`, ví dụ `AuctionService`.
-   Class triển khai dùng hậu tố `ServiceImpl`, ví dụ
    `AuctionServiceImpl`.
-   Repository dùng hậu tố `Repository`, ví dụ `AuctionRepository`.
-   DTO request/response cần tên mô tả hành động hoặc dữ liệu, ví dụ
    `PlaceBidRequest`, `BidResponse`, `CreateOrderRequest`.
-   Controller chỉ điều phối request; kiểm tra nghiệp vụ và transaction
    nên đặt trong service.
-   Không trả trực tiếp entity cho frontend; chuyển đổi sang DTO để kiểm
    soát dữ liệu JSON và tránh lộ các trường nội bộ.
-   Không tạo controller/service/repository rỗng nếu nghiệp vụ đó chưa
    cần API hoặc chưa có xử lý tương ứng.

## 6. Ví dụ luồng xử lý API

Ví dụ frontend gửi yêu cầu đặt giá:

1.  `BidController` nhận `PlaceBidRequest`.
2.  `BidService` khai báo nghiệp vụ đặt giá; `BidServiceImpl` kiểm tra
    phiên đấu giá, số tiền đặt giá và trạng thái người dùng.
3.  `AuctionRepository` và `BidRepository` đọc/ghi dữ liệu cần thiết.
4.  Service trả kết quả; controller chuyển thành `BidResponse`.
5.  Backend trả JSON response cho frontend.

Luồng tổng quát:

``` text
Frontend (JSON)
    ↓
Controller
    ↓
Service interface
    ↓
Service implementation
    ↓
Repository
    ↓
Database
```

## 7. Nguyên tắc khi phát triển

1.  Mỗi nghiệp vụ sở hữu controller, service, repository và DTO liên
    quan của nó.
2.  Dùng `common/` cho thành phần thực sự dùng chung; tránh biến
    `common/` thành nơi chứa toàn bộ logic nghiệp vụ.
3.  Các thao tác liên quan nhiều bảng, chẳng hạn hoàn tất thanh toán đơn
    hàng hoặc hoàn/giữ tiền cọc, nên được điều phối trong service và cân
    nhắc `@Transactional`.
4.  Tích hợp cổng thanh toán hoặc hãng vận chuyển nên tách qua
    adapter/provider riêng, không đặt logic riêng của nhà cung cấp trực
    tiếp trong controller.
5.  Cấu trúc thư mục là cách phân chia mã nguồn; không có nghĩa mỗi
    folder bắt buộc phải tương ứng một API endpoint.
6.  Các entity trong `entity/` có thể được dùng bởi nhiều nghiệp vụ.
    Repository nên đặt trong package nghiệp vụ sở hữu thao tác chính,
    trừ khi dự án chọn quy ước tập trung repository.
