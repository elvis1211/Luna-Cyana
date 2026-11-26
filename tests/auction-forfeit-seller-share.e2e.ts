// Buyer thắng đấu giá nhưng không thanh toán trong 24 giờ → mất toàn bộ cọc → 70% cọc về ví Seller, 30% về nền tảng.
//   Buyer : buyer2@nexus.test (credential buyerC) · Seller: seller@gmail.com
//   Lô    : seed data/seed_e2e_autobid_lot.sql (giá khởi điểm 1.000.000 đ, cọc 10% = 100.000 đ → Seller nhận 70.000 đ)
//
// Theo code hiện tại (AuctionForfeitureRepository.record) KHÔNG có bước Finance Staff duyệt khoản tịch thu:
// job CartExpiryScheduler tịch thu cọc và cộng thẳng 70% vào ví Seller (wallet_transaction FORFEIT_SHARE) trong cùng 1 giao dịch.
// Trang Finance (/staff/finance/...) chưa hiển thị khoản tịch thu nên test kiểm tra phần tiền bằng DB.
//
// "Tua thời gian" bằng SQL: chỉ dời end_time của lô về 25 giờ trước, còn chốt phiên và tịch thu cọc do job thật của backend làm:
//   AuctionCloseScheduler (mỗi 5 giây)  : phiên hết giờ → ENDED, người thắng, cọc HELD
//   CartExpiryScheduler   (mỗi 60 giây) : quá 24 giờ chưa trả → cọc FORFEITED, chia 70/30, trừ điểm uy tín
//
// CHỈ chạy với backend thật (VITE_USE_MOCK_API=false, backend cổng 5000, E2E_API=real). Mỗi lần chạy tạo 1 lô mới qua psql.
// Lưu ý: mỗi lần chạy buyer mất 100.000 đ cọc, bị trừ điểm uy tín, seller được cộng 70.000 đ (dữ liệu dev).
// Biến môi trường tuỳ chọn: PSQL (đường dẫn psql.exe), DB_HOST, DB_PORT, DB_NAME, DB_USERNAME, DB_PASSWORD.
//
// Chạy:  npx e2e run tests/auction-forfeit-seller-share.e2e.ts
import { execFileSync } from 'node:child_process';
import { beforeAll, describe, test } from '@e2e-dev/web';
import { credentials, expect } from 'e2e';

const DEPOSIT = 100_000;
const SELLER_SHARE = 70_000; // 70%
const PLATFORM_SHARE = 30_000; // 30%

let lotName = '';
let sellerBalanceBefore = 0;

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
const SELLER = `(SELECT user_id FROM identity.users WHERE user_mail = 'seller@gmail.com')`;

const auctionStatus = () => sql(`SELECT status FROM auction.auction WHERE auction_id = ${LOT};`);
const depositStatus = () => sql(`SELECT status FROM auction.auction_deposit WHERE auction_id = ${LOT};`);
const sellerBalance = () => Number(sql(`SELECT coalesce((SELECT balance FROM commerce.wallet WHERE user_id = ${SELLER}), 0);`));
/** Số tiền của 1 bút toán chia cọc (SELLER / PLATFORM) cho lô này. */
const forfeitEntry = (beneficiary: 'SELLER' | 'PLATFORM') =>
  Number(sql(`SELECT coalesce(sum(amount), 0) FROM commerce.deposit_forfeiture_entry
              WHERE auction_id = ${LOT} AND beneficiary = '${beneficiary}';`));

async function signIn(
  { app, screen }: { app: { clearState(): Promise<void>; open(path: string): Promise<void> }; screen: any },
  who: 'buyerC' | 'seller',
) {
  const user = credentials.user(who);
  await app.clearState();
  await app.open('/login');
  await screen.getByLabel('Email').fill(user.username);
  await screen.getByLabel('Mật khẩu').fill(user.password);
  await screen.getByRole('button', 'Đăng nhập').tap();
}

