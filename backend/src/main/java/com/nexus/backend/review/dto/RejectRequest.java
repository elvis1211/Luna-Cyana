package com.nexus.backend.review.dto;

/** Body của POST /staff/review/requests/{id}/reject: lý do bắt buộc để Seller sửa và gửi lại. */
public record RejectRequest(String reason) {
}
