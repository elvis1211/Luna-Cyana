package com.nexus.backend.staffgroup.entity;

import java.io.Serializable;
import java.time.OffsetDateTime;
import jakarta.persistence.*;
import lombok.EqualsAndHashCode;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

/** Bảng identity.staff_group_member (khoá chính kép: user_id, group_code). */
@Entity
@Table(name = "staff_group_member", schema = "identity")
@Getter
@Setter
@NoArgsConstructor
public class StaffGroupMember {

    @EmbeddedId
    private StaffGroupMemberId id = new StaffGroupMemberId();

    /** Admin đã gán; null khi gán bởi migration V23. */
    @Column(name = "assigned_by")
    private Long assignedBy;

    @Column(name = "assigned_at", nullable = false)
    private OffsetDateTime assignedAt;

    @Embeddable
    @Getter
    @Setter
    @NoArgsConstructor
    @EqualsAndHashCode
    public static class StaffGroupMemberId implements Serializable {

        @Column(name = "user_id")
        private Long userId;

        @Column(name = "group_code", length = 30)
        private String groupCode;
    }
}
