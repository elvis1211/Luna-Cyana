// Ví người mua — dùng phiên 'buyer' đã lưu ở tests/auth.setup.e2e.ts (không phải đăng nhập lại).
// Cần cấu hình model trong e2e.config.ts (agents.default).
import { describe, test } from '@e2e-dev/web';
import { expect } from 'e2e';

describe('ví người mua', { session: 'buyer' }, () => {
  test('mở thẳng trang ví khi đã đăng nhập', async ({ app, screen }) => {
    await app.open('/buyer/wallet');

    await expect(screen.getByRole('heading', 'Ví của tôi')).toBeVisible();
    await expect(screen.getByRole('heading', 'Nạp tiền vào ví')).toBeVisible();
  });

  test('nhập số tiền nạp thì hiện số tiền đã chọn', async ({ app, agent }) => {
    await app.open('/buyer/wallet');

    await agent.act('nhập số tiền nạp {amount} VND vào ô số tiền trong phần "Nạp tiền vào ví", chưa bấm thanh toán', {
      params: { amount: '500000' },
    });

    await agent.assert('phần "Nạp tiền vào ví" đang hiển thị số tiền 500.000 (VND)');
  });
});
