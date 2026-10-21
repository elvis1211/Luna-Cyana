package com.nexus.backend.common.response;

/** Body dạng {"message": "..."} — dùng cho logout và mọi response lỗi (FE đọc field "message"). */
public record MessageResponse(String message) {
}
