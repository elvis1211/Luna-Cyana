package com.nexus.backend.common.exception;

import java.util.List;
import org.springframework.http.HttpStatus;

/** 422 kèm danh sách lỗi theo từng trường. GlobalExceptionHandler trả {"message": "...", "errors": [{field, message}]}. */
public class FieldValidationException extends ApiException {

    private final List<FieldIssue> errors;

    public FieldValidationException(String message, List<FieldIssue> errors) {
        super(HttpStatus.UNPROCESSABLE_CONTENT, message);
        this.errors = List.copyOf(errors);
    }

    public List<FieldIssue> getErrors() {
        return errors;
    }
}
