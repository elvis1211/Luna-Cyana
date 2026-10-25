# Frontend — React + TypeScript + Vite

## Chạy dự án

```bash
npm install
cp .env.example .env     # chỉnh biến môi trường nếu cần
Fix-BE-and-FE-Seller-Auctionnpm run dev              # frontend chạy tại http://localhost:1000
```

Backend (Spring Boot) chạy ở cổng `5000`.

## Biến môi trường (`.env`)

| Biến | Ý nghĩa | Mặc định |
| --- | --- | --- |
| `VITE_API_BASE_URL` | URL gốc của backend | `http://localhost:5000/api/v1` (hoặc `/api/v1` để đi qua proxy trong `vite.config.ts`) |
| `VITE_USE_MOCK_API` | `true` = dùng Mock API, `false` = gọi API thật | `false` |

Không đặt secret trong `.env` của frontend: mọi biến `VITE_*` đều nằm trong bundle. Chỉ commit `.env.example`.

## Cấu trúc thư mục

```text
src/
├── components/
│   ├── common/        Icon, Alert, Field, PasswordField, SubmitButton, Logo, Splash...
│   ├── layout/        Navbar, Footer, AuthLayout, GuestOnly
│   └── auction/       FeaturedAuction, SessionCard, Remaining
├── services/
│   ├── api/           Gọi backend thật (httpClient, authApi, auctionApi, productApi)
│   ├── mock-api/      Dữ liệu giả cùng chữ ký hàm với api/ (authMock, auctionMock, productMock)
│   ├── authService.ts     ┐ Lớp điều phối: chọn api/ hoặc mock-api/
│   ├── auctionService.ts  │ theo VITE_USE_MOCK_API.
│   ├── productService.ts  ┘ Page/component chỉ import các file này.
│   ├── apiError.ts    ApiError, getErrorMessage
│   └── config.ts      Đọc biến môi trường
├── pages/             Màn hình gắn với route
├── state/             State dùng chung (authStore: AuthProvider, useAuth)
├── hooks/             useCountdown, useCooldown
├── types/             Kiểu dữ liệu (auth, auction, product, common)
├── utils/             constants, format, styles
├── App.tsx            AuthProvider + RouterProvider
├── router.tsx
└── main.tsx
```

## Quy ước

- Thêm API mới: viết hàm trong `services/api/xxxApi.ts`, viết hàm cùng tên và cùng chữ ký trong `services/mock-api/xxxMock.ts`. `xxxService.ts` khai báo kiểu `typeof realApi` nên TypeScript sẽ báo lỗi nếu mock lệch so với API thật.
- Mock API: tài khoản demo `a@gmail.com` / `Abc@1234`, OTP luôn là `123456`.