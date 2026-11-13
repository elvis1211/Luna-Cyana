# Sửa lỗi trang Staff REVIEW không nhận được sản phẩm đã gửi duyệt

## Context

Ảnh chụp màn hình hiển thị lỗi: `Không tải được hàng đợi. No static resource api/v1/staff/queues/REVIEW/tasks` — lỗi 404 của Spring Boot khi không có controller nào khớp URL.

**Nguyên nhân gốc:** Luồng seller nộp duyệt **đã hoạt động** (`SellerInventoryServiceImpl.submitReview` đặt `review_status=PENDING_REVIEW` và mở task `PRODUCT_REVIEW`/`PRODUCT_REVISION_REVIEW` trong hàng `ops.staff_task` queue REVIEW — `SellerInventoryServiceImpl.java:362-394`). Nhưng toàn bộ 5 API mà trang Staff REVIEW gọi **chưa từng tồn tại trong backend** (frontend đã xây hoàn chỉnh theo mock `reviewTaskMock.ts`):

1. `GET /api/v1/staff/queues/REVIEW/tasks` → 404 (lỗi trong ảnh)
2. `GET /api/v1/staff/review/requests/{id}` (trang chi tiết)
3. `POST /api/v1/staff/review/requests/{id}/approve`
4. `POST /api/v1/staff/review/requests/{id}/reject`
5. `GET /api/v1/staff/review/history` (Dashboard, Lịch sử duyệt)

(2 API claim/release `/staff/tasks/{id}/claim|release` đã có và hoạt động.)

**Hướng sửa:** xây backend endpoint khớp đúng contract frontend (types `frontend/src/types/reviewTask.ts`), tái dùng hạ tầng task sẵn có. **Không sửa gì frontend.**

## Thay đổi

### 1. Migration mới `backend/src/main/resources/db/migration/V28__review_history_task.sql`
Liên kết quyết định duyệt với task đã xử lý + chốt trường bị đổi lúc quyết định:
```sql
ALTER TABLE catalog.product_review_history
    ADD COLUMN task_id BIGINT REFERENCES ops.staff_task(task_id),
    ADD COLUMN changed_fields JSONB;
```

### 2. Module mới `backend/src/main/java/com/nexus/backend/review/`
**`controller/StaffReviewController.java`** — `@RequestMapping("/api/v1/staff")`:
- `GET /queues/{queue}/tasks` — `@PreAuthorize TASK.VIEW` (chỉ nhận queue=REVIEW)
- `GET /review/requests/{requestId}` — `TASK.VIEW`
- `POST /review/requests/{requestId}/approve` — `PRODUCT.APPROVE`
- `POST /review/requests/{requestId}/reject` — `PRODUCT.REJECT`
- `GET /review/history` — `TASK.VIEW`

SecurityConfig đã có `/api/v1/staff/**` → STAFF|ADMIN, không cần sửa.

**`dto/`** (record + `@JsonProperty` snake_case, theo style `StaffTaskResponse`): `ReviewQueueListResponse`, `ReviewRequestDetailResponse`, `ProductSnapshotResponse`, `ReviewHistoryListResponse`, `RejectRequest`. Khớp từng field với `frontend/src/types/reviewTask.ts`:
- **request_id** = `PublicId.format("REV", taskId)` (REV-101 ↔ TSK-101, đúng quy ước mock)
- **assignee_id** trả về **Long gốc** (KHÔNG "USR-007") — frontend so sánh `String(assignee_id) === String(user.user_id)`, auth trả `user_id` là số
- review.status: task OPEN→`PENDING_REVIEW`, IN_PROGRESS→`IN_REVIEW`, DONE→result
- product_id "PRD-xxx", pagination dùng `PaginationResponse` sẵn có

