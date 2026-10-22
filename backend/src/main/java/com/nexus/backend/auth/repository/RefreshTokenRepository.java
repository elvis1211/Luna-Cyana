package com.nexus.backend.auth.repository;

import com.nexus.backend.auth.entity.RefreshToken;
import java.time.OffsetDateTime;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.transaction.annotation.Transactional;

public interface RefreshTokenRepository extends JpaRepository<RefreshToken, Long> {

    /**
     * Thu hồi refresh token nếu nó còn hiệu lực (chưa thu hồi, chưa hết hạn).
     * Trả về số dòng được cập nhật: 1 = thu hồi thành công, 0 = token không tồn tại / đã thu hồi / hết hạn.
     * Là MỘT câu UPDATE duy nhất nên an toàn khi 2 request cùng dùng một token (chỉ 1 request thắng).
     */
    @Modifying
    @Transactional
    @Query("""
            update RefreshToken t
            set t.revokedAt = :now
            where t.tokenHash = :hash and t.revokedAt is null and t.expiresAt > :now
            """)
    int revokeIfActive(@Param("hash") String hash, @Param("now") OffsetDateTime now);

    /** Thu hồi mọi refresh token còn hiệu lực của user (đăng xuất khỏi mọi thiết bị, vd: sau khi đặt lại mật khẩu). */
    @Modifying
    @Transactional
    @Query("""
            update RefreshToken t
            set t.revokedAt = :now
            where t.user.userId = :userId and t.revokedAt is null
            """)
    int revokeAllByUserId(@Param("userId") Long userId, @Param("now") OffsetDateTime now);
}
