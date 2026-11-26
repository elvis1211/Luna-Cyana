// Đăng nhập khách hàng: chỉ dùng screen/expect, không cần model.
import { describe, test } from '@e2e-dev/web';
import { credentials, expect } from 'e2e';

describe('đăng nhập', () => {
  test('sai mật khẩu thì báo xác thực không thành công', async ({ app, screen, browser }) => {
    await app.open('/login');

    await screen.getByLabel('Email').fill(credentials.user('buyer').username);
    await screen.getByLabel('Mật khẩu').fill('SaiMatKhau@1');
    await screen.getByRole('button', 'Đăng nhập').tap();

    await expect(screen.getByText('Xác thực không thành công')).toBeVisible();
    await expect(browser).toHaveURL('/login');
  });

  test('bỏ trống form thì báo lỗi từng ô', async ({ app, screen }) => {
    await app.open('/login');

    await screen.getByRole('button', 'Đăng nhập').tap();

    await expect(screen.getByText('Nhập email hợp lệ.')).toBeVisible();
    await expect(screen.getByText('Nhập mật khẩu.')).toBeVisible();
  });

  test('người bán đăng nhập thì vào trang tổng quan người bán', async ({ app, screen, browser }) => {
    const seller = credentials.user('seller');
    await app.open('/login');

    await screen.getByLabel('Email').fill(seller.username);
    await screen.getByLabel('Mật khẩu').fill(seller.password);
    await screen.getByRole('button', 'Đăng nhập').tap();

    await expect(browser).toHaveURL('/seller/dashboard', { timeout: 15_000 });
  });
});
