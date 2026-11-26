import { existsSync } from 'node:fs';
import type { E2EConfig } from 'e2e';
import { web } from '@e2e-dev/web';
import { anthropic } from '@ai-sdk/anthropic';

// Đọc ANTHROPIC_API_KEY (và biến khác) từ file .env ở gốc project nếu có — .env đã nằm trong .gitignore.
if (existsSync('.env')) process.loadEnvFile('.env');

export default {
  tests: 'tests/**/*.e2e.ts',
  targets: [
    {
      engine: web({ locale: 'vi-VN', timezoneId: 'Asia/Ho_Chi_Minh' }),
      app: {
        // Frontend Vite chạy cổng 1000 (frontend/vite.config.ts, strictPort).
        // Chạy trước: cd frontend && npm install && npm run dev  (VITE_USE_MOCK_API=true để dùng mock)
        url: process.env.APP_URL ?? 'http://localhost:1000',
      },
    },
  ],

  // Model cho các bước agent.* (agent.act / agent.assert / agent.waitFor). Cần biến môi trường ANTHROPIC_API_KEY.
  agents: {
    default: {
      model: anthropic('claude-sonnet-5-5'),
      system: 'Bạn là QA agent cẩn thận. Luôn kiểm tra kết quả trên màn hình.',
      context: 'Nexus (Luna Cyana) là sàn đấu giá đồ sưu tầm, giao diện tiếng Việt, tiền VND. "Phiên đấu giá" = auction, "đặt cọc" = deposit, "đặt giá tự động" = auto-bid.',
    },
  },

  // E2E_API=real  → tài khoản trong seed DB (seed data/seed_data_all_tables.sql), cần backend cổng 5000.
  // Mặc định     → tài khoản mock (frontend/src/services/mock-api/authMock.ts).
  // Ghi đè riêng từng ô: E2E_USER_BUYER_USERNAME / E2E_USER_BUYER_PASSWORD, ...
  credentials: {
    buyer: {
      username: process.env.E2E_API === 'real' ? 'buyer@gmail.com' : 'a@gmail.com',
      password: process.env.E2E_BUYER_PASSWORD ?? 'Abc@1234',
    },
    seller: { username: 'seller@gmail.com', password: process.env.E2E_SELLER_PASSWORD ?? 'Abc@1234' },
    // 3 người mua cho tests/auction-autobid.e2e.ts — chỉ có ở DB thật (seed_extra_buyers.sql, seed_bid_policy_demo.sql)
    buyerA: { username: 'buyer3@gmail.com', password: 'Abc@1234' },
    buyerB: { username: 'buyer4@gmail.com', password: 'Abc@1234' },
    buyerC: { username: 'buyer2@nexus.test', password: 'Abc@1234' },
  },
} satisfies E2EConfig;
