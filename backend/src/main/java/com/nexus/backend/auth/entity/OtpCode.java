package com.nexus.backend.auth.entity;

import com.nexus.backend.user.entity.User;
import jakarta.persistence.*;
import java.time.OffsetDateTime;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;
import org.hibernate.annotations.DynamicInsert;

/**
 * Bảng identity.otp_code — mỗi lần gửi OTP là một dòng (giữ lại cả dòng đã dùng/hết hạn
 * để tính cooldown và hạn mức gửi lại trong 24h). Mã OTP chỉ lưu dạng hash (bcrypt).
 */
@Entity
@Table(name = "otp_code", schema = "identity")
@DynamicInsert
@Getter
@Setter
@NoArgsConstructor
public class OtpCode {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "otp_id")
    private Long otpId;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "user_id", nullable = false)
    private User user;

    @Enumerated(EnumType.STRING)
    @Column(name = "purpose", nullable = false, length = 20)
    private OtpPurpose purpose;

    @Column(name = "code_hash", nullable = false, length = 255)
    private String codeHash;

    @Column(name = "expires_at", nullable = false)
    private OffsetDateTime expiresAt;

    /** Số lần đã thử nhập mã này (kể cả lần đúng). Chạm mức tối đa => 429. */
    @Column(name = "failed_attempts", nullable = false)
    private int failedAttempts;

    /** Có giá trị = mã đã dùng hoặc đã bị thay bằng mã mới. */
    @Column(name = "consumed_at")
    private OffsetDateTime consumedAt;

    @Column(name = "created_at", nullable = false)
    private OffsetDateTime createdAt;
}
