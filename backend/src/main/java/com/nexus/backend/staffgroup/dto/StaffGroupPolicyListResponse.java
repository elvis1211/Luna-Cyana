package com.nexus.backend.staffgroup.dto;

import com.fasterxml.jackson.annotation.JsonProperty;
import java.util.List;

/**
 * GET /api/v1/admin/staff-groups: các nhóm Staff (identity.staff_group) kèm quyền và phạm vi đang gán
 * (identity.group_permission), để trang Phân quyền hiển thị ma trận. Chỉ đọc.
 */
public record StaffGroupPolicyListResponse(@JsonProperty("groups") List<Group> groups) {

    public record Group(
            @JsonProperty("group_code") String groupCode,
            @JsonProperty("group_name") String groupName,
            @JsonProperty("description") String description,
            @JsonProperty("member_count") long memberCount,
            @JsonProperty("active_count") long activeCount,
            /** ALL nếu có ít nhất một quyền mang phạm vi ALL, ngược lại ASSIGNED. Chi tiết từng quyền ở permission_scopes. */
            @JsonProperty("scope") String scope,
            /** Mã quyền đang gán cho nhóm. */
            @JsonProperty("permissions") List<String> permissions,
            @JsonProperty("permission_scopes") List<PermissionScope> permissionScopes,
            /** Không giới hạn số task giữ cùng lúc (spec S-03), nên luôn null. */
            @JsonProperty("max_concurrent_tasks") Integer maxConcurrentTasks) {
    }

    public record PermissionScope(
            @JsonProperty("code") String code,
            @JsonProperty("name") String name,
            @JsonProperty("scope") String scope) {
    }
}