describe('buyer không thanh toán thì mất cọc, seller nhận 70%', { serial: true, tags: ['auction', 'real-api'] }, () => {
  beforeAll(async () => {
    lotName = `E2E Forfeit Share ${Date.now()}`; // chỉ ASCII để truyền qua psql trên Windows
    sql(`\\i 'seed data/seed_e2e_autobid_lot.sql'`);
    sellerBalanceBefore = sellerBalance();
  });

  test('buyer đặt cọc và đặt giá dẫn đầu', async ({ app, screen }) => {
    await signIn({ app, screen }, 'buyerC');
    await screen.getByRole('heading', 'Tổng quan tài khoản').waitFor();
    await app.open('/buyer/auctions');
    await screen.getByRole('searchbox', 'Tìm phiên đấu giá').fill(lotName);
    await expect(screen.getByRole('article')).toHaveCount(1);
    await screen.getByRole('article').filter({ has: screen.getByRole('heading', lotName) }).getByRole('link', 'Đấu giá ngay').tap();
    await screen.getByRole('button', 'Xác nhận đặt cọc 100.000 ₫').tap();
    await screen.getByRole('button', 'Đặt giá ngay bây giờ').tap();

    await screen.getByRole('button', 'Đặt giá 1.000.000 ₫').tap();

    await expect(screen.getByText('Nếu không ai đặt giá cao hơn trước khi hết giờ, bạn sẽ thắng phiên này.')).toBeVisible();
  });

  test('quá hạn 24 giờ không thanh toán thì buyer mất toàn bộ cọc', { timeout: 180_000 }, async ({ app, screen }) => {
    sql(`UPDATE auction.auction SET start_time = now() - interval '3 days', end_time = now() - interval '25 hours'
         WHERE auction_id = ${LOT};`);
    await expect.poll(auctionStatus, { timeout: 30_000, interval: 1_000, message: 'job chốt phiên chưa chạy' }).toBe('ENDED');
    await expect.poll(depositStatus, { timeout: 120_000, interval: 2_000, message: 'job tịch thu cọc chưa chạy' }).toBe('FORFEITED');

    await signIn({ app, screen }, 'buyerC');
    await screen.getByRole('heading', 'Tổng quan tài khoản').waitFor();
    await app.open('/buyer/orders');
    await screen.getByRole('searchbox', 'Tìm đơn theo tên sản phẩm').fill(lotName);

    const order = screen.getByRole('listitem').filter({ has: screen.getByRole('link', lotName) });
    await expect(order.getByText(/Quá hạn thanh toán$/)).toBeVisible();
    await expect(order.getByText('Đã quá hạn thanh toán 24 giờ. Tiền cọc bị giữ lại theo quy định.')).toBeVisible();
    expect(sql(`SELECT amount::bigint || ' ' || reason FROM commerce.deposit_forfeiture WHERE auction_id = ${LOT};`))
      .toBe(`${DEPOSIT} PAYMENT_TIMEOUT`);
  });

  test('cọc tịch thu chia 70% vào ví seller và 30% cho nền tảng', async () => {
    // Phụ thuộc test trước: cọc của lô đã FORFEITED.
    await expect.poll(depositStatus, { timeout: 5_000 }).toBe('FORFEITED');

    const forfeitShareTx = Number(sql(`SELECT coalesce(sum(t.amount), 0) FROM commerce.wallet_transaction t
      JOIN commerce.wallet w USING (wallet_id)
      WHERE w.user_id = ${SELLER} AND t.auction_id = ${LOT} AND t.transaction_type = 'FORFEIT_SHARE' AND t.status = 'SUCCESS';`));

    expect(forfeitEntry('SELLER')).toBe(SELLER_SHARE);
    expect(forfeitEntry('PLATFORM')).toBe(PLATFORM_SHARE);
    expect(forfeitShareTx).toBe(SELLER_SHARE);
    expect(sellerBalance() - sellerBalanceBefore).toBe(SELLER_SHARE);
  });

  test('seller thấy phần 70% cọc tịch thu trong quản lý đơn bán', async ({ app, screen, browser }) => {
    await signIn({ app, screen }, 'seller');
    await browser.waitForURL('/seller/dashboard');

    await app.open('/seller/orders');
    await screen.getByRole('searchbox', 'Tìm đơn bán').fill(lotName);

    const sale = screen.getByRole('listitem').filter({ has: screen.getByRole('heading', lotName) });
    await expect(sale.getByText(/Người thắng quá hạn · tịch thu cọc$/)).toBeVisible();
    await expect(sale.getByText('Bạn nhận 70% tiền cọc bị tịch thu: ≈ 70.000 ₫. Lô không chuyển cho người khác.')).toBeVisible();
  });
});
