package com.nexus.backend.role.entity;

import com.nexus.backend.user.entity.User;
import java.io.Serializable;
import jakarta.persistence.*;
import lombok.EqualsAndHashCode;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

/** Bảng identity.role_user (khoá chính kép: role_id, user_id) */
@Entity
@Table(name = "role_user", schema = "identity")
@Getter
@Setter
@NoArgsConstructor
public class RoleUser {

    @EmbeddedId
    private RoleUserId id = new RoleUserId();

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @MapsId("roleId")
    @JoinColumn(name = "role_id", nullable = false)
    private Role role;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @MapsId("userId")
    @JoinColumn(name = "user_id", nullable = false)
    private User user;

    @Embeddable
    @Getter
    @Setter
    @NoArgsConstructor
    @EqualsAndHashCode
    public static class RoleUserId implements Serializable {

        @Column(name = "role_id")
        private Long roleId;

        @Column(name = "user_id")
        private Long userId;
    }
}
