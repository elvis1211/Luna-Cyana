package com.nexus.backend.task.dto;

import com.fasterxml.jackson.annotation.JsonProperty;

/** Body của POST /api/v1/staff/tasks/claim-next: {"queue": "REVIEW"}. */
public record ClaimNextRequest(@JsonProperty("queue") String queue) {
}
