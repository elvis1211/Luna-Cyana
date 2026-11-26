// Khách xem phiên đấu giá — giống ví dụ mẫu: agent.act lái app, rồi kiểm tra bằng agent.assert + expect.
// Cần cấu hình model trong e2e.config.ts (agents.default).
import { describe, test } from '@e2e-dev/web';
import { expect } from 'e2e';

describe('phiên đấu giá (khách)', () => {
  test('mở chi tiết một lô đang đấu giá', async ({ app, agent, browser }) => {
    await app.open('/dau-gia');

    await agent.act('mở trang chi tiết của lô đấu giá đầu tiên trong danh sách');

    await expect(browser).toHaveURL(/\/dau-gia\/[^/]+$/);
    await agent.assert('trang hiển thị tên lô, giá hiện tại bằng VND và thời gian đếm ngược hoặc trạng thái phiên');
  });

  test('lọc phiên theo trạng thái sắp diễn ra', async ({ app, agent }) => {
    await app.open('/dau-gia');

    await agent.act('chọn tab trạng thái "Sắp diễn ra" trong bộ lọc phiên đấu giá');

    await agent.assert('danh sách chỉ còn các phiên sắp diễn ra, hoặc hiện thông báo không có phiên nào');
  });
});
