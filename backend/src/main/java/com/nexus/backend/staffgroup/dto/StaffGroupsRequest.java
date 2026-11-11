package com.nexus.backend.staffgroup.dto;

import com.fasterxml.jackson.annotation.JsonProperty;
import java.util.List;

/** Body của PUT /api/v1/admin/staff/{userId}/groups. Rỗng/sai mã kiểm tra ở service (400 "Invalid staff group"). */
public record StaffGroupsRequest(@JsonProperty("staff_groups") List<String> staffGroups) {
}
