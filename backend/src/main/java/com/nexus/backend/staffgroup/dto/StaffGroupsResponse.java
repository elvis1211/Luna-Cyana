package com.nexus.backend.staffgroup.dto;

import com.fasterxml.jackson.annotation.JsonProperty;
import java.util.List;

public record StaffGroupsResponse(
        @JsonProperty("user_id") String userId,
        @JsonProperty("staff_groups") List<String> staffGroups,
        @JsonProperty("released_tasks") int releasedTasks) {
}
