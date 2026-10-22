package com.nexus.backend.auth.repository;

import com.nexus.backend.auth.entity.OtpCode;
import com.nexus.backend.auth.entity.OtpPurpose;
import java.time.OffsetDateTime;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.transaction.annotation.Transactional;

public interface OtpCodeRepository extends JpaRepository<OtpCode, Long> {

    /** Mã mới nhất còn chưa dùng (chưa kiểm tra hạn — service tự so expires_at). */
    Optional<OtpCode> findFirstByUserUserIdAndPurposeAndConsumedAtIsNullOrderByCreatedAtDesc(Long userId, OtpPurpose purpose);

    /** Mã gửi gần nhất bất kể trạng thái — dùng cho cooldown gửi lại. */
    Optional<OtpCode> findFirstByUserUserIdAndPurposeOrderByCreatedAtDesc(Long userId, OtpPurpose purpose);

    /** Số mã đã gửi từ mốc `since` — dùng cho hạn mức theo cửa sổ 24h. */
    long countByUserUserIdAndPurposeAndCreatedAtAfter(Long userId, OtpPurpose purpose, OffsetDateTime since);

    /** Vô hiệu các mã còn hiệu lực của user (gọi trước khi phát mã mới). */
    @Modifying
    @Transactional
    @Query("""
            update OtpCode o set o.consumedAt = :now
            where o.user.userId = :userId and o.purpose = :purpose and o.consumedAt is null
            """)
    int invalidateActive(@Param("userId") Long userId, @Param("purpose") OtpPurpose purpose, @Param("now") OffsetDateTime now);

    /**
     * Giữ chỗ 1 lượt thử TRƯỚC khi so mã. Một câu UPDATE nguyên tử nên nhiều request song song
     * cũng không thể thử quá `max` lần. Trả 0 = đã hết lượt (hoặc mã đã dùng).
     */
    @Modifying
    @Transactional
    @Query("""
            update OtpCode o set o.failedAttempts = o.failedAttempts + 1
            where o.otpId = :id and o.failedAttempts < :max and o.consumedAt is null
            """)
    int reserveAttempt(@Param("id") Long id, @Param("max") int max);

    /** Đánh dấu đã dùng. Trả 0 = đã bị dùng/hết hạn (chặn dùng 1 mã hai lần). */
    @Modifying
    @Transactional
    @Query("""
            update OtpCode o set o.consumedAt = :now
            where o.otpId = :id and o.consumedAt is null and o.expiresAt > :now
            """)
    int consume(@Param("id") Long id, @Param("now") OffsetDateTime now);
}
