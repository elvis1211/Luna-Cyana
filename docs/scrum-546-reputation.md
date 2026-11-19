# SCRUM-546 — sổ điểm uy tín

Phạm vi: REP-01..07, chỉ lưu điểm và API đọc. Không có ngưỡng cảnh báo/khoá, giới hạn điểm, API sửa điểm công khai hay tự gắn thưởng/phạt vào đơn hàng/ký gửi. Sprint này S-27 là nơi đầu tiên gọi trừ điểm.

## Chữ ký chốt cho S-27

```java
ReputationService.ChangeResult changeScore(
    Long userId, ReputationRole role, int delta, String reason,
    String referenceType, String referenceId, String eventKey);
```

Package `com.nexus.backend.reputation`; role là `ReputationRole.BUYER` hoặc `SELLER`.

Ví dụ tích hợp trong **transaction của job S-27** sau khi xác định đúng người thắng vi phạm:

```java
reputationService.changeScore(
    winnerId, ReputationRole.BUYER, -20, "WINNER_PAYMENT_OVERDUE",
    "AUCTION", PublicId.format(PublicId.AUCTION, auctionId),
    "WINNER_PAYMENT_OVERDUE:" + auctionId);
```

- `Propagation.MANDATORY`: gọi ngoài transaction bị từ chối; nơi gọi rollback thì điểm và lịch sử cùng rollback.
- `delta` là số nguyên khác 0; truyền số âm để trừ. Không áp trần/sàn hay ngưỡng REP-08 chưa chốt.
- `reason`, `referenceType`, `referenceId`, `eventKey` bắt buộc, không được rỗng. `referenceType` viết hoa, ví dụ AUCTION/ORDER; `referenceId` là mã đối tượng. Giới hạn độ dài lần lượt 1000/30/100/150 ký tự.
- `eventKey` ổn định cho cùng **một sự kiện nghiệp vụ**, không dùng UUID mới mỗi lần job chạy lại. Duy nhất trong `(userId, role, eventKey)`.
- Gọi lại cùng payload trả cùng dòng lịch sử, `created=false`, không đổi điểm. Cùng key nhưng khác delta/lý do/đối tượng trả 409; không âm thầm bỏ qua lỗi tích hợp.
- Kết quả gồm `history` (điểm trước/sau, mã REP-xxx, lý do, đối tượng, thời gian) và `created`. Điểm sau trong kết quả retry là điểm của sự kiện gốc, không phải điểm mới nhất nếu đã có sự kiện khác.
- Không gọi hàm cho các mức +2/−10/−30 theo sự kiện ở sprint này. Ví dụ trên chỉ mô tả hợp đồng; task này không sửa job tịch thu cọc.

## Database

Migration **V31__role_reputation_ledger.sql**:

- `identity.reputation_score`: khoá `(user_id, role)`, `initial_score`, `score`, thời gian tạo/cập nhật. Mặc định 100 cho mỗi vai trò.
- `identity.reputation_history`: delta, lý do, đối tượng, event key, điểm trước/sau, thời gian UTC. UNIQUE event key theo user/role, CHECK bảo đảm `score_after=score_before+delta`.
- Trigger chặn UPDATE/DELETE/TRUNCATE lịch sử. Không xoá audit/lịch sử để đặt lại dữ liệu; dùng DB phát triển mới. Tài khoản có lịch sử không thể bị xoá cứng làm mất sổ điểm.
- Backfill theo vai trò BUYER/SELLER thật trong `role_user`. Nếu installation có cột `identity.users.reputation_score` hợp lệ thì giữ số đó làm initial_score và score; thiếu/null thì 100.
- Schema main hiện tại **không có** cột reputation_score thật; trường cùng tên ở màn REVIEW trước đây lấy từ `users.rating`. Không chuyển rating thang 5 hoặc `user_rating.avg_score` thành điểm uy tín và không thay hai cột này.
- Khi thêm vai trò Buyer/Seller vào user mới hoặc user hiện có, trigger tạo sổ điểm. Xoá rồi gán lại vai trò không reset điểm đã tích luỹ.

## API đọc của chính mình

`GET /api/v1/reputation/me?role=SELLER&page=1&size=20`

- Chỉ Buyer/Seller; khách 401, Staff/Admin không có vai trò phù hợp 403. Kiểm tra cả role trên token lẫn role đang gán trong DB.
- Lấy owner từ JWT, không nhận ID người khác. Không có API `/reputation/{userId}` hay endpoint ghi điểm công khai.
- `role` tuỳ chọn (BUYER/SELLER). Bỏ trống trả các sổ điểm mình sở hữu và lịch sử của các vai trò đó; role mình không sở hữu trả 403.
- `page` bắt đầu 1, `size` từ 1..100; giá trị không hợp lệ trả 400. Lịch sử mới nhất trước theo `created_at DESC, history_id DESC`, đọc cùng snapshot với điểm và tổng số.

Ví dụ response:

```json
{
  "scores": [{"role":"BUYER","initial_score":100,"score":80,"updated_at":"2026-11-19T11:00:00Z"}],
  "history": [{"history_id":"REP-001","role":"BUYER","delta":-20,"reason":"WINNER_PAYMENT_OVERDUE","reference_type":"AUCTION","reference_id":"AUC-042","score_before":100,"score_after":80,"created_at":"2026-11-19T11:00:00Z"}],
  "pagination": {"page":1,"size":20,"total_items":1,"total_pages":1}
}
```

Chưa thay UI trang Seller trong task backend này. Trang đó có thể dùng `role=SELLER` thay nguồn mock/hồ sơ công khai hiện tại.

## Kiểm thử

Trên DB PostgreSQL QA riêng, cấp `SPRING_DATASOURCE_URL`, `SPRING_DATASOURCE_USERNAME`, `SPRING_DATASOURCE_PASSWORD`, profile dev.

- `ReputationContractIntegrationTest`: khởi tạo, rating không đổi, quyền và phân trang.
- Đặt `REPUTATION_TEST_DB_URL` bằng URL DB QA để bật `ReputationMutationIntegrationTest` (ghi fixture có lịch sử chỉ thêm): transaction bắt buộc, rollback, retry, role tách biệt, hai thread và quyền đọc lịch sử.
- `REPUTATION_MIGRATION_TEST_DB_URL` phải là **một DB rỗng khác**, tạo mới mỗi lần chạy, cho `ReputationMigrationTest`: V30 → thêm cột legacy + dữ liệu → V31, kiểm tra giữ điểm cũ và rating.
- Chạy lại Newman Staff matrix theo `docs/staff-testing.md` trước khi merge.

Jira: SCRUM-546. Phụ thuộc đầu ra: S-27.
