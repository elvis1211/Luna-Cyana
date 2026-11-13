-- Migration (S-05): API duyệt/từ chối sản phẩm của Staff REVIEW.
-- Mỗi quyết định ghi 1 dòng catalog.product_review_history (V26); thêm cột để liên kết dòng này với task
-- đã xử lý (Lịch sử duyệt, các vòng gửi của hồ sơ) và chốt danh sách trường bị đổi tại thời điểm quyết định
-- (sau khi duyệt bản sửa thì product đã áp dụng payload, không so lại được). Chỉ thêm cột, không sửa V1-V27.

ALTER TABLE catalog.product_review_history
    ADD COLUMN task_id        BIGINT REFERENCES ops.staff_task(task_id),
    ADD COLUMN changed_fields JSONB;

-- Tra cứu quyết định theo task (một task quyết định đúng một lần).
CREATE INDEX idx_product_review_history_task ON catalog.product_review_history (task_id) WHERE task_id IS NOT NULL;
