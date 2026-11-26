// Tổng quan người bán — dùng phiên 'seller' đã lưu ở tests/auth.setup.e2e.ts.
// Cần cấu hình model trong e2e.config.ts (agents.default).
import { describe, test } from '@e2e-dev/web';
import { expect } from 'e2e';

describe('tổng quan người bán', { session: 'seller' }, () => {
  test('mở danh sách việc cần làm từ tổng quan', async ({ app, agent, screen }) => {
    await app.open('/seller/dashboard');

    await agent.act('cuộn tới phần "Việc cần làm"');

    await expect(screen.getByRole('heading', 'Việc cần làm')).toBeVisible();
    await agent.assert('phần "Việc cần làm" liệt kê công việc hoặc báo không có việc nào');
  });

  test('đi tới kho hàng từ menu người bán', async ({ app, agent, browser }) => {
    await app.open('/seller/dashboard');

    await agent.act('mở trang kho hàng (inventory) từ menu người bán');

    await expect(browser).toHaveURL('/seller/inventory');
  });
});
