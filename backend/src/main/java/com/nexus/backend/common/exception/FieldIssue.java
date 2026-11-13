package com.nexus.backend.common.exception;

/** Một lỗi của một trường dữ liệu, dùng trong response 422 (thiếu/không hợp lệ khi nộp duyệt). */
public record FieldIssue(String field, String message) {
}
