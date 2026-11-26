// 3 người mua cùng đấu 1 lô, rồi để auto-bid đấu thay. Không cần model/API key: mọi bước là thao tác cụ thể.
//   Buyer A (buyer3@gmail.com)  : tìm lô → đặt cọc → đặt giá 1.000.000 → bật auto-bid trần 2.000.000
//   Buyer B (buyer4@gmail.com)  : tìm cùng lô → đặt cọc → đặt giá 1.050.000 → bật auto-bid trần 3.000.000
//   Buyer C (buyer2@nexus.test) : tìm cùng lô → đặt cọc → bật auto-bid trần 4.000.000 → dẫn đầu ở 3.000.000
//
// CHỈ chạy với backend thật: frontend VITE_USE_MOCK_API=false, backend cổng 5000, đã chạy seed_extra_buyers.sql.
// Mỗi lần chạy, beforeAll tạo 1 lô MỚI qua psql (seed data/seed_e2e_autobid_lot.sql) nên chạy lại bao nhiêu lần cũng được.
//   Giá khởi điểm 1.000.000 đ · bước giá 50.000 đ · cọc 100.000 đ.
// Biến môi trường tuỳ chọn: PSQL (đường dẫn psql.exe), DB_HOST, DB_PORT, DB_NAME, DB_USERNAME, DB_PASSWORD.
import { execFileSync } from 'node:child_process';
import { beforeAll, describe, test } from '@e2e-dev/web';
import { credentials, expect } from 'e2e';
import type { Screen } from '@e2e-dev/core';

let lotName = '';
let roomPath = ''; // /auction/AUC-xxx, lấy ở test đầu tiên để các test sau mở thẳng phòng đấu giá

// Câu này chỉ hiện trong khung "Đặt giá" khi chính người đang xem dẫn đầu
const LEADING = 'Nếu không ai đặt giá cao hơn trước khi hết giờ, bạn sẽ thắng phiên này.';

function createFreshLot(name: string) {
  const psql = process.env.PSQL ?? 'C:\\Program Files\\PostgreSQL\\18\\bin\\psql.exe';
  execFileSync(
    psql,
    [
      '-h', process.env.DB_HOST ?? 'localhost',
      '-p', process.env.DB_PORT ?? '5432',
      '-U', process.env.DB_USERNAME ?? 'postgres',
      '-d', process.env.DB_NAME ?? 'Nexus',
      '-v', 'ON_ERROR_STOP=1',
      '-v', `lot_name=${name}`,
      '-q', '-f', 'seed data/seed_e2e_autobid_lot.sql',
    ],
    { env: { ...process.env, PGPASSWORD: process.env.DB_PASSWORD ?? '12345' }, stdio: 'pipe' },
  );
}

async function signIn(screen: Screen, name: 'buyerA' | 'buyerB' | 'buyerC') {
  const user = credentials.user(name);
  await screen.getByLabel('Email').fill(user.username);
  await screen.getByLabel('Mật khẩu').fill(user.password);
  await screen.getByRole('button', 'Đăng nhập').tap();
  await screen.getByRole('heading', 'Tổng quan tài khoản').waitFor();
}

async function findLotAndDeposit(screen: Screen) {
  await screen.getByRole('searchbox', 'Tìm phiên đấu giá').fill(lotName);
  await expect(screen.getByRole('article')).toHaveCount(1);
  await screen.getByRole('article').filter({ has: screen.getByRole('heading', lotName) }).getByRole('link', 'Đấu giá ngay').tap();
  await screen.getByRole('button', 'Xác nhận đặt cọc 100.000 ₫').tap();
  await screen.getByRole('button', 'Đặt giá ngay bây giờ').tap();
}

