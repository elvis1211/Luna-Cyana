package com.nexus.backend.common.response;

import com.nexus.backend.common.exception.FieldIssue;
import java.util.List;

/** Body 422: {"message": "...", "errors": [{"field": "...", "message": "..."}]}. */
public record ValidationErrorResponse(String message, List<FieldIssue> errors) {
}
