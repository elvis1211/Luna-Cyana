package com.nexus.backend.role.entity;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

/** Bảng identity.permission */
@Entity
@Table(name = "permission", schema = "identity")
@Getter
@Setter
@NoArgsConstructor
public class Permission {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "permission_id")
    private Long permissionId;

    @Column(name = "permission_name", nullable = false, length = 150)
    private String permissionName;

    @Column(name = "code", nullable = false, unique = true, length = 100)
    private String code;
}
