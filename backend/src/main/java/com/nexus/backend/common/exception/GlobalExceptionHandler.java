package com.nexus.backend.common.exception;

import com.nexus.backend.common.response.CodedErrorResponse;
import com.nexus.backend.common.response.MessageResponse;
import com.nexus.backend.common.response.ValidationErrorResponse;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.validation.FieldError;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.method.annotation.MethodArgumentTypeMismatchException;
import org.springframework.web.multipart.MaxUploadSizeExceededException;
import org.springframework.web.multipart.MultipartException;

/** Gom lỗi về một dạng duy nhất {"message": "..."} để FE hiển thị (xem messageFrom() trong httpClient.ts). */
@RestControllerAdvice
public class GlobalExceptionHandler {

    /** Lỗi nghiệp vụ có mã (vd BUY_NOW_CONFIRM_REQUIRED): giữ message như cũ, thêm code và details. */
    @ExceptionHandler(CodedApiException.class)
    public ResponseEntity<CodedErrorResponse> handleCoded(CodedApiException ex) {
        return ResponseEntity.status(ex.getStatus()).contentType(MediaType.APPLICATION_JSON)
                .body(new CodedErrorResponse(ex.getCode(), ex.getMessage(), ex.getDetails()));
    }

    @ExceptionHandler(ApiException.class)
    public ResponseEntity<MessageResponse> handleApi(ApiException ex) {
        // Ghi rõ JSON: request SSE gửi Accept: text/event-stream, không thì không chọn được converter cho body lỗi
        return ResponseEntity.status(ex.getStatus()).contentType(MediaType.APPLICATION_JSON).body(new MessageResponse(ex.getMessage()));
    }

    /** 422 kèm danh sách lỗi theo từng trường (nộp duyệt thiếu dữ liệu bắt buộc). */
    @ExceptionHandler(FieldValidationException.class)
    public ResponseEntity<ValidationErrorResponse> handleFieldValidation(FieldValidationException ex) {
        return ResponseEntity.status(ex.getStatus()).contentType(MediaType.APPLICATION_JSON)
                .body(new ValidationErrorResponse(ex.getMessage(), ex.getErrors()));
    }

    /** @Valid thất bại -> 400, lấy message của lỗi đầu tiên (đặt trong annotation của DTO). */
    @ExceptionHandler(MethodArgumentNotValidException.class)
    public ResponseEntity<MessageResponse> handleValidation(MethodArgumentNotValidException ex) {
        String message = ex.getBindingResult().getFieldErrors().stream()
                .findFirst()
                .map(FieldError::getDefaultMessage)
                .orElse("Invalid input data");
        return ResponseEntity.status(HttpStatus.BAD_REQUEST).body(new MessageResponse(message));
    }

    /** Body không phải JSON hợp lệ / thiếu body -> 400. */
    @ExceptionHandler(HttpMessageNotReadableException.class)
    public ResponseEntity<MessageResponse> handleUnreadable(HttpMessageNotReadableException ex) {
        return ResponseEntity.status(HttpStatus.BAD_REQUEST).body(new MessageResponse("Invalid input data"));
    }

    /** Query param sai kiểu (vd: min_price=abc) -> 400, không lộ stack trace. */
    @ExceptionHandler(MethodArgumentTypeMismatchException.class)
    public ResponseEntity<MessageResponse> handleTypeMismatch(MethodArgumentTypeMismatchException ex) {
        return ResponseEntity.status(HttpStatus.BAD_REQUEST).body(new MessageResponse("Invalid parameter: " + ex.getName()));
    }

    /** Upload vượt spring.servlet.multipart.max-file-size / max-request-size -> 413 (xảy ra trước khi vào controller). */
    @ExceptionHandler(MaxUploadSizeExceededException.class)
    public ResponseEntity<MessageResponse> handleUploadTooLarge(MaxUploadSizeExceededException ex) {
        return ResponseEntity.status(413).body(new MessageResponse("File too large (max 2 MB per photo)"));
    }

    /** Request multipart hỏng / không đọc được -> 400. (MaxUploadSizeExceededException có handler riêng ở trên.) */
    @ExceptionHandler(MultipartException.class)
    public ResponseEntity<MessageResponse> handleMultipart(MultipartException ex) {
        return ResponseEntity.status(HttpStatus.BAD_REQUEST).body(new MessageResponse("Invalid multipart request"));
    }
}
