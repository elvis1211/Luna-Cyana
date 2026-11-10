package com.nexus.backend.staffgroup.entity;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

/** Bảng identity.staff_group (5 mã cố định: SUPPORT, REVIEW, AUCTION, OPERATIONS, FINANCE — seed ở V23). */
@Entity
@Table(name = "staff_group", schema = "identity")
@Getter
@Setter
@NoArgsConstructor
public class StaffGroup {

    @Id
    @Column(name = "group_code", length = 30)
    private String groupCode;

    @Column(name = "group_name", nullable = false, length = 100)
    private String groupName;

    @Column(name = "description")
    private String description;
}
