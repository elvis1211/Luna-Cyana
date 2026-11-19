# SCRUM-541 — API lịch sử duyệt REVIEW

> Thực hiện trực tiếp theo superpowers:executing-plans, kiểm chứng bằng TDD và review toàn nhánh trước khi push.

**Goal:** Staff REVIEW đọc lịch sử quyết định của chính mình qua API thật.

**Architecture:** Mở rộng StaffReviewController và StaffReviewService; sử dụng truy vấn StaffReviewRepository và DTO đã có, không tạo luồng duyệt mới. Phạm vi cá nhân khớp mô tả Jira, DTO và frontend listMyReviewHistory; không mở rộng thành lịch sử cả nhóm.

**Tech Stack:** Spring Boot, JDBC PostgreSQL, MockMvc, JUnit, Newman.

**Spec:** SCRUM-541 trên Jira; docs/Sprint rules/Sprint_5.md; frontend/src/types/reviewTask.ts.

## Ràng buộc

- GET /api/v1/staff/review/history; PRODUCT.REVIEW; kiểm tra lại quyền nhóm trong DB.
- Giữ nguyên DTO, UI, README và migration cũ.
- page bắt đầu 1, size mặc định 20, tối đa 100; mới nhất trước, history_id giảm dần khi trùng giờ.
- Tham số frontend: decided_from (bao gồm), decided_to (không bao gồm), keyword, result, request_type, inventory_type.
- Không nhận reviewer_id để mở rộng quyền xem. ALL không biến lịch sử cá nhân thành lịch sử toàn nhóm.

## Review focus

- Quyền cũ trong token sau đổi nhóm: DB phải chặn.
- Nhiều quyết định cùng thời điểm: trang không trùng/lọt dòng.
- Từ khoá chứa %, _, dấu gạch chéo: tìm literal, không wildcard tuỳ ý.
- Kho nhiều dòng inventory: không nhân bản lịch sử.
- Biên ngày và tham số sai: trả 400, không 500 hay lọt dữ liệu người khác.

## Task 1: Endpoint, mapping và phân quyền

Files: StaffReviewController.java, StaffReviewService.java, StaffReviewRepository.java; test ReviewHistoryIntegrationTest.java.

- [x] Viết MockMvc integration test cho quyết định thật approve/reject, isolation, permission, filters, pagination và validation.
- [x] Chạy test trước, xác nhận endpoint thiếu trả 404.
- [x] Thêm listHistory vào service và GET endpoint; map DTO hiện có, không đổi write path.
- [x] Kiểm thử trên PostgreSQL riêng với transaction rollback, chạy toàn bộ Maven suite.

## Task 2: Kiểm chứng và bàn giao

- [x] Chạy Newman Staff matrix trên DB QA riêng, không seed vào database người dùng.
- [x] Review diff, kiểm tra main mới nhất, không conflict, không kèm secret/artifact.
- [x] Commit và push nhánh scrum-541; trả commit và bằng chứng test để người dùng tạo MR.

## Kết quả kiểm chứng

- 25 ca kiểm thử mới tái hiện 404 trước khi triển khai; 41 test module REVIEW và 542 test toàn backend đạt, không skip.
- Newman: 93 request, 134 assertion đạt.
- HTTP thật trên DB QA: REVIEW trả 200 với 2 quyết định đã lưu; SUPPORT trả 403.
- Review độc lập không phát hiện điểm chặn trong phần thay đổi. DTO, frontend, README và migration giữ nguyên.
- changed_fields được đọc theo dữ liệu đã lưu; ticket này không bổ sung capture thay đổi vào luồng quyết định cũ.
