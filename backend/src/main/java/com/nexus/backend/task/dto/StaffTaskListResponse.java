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
        return of(page, java.util.Map.of());
    }

    /** extras: tên người giữ và mốc hoạt động cuối theo task_id (S04: bảng Điều phối task của Admin) */
    public static StaffTaskListResponse of(StaffTaskService.StaffTaskPage page, java.util.Map<Long, StaffTaskService.TaskExtra> extras) {
        return new StaffTaskListResponse(page.items().stream().map(t -> StaffTaskResponse.of(t, extras.get(t.taskId()))).toList(),
                PaginationResponse.of(page.page(), page.size(), page.total()));
    }
}