describe('đấu giá 3 người mua với auto-bid', { serial: true, tags: ['auction', 'real-api'] }, () => {
  beforeAll(async () => {
    // Tên chỉ dùng ASCII để truyền qua dòng lệnh psql trên Windows không bị lỗi dấu
    lotName = `E2E Autobid Watch ${Date.now()}`;
    createFreshLot(lotName);
  });

  test('buyer A tìm lô, đặt cọc và đặt giá đầu tiên', async ({ app, screen, browser }) => {
    await app.clearState();
    await app.open('/login');
    await signIn(screen, 'buyerA');
    await app.open('/buyer/auctions');
    await findLotAndDeposit(screen);

    await screen.getByRole('button', 'Đặt giá 1.000.000 ₫').tap();
    roomPath = new URL(await browser.url()).pathname;

    await expect(browser).toHaveURL(/\/auction\/AUC-\d+$/);
    await expect(screen.getByText(LEADING)).toBeVisible();
  });

  test('buyer B tìm cùng lô và trả giá cao hơn buyer A', async ({ app, screen, browser }) => {
    await app.clearState();
    await app.open('/login');
    await signIn(screen, 'buyerB');
    await app.open('/buyer/auctions');
    await findLotAndDeposit(screen);

    await screen.getByRole('button', 'Đặt giá 1.050.000 ₫').tap();

    await expect(browser).toHaveURL(roomPath);
    await expect(screen.getByText(LEADING)).toBeVisible();
  });

  test('buyer A bật auto-bid trần 2.000.000 và giành lại vị trí dẫn đầu', async ({ app, screen }) => {
    await app.clearState();
    await app.open('/login');
    await signIn(screen, 'buyerA');
    await app.open(roomPath);
    await screen.getByRole('button', 'Đặt giá 1.100.000 ₫').waitFor(); // A đang bị B vượt

    await screen.getByLabel('Mức trần tối đa bạn sẵn sàng trả').fill('2000000');
    await screen.getByRole('button', 'Bật đặt giá tự động').tap();

    await expect(screen.getByText(LEADING)).toBeVisible();
    await expect(screen.getByText('ĐANG BẬT')).toBeVisible();
  });

  test('buyer B bật auto-bid trần 3.000.000 và vượt trần của buyer A', async ({ app, screen }) => {
    await app.clearState();
    await app.open('/login');
    await signIn(screen, 'buyerB');
    await app.open(roomPath);
    await screen.getByRole('button', 'Đặt giá 1.150.000 ₫').waitFor(); // B đang bị auto-bid của A vượt

    await screen.getByLabel('Mức trần tối đa bạn sẵn sàng trả').fill('3000000');
    await screen.getByRole('button', 'Bật đặt giá tự động').tap();

    await expect(screen.getByText(LEADING)).toBeVisible();
    await expect(screen.getByText('ĐANG BẬT')).toBeVisible();
    await expect(screen.getByRole('row', 'Dẫn đầu', { exact: false })).toContainText('2.050.000 ₫');
  });

  test('buyer C tìm cùng lô, đặt cọc, bật auto-bid trần 4.000.000 và dẫn đầu', async ({ app, screen, browser }) => {
    await app.clearState();
    await app.open('/login');
    await signIn(screen, 'buyerC');
    await app.open('/buyer/auctions');
    await findLotAndDeposit(screen);

    await screen.getByLabel('Mức trần tối đa bạn sẵn sàng trả').fill('4000000');
    await screen.getByRole('button', 'Bật đặt giá tự động').tap();

    await expect(browser).toHaveURL(roomPath);
    await expect(screen.getByText(LEADING)).toBeVisible();
    await expect(screen.getByText('ĐANG BẬT')).toBeVisible();
    await expect(screen.getByRole('row', 'Dẫn đầu', { exact: false })).toContainText('3.000.000 ₫');
  });

  test('buyer B thấy auto-bid của mình đã bị vượt trần', async ({ app, screen }) => {
    await app.clearState();
    await app.open('/login');
    await signIn(screen, 'buyerB');

    await app.open(roomPath);

    await expect(screen.getByText('ĐÃ BỊ VƯỢT TRẦN')).toBeVisible();
    await expect(screen.getByText('Người khác đang có trần cao hơn. Nâng trần để tiếp tục tự động đặt giá.')).toBeVisible();
  });
});
