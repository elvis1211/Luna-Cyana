// Buyer thắng đấu giá nhưng quên thanh toán → quá hạn 24 giờ → bị tịch thu cọc → seller thấy trong "Quản lý đơn bán".
//   Buyer : buyer2@nexus.test (credential buyerC) · Seller: seller@gmail.com
//
// "Tua thời gian" bằng SQL thay vì chờ thật: test chỉ dời end_time của lô về quá khứ,
// còn chốt phiên và tịch thu cọc vẫn do các job thật của backend làm:
//   AuctionCloseScheduler (mỗi 5 giây)  : phiên hết giờ → ENDED, người thắng, cọc HELD
//   CartExpiryScheduler   (mỗi 60 giây) : quá 24 giờ chưa trả → cọc FORFEITED, settlement NOT_COMPLETED, trừ điểm uy tín
//
// CHỈ chạy với backend thật (VITE_USE_MOCK_API=false, backend cổng 5000). Mỗi lần chạy tạo 1 lô mới qua psql.
// Lưu ý: mỗi lần chạy buyer mất 100.000 đ cọc và bị trừ điểm uy tín (dữ liệu dev).
// Biến môi trường tuỳ chọn: PSQL (đường dẫn psql.exe), DB_HOST, DB_PORT, DB_NAME, DB_USERNAME, DB_PASSWORD.
import { execFileSync } from 'node:child_process';
import { beforeAll, describe, test } from '@e2e-dev/web';
import { credentials, expect } from 'e2e';

let lotName = '';
let roomPath = '';

/** Chạy SQL qua psql; :'lot_name' trong câu lệnh là tên lô của lần chạy này. */
function sql(statement: string): string {
  const psql = process.env.PSQL ?? 'C:\\Program Files\\PostgreSQL\\18\\bin\\psql.exe';
  return execFileSync(
    psql,
    [
      '-h', process.env.DB_HOST ?? 'localhost',
      '-p', process.env.DB_PORT ?? '5432',
      '-U', process.env.DB_USERNAME ?? 'postgres',
      '-d', process.env.DB_NAME ?? 'Nexus',
      '-v', 'ON_ERROR_STOP=1',
      '-v', `lot_name=${lotName}`,
      '-q', '-At',
    ],
    { input: statement, env: { ...process.env, PGPASSWORD: process.env.DB_PASSWORD ?? '12345' }, encoding: 'utf8' },
  ).trim();
}

const LOT = `(SELECT a.auction_id FROM auction.auction a JOIN catalog.product p USING (product_id) WHERE p.product_name = :'lot_name')`;

/** Dời giờ kết thúc của lô về quá khứ, ví dụ '1 minute' hay '25 hours'. */
function endLotAgo(interval: string) {
  sql(`UPDATE auction.auction SET start_time = now() - interval '2 days' - interval '${interval}',
         end_time = now() - interval '${interval}' WHERE auction_id = ${LOT};`);
}

const auctionStatus = () => sql(`SELECT status FROM auction.auction WHERE auction_id = ${LOT};`);
const depositStatus = () => sql(`SELECT status FROM auction.auction_deposit WHERE auction_id = ${LOT};`);

