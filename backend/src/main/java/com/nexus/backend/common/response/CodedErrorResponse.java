package com.nexus.backend.common.response;

import java.util.Map;

/** Body lỗi có mã: {"code": "...", "message": "...", "details": {...}} (xem CodedApiException). */
public record CodedErrorResponse(String code, String message, Map<String, Object> details) {
}
