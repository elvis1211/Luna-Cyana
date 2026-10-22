package com.nexus.backend.user.entity;

import java.math.BigDecimal;
import java.time.OffsetDateTime;
import jakarta.persistence.*;
import org.hibernate.annotations.DynamicInsert;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

/** Bảng identity.user_rating (khoá chính chính là user_id) */
@Entity
@Table(name = "user_rating", schema = "identity")
@DynamicInsert
@Getter
@Setter
@NoArgsConstructor
public class UserRating {

    @Id
    @Column(name = "user_id")
    private Long userId;

    @OneToOne(fetch = FetchType.LAZY, optional = false)
    @MapsId
    @JoinColumn(name = "user_id")
    private User user;

    @Column(name = "avg_score", nullable = false, precision = 3, scale = 2)
    private BigDecimal avgScore;

    @Column(name = "review_count", nullable = false)
    private Integer reviewCount;

    @Column(name = "updated_at", nullable = false)
    private OffsetDateTime updatedAt;
}