**`repository/StaffReviewRepository.java`** (JdbcTemplate SQL thẳng, theo style `StaffTaskRepository`):
- `searchQueue/countQueue`: `ops.staff_task` (queue=REVIEW) LEFT JOIN `product_revision` (EDIT) → `product` → `category`, `users` (assignee_name, seller_name), LATERAL ảnh bìa (`is_primary desc, display_order limit 1`); lọc status, keyword (mã REV hoặc tên sản phẩm ilike), inventory_type (`sales_channel`), request_type (`task_type`)
- Truy vấn chi tiết hồ sơ, danh sách ảnh, thống kê seller (`rating` + số sản phẩm APPROVED), lịch sử vòng gửi, `insertHistory`, trang history (lọc theo `reviewer_id` = người gọi, decided_from/to, keyword, result, request_type, inventory_type)

**`service/StaffReviewService.java`**:
- `queue(...)`: kiểm tra nhóm REVIEW qua `StaffTaskRepository.queuesWithGroupPermission` (403 WRONG_GROUP nếu không thuộc nhóm, trừ allScope/Admin — như `StaffTaskController`)
- `detail(...)`: snapshot CREATE từ product + ảnh + tổng tồn kho; snapshot EDIT từ payload JSONB revision; `current_version` = bản đang áp dụng; `changed_fields` so sánh 2 bản; `locked_criteria` port heuristic `lockedCriteriaFor` (`reviewCriteria.ts:69` — tiêu chí không có trường nào bị đổi thì khoá, chỉ EDIT); `submission_no` = số dòng history + 1
- `approve(userId, requestId)`: `staffTaskService.requireLease` (khoá task, 409 nếu hết lease) → CREATE: `review_status=APPROVED` + reviewed_by/at; EDIT: revision APPROVED + **apply payload vào product** (name, category, condition, brand, description, price, serial; totalQuantity cập nhật dòng inventory của seller) → `insertHistory` → `staffTaskService.complete(...,"APPROVED")` → audit `PRODUCT_APPROVED` → trả detail mới
- `reject(userId, requestId, reason)`: reason bắt buộc (400); CREATE: `REJECTED` + `reject_reason`; EDIT: revision REJECTED, product giữ nguyên → `insertHistory` + `complete("REJECTED")` → audit `PRODUCT_REJECTED`
- `history(...)`

**Mở rộng `ProductRevisionRepository`**: `findById`, `markApproved`, `markRejected`.

### 3. Test mới `backend/src/test/java/com/nexus/backend/review/StaffReviewFlowIntegrationTest.java`
Theo style `StaffTaskIntegrationTest` (@SpringBootTest, PostgreSQL local + Flyway):
1. Seller submit → queue OPEN có hồ sơ (đúng tên, CREATE, inventory_type, seller_name, submission_no=1) — **chính là bug trong ảnh**
2. Claim → queue IN_PROGRESS hiện assignee + status IN_REVIEW — **"cá nhân đang xử lý"**
3. Detail → đủ snapshot + task
4. Approve → product APPROVED, task DONE, có dòng history gắn task_id, queue rỗng
5. Reject: lý do trống → 400; reject xong seller nộp lại được → submission_no=2
6. EDIT flow: revision hiện type EDIT; approve áp payload vào product

## Xác minh
1. `cd backend && ./mvnw.cmd test -Dtest="StaffReviewFlowIntegrationTest,StaffTaskIntegrationTest,SellerInventoryUpdateTest"` (test mới pass, không hỏng test cũ)
2. E2E thủ công: chạy backend (cổng 5000) + `cd frontend && npm run dev`; đăng nhập seller → nộp sản phẩm duyệt; đăng nhập staff → "Hàng đợi chung" thấy hồ sơ ở tab "Chờ nhận", đếm đúng; "Nhận xử lý" → tab "Đang xử lý" + banner cá nhân; Duyệt/Từ chối; "Lịch sử duyệt" + Dashboard hiển thị.

## Files chính
- Mới: `review/controller/StaffReviewController.java`, `review/service/StaffReviewService.java`, `review/repository/StaffReviewRepository.java`, `review/dto/*.java`, `V28__review_history_task.sql`, test
- Sửa: `ProductRevisionRepository.java` (thêm 3 method đọc/đổi trạng thái)
- Không sửa frontend, không sửa SecurityConfig