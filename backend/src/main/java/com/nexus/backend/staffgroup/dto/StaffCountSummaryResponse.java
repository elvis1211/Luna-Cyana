package com.nexus.backend.staffgroup.dto;

import com.fasterxml.jackson.annotation.JsonProperty;
import java.util.List;

/**
 * GET /api/v1/admin/staff/summary. total/active/locked tính trên tài khoản có role STAFF;
 * groups: mỗi nhóm Staff kèm số thành viên và số đang bị khoá (một Staff thuộc nhiều nhóm được đếm ở từng nhóm).
 */
public record StaffCountSummaryResponse(
        @JsonProperty("total") long total,
        @JsonProperty("active") long active,
        @JsonProperty("locked") long locked,
        @JsonProperty("groups") List<GroupCount> groups) {

    public record GroupCount(
            @JsonProperty("group_code") String groupCode,
            @JsonProperty("group_name") String groupName,
            @JsonProperty("total") long total,
            @JsonProperty("active") long active,
            @JsonProperty("locked") long locked) {
    }
}
