package com.nexus.backend.common.exception;

import java.util.Map;
import org.springframework.http.HttpStatus;

/**
 * Lỗi nghiệp vụ kèm mã máy đọc được, trả về {"code": "...", "message": "...", "details": {...}}
 * (FE đọc code qua codeFrom() trong httpClient.ts). Vẫn là ApiException nên nơi bắt ApiException không phải đổi.
 */
public class CodedApiException extends ApiException {

    private final String code;
    private final Map<String, Object> details;

    public CodedApiException(HttpStatus status, String code, String message, Map<String, Object> details) {
        super(status, message);
        this.code = code;
        this.details = details == null ? Map.of() : details;
    }

    public String getCode() {
        return code;
    }

    public Map<String, Object> getDetails() {
        return details;
    }
}
