package com.nexus.backend.common.exception;

import org.springframework.http.HttpStatus;

/** Lỗi nghiệp vụ có sẵn HTTP status; GlobalExceptionHandler sẽ chuyển thành {"message": "..."}. */
public class ApiException extends RuntimeException {

    private final HttpStatus status;

    public ApiException(HttpStatus status, String message) {
        super(message);
        this.status = status;
    }

    public HttpStatus getStatus() {
        return status;
    }

    public static ApiException unauthorized(String message) {
        return new ApiException(HttpStatus.UNAUTHORIZED, message);
    }
}
