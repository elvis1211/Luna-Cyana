package com.nexus.backend.role.entity;

import com.nexus.backend.user.entity.User;
import java.io.Serializable;
import jakarta.persistence.*;
import lombok.EqualsAndHashCode;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

/** Bảng identity.permission_user (khoá chính kép: permission_id, user_id) */
@Entity
@Table(name = "permission_user", schema = "identity")
@Getter
@Setter
@NoArgsConstructor
public class PermissionUser {

    @EmbeddedId
    private PermissionUserId id = new PermissionUserId();

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @MapsId("permissionId")
    @JoinColumn(name = "permission_id", nullable = false)
    private Permission permission;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @MapsId("userId")
    @JoinColumn(name = "user_id", nullable = false)
    private User user;

    @Embeddable
    @Getter
    @Setter
    @NoArgsConstructor
    @EqualsAndHashCode
    public static class PermissionUserId implements Serializable {

        @Column(name = "permission_id")
        private Long permissionId;

        @Column(name = "user_id")
        private Long userId;
    }
}
