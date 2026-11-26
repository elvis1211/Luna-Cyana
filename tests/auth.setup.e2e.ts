// Đăng nhập 1 lần cho mỗi vai trò, lưu phiên để các test khác dùng lại ({ session: 'buyer' | 'seller' }).
import { test } from '@e2e-dev/web';
import { credentials, expect } from 'e2e';

test.setup('đăng nhập người mua', { sessions: ['buyer'] }, async ({ app, screen, session, browser }) => {
  const buyer = credentials.user('buyer');
  await app.open('/login');

  await screen.getByLabel('Email').fill(buyer.username);
  await screen.getByLabel('Mật khẩu').fill(buyer.password);
  await screen.getByRole('button', 'Đăng nhập').tap();

  await expect(browser).toHaveURL('/buyer/home', { timeout: 15_000 });
  await session.save('buyer');
});

test.setup('đăng nhập người bán', { sessions: ['seller'] }, async ({ app, screen, session, browser }) => {
  const seller = credentials.user('seller');
  await app.open('/login');

  await screen.getByLabel('Email').fill(seller.username);
  await screen.getByLabel('Mật khẩu').fill(seller.password);
  await screen.getByRole('button', 'Đăng nhập').tap();

  await expect(browser).toHaveURL('/seller/dashboard', { timeout: 15_000 });
  await session.save('seller');
});