describe('buyer thắng đấu giá nhưng quá hạn thanh toán', { serial: true, tags: ['auction', 'real-api'] }, () => {
  beforeAll(async () => {
    lotName = `E2E Overdue Watch ${Date.now()}`; // chỉ ASCII để truyền qua psql trên Windows
    sql(`\\i 'seed data/seed_e2e_autobid_lot.sql'`);
  });

  test('buyer tìm lô, đặt cọc và đặt giá dẫn đầu', async ({ app, screen, browser }) => {
    const buyer = credentials.user('buyerC');
    await app.clearState();
    await app.open('/login');
    await screen.getByLabel('Email').fill(buyer.username);
    await screen.getByLabel('Mật khẩu').fill(buyer.password);
    await screen.getByRole('button', 'Đăng nhập').tap();
    await screen.getByRole('heading', 'Tổng quan tài khoản').waitFor();
    await app.open('/buyer/auctions');
    await screen.getByRole('searchbox', 'Tìm phiên đấu giá').fill(lotName);
    await expect(screen.getByRole('article')).toHaveCount(1);
    await screen.getByRole('article').filter({ has: screen.getByRole('heading', lotName) }).getByRole('link', 'Đấu giá ngay').tap();
    await screen.getByRole('button', 'Xác nhận đặt cọc 100.000 ₫').tap();
    await screen.getByRole('button', 'Đặt giá ngay bây giờ').tap();

    await screen.getByRole('button', 'Đặt giá 1.000.000 ₫').tap();
    roomPath = new URL(await browser.url()).pathname;

    await expect(screen.getByText('Nếu không ai đặt giá cao hơn trước khi hết giờ, bạn sẽ thắng phiên này.')).toBeVisible();
  });

  test('phiên hết giờ thì buyer thắng và có đơn chờ thanh toán', async ({ app, screen }) => {
    endLotAgo('1 minute');
    await expect.poll(auctionStatus, { timeout: 30_000, interval: 1_000, message: 'job chốt phiên chưa chạy' }).toBe('ENDED');
    const buyer = credentials.user('buyerC');
    await app.clearState();
    await app.open('/login');
    await screen.getByLabel('Email').fill(buyer.username);
    await screen.getByLabel('Mật khẩu').fill(buyer.password);
    await screen.getByRole('button', 'Đăng nhập').tap();
    await screen.getByRole('heading', 'Tổng quan tài khoản').waitFor();

    await app.open('/buyer/orders');
    await screen.getByRole('searchbox', 'Tìm đơn theo tên sản phẩm').fill(lotName);

    const order = screen.getByRole('listitem').filter({ has: screen.getByRole('link', lotName) });
    await expect(order.getByText(/Chờ thanh toán$/)).toBeVisible();
    await expect(order.getByRole('link', 'Thanh toán ngay')).toBeVisible();
  });

  test('buyer không thanh toán trong 24 giờ thì đơn bị quá hạn', { timeout: 180_000 }, async ({ app, screen }) => {
    endLotAgo('25 hours');
    await expect.poll(depositStatus, { timeout: 120_000, interval: 2_000, message: 'job tịch thu cọc chưa chạy' }).toBe('FORFEITED');
    const buyer = credentials.user('buyerC');
    await app.clearState();
    await app.open('/login');
    await screen.getByLabel('Email').fill(buyer.username);
    await screen.getByLabel('Mật khẩu').fill(buyer.password);
    await screen.getByRole('button', 'Đăng nhập').tap();
    await screen.getByRole('heading', 'Tổng quan tài khoản').waitFor();

    await app.open('/buyer/orders');
    await screen.getByRole('searchbox', 'Tìm đơn theo tên sản phẩm').fill(lotName);

    const order = screen.getByRole('listitem').filter({ has: screen.getByRole('link', lotName) });
    await expect(order.getByText(/Quá hạn thanh toán$/)).toBeVisible();
    await expect(order.getByText('Đã quá hạn thanh toán 24 giờ. Tiền cọc bị giữ lại theo quy định.')).toBeVisible();
    await expect(order.getByRole('link', 'Thanh toán ngay')).toBeHidden();
  });

  test('seller vào quản lý đơn bán và thấy người thắng quá hạn thanh toán', async ({ app, screen, browser }) => {
    const seller = credentials.user('seller');
    await app.clearState();
    await app.open('/login');
    await screen.getByLabel('Email').fill(seller.username);
    await screen.getByLabel('Mật khẩu').fill(seller.password);
    await screen.getByRole('button', 'Đăng nhập').tap();
    await browser.waitForURL('/seller/dashboard');

    await app.open('/seller/orders');
    await screen.getByRole('searchbox', 'Tìm đơn bán').fill(lotName);

    const sale = screen.getByRole('listitem').filter({ has: screen.getByRole('heading', lotName) });
    await expect(sale.getByText(/Người thắng quá hạn · tịch thu cọc$/)).toBeVisible();
    await expect(sale.getByText(/Người thắng không thanh toán$/)).toBeVisible();
    await expect(sale.getByText('Bạn nhận 70% tiền cọc bị tịch thu: ≈ 70.000 ₫. Lô không chuyển cho người khác.')).toBeVisible();
  });
});
