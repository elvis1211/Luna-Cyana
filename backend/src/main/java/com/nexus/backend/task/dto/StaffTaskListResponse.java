package com.nexus.backend.task.dto;

import com.fasterxml.jackson.annotation.JsonProperty;
import com.nexus.backend.common.response.PaginationResponse;
import com.nexus.backend.task.service.StaffTaskService;
import java.util.List;

/** Danh sách task kèm phân trang (page bắt đầu từ 1). */
public record StaffTaskListResponse(
        @JsonProperty("data") List<StaffTaskResponse> data,
        @JsonProperty("pagination") PaginationResponse pagination) {

    public static StaffTaskListResponse of(StaffTaskService.StaffTaskPage page) {
        return new StaffTaskListResponse(page.items().stream().map(StaffTaskResponse::of).toList(),
                PaginationResponse.of(page.page(), page.size(), page.total()));
    }
}
