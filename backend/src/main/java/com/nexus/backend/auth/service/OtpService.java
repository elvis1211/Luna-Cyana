package com.nexus.backend.auth.service;

import com.nexus.backend.auth.repository.OtpCodeRepository;
import com.nexus.backend.common.exception.ApiException;
import com.nexus.backend.auth.entity.OtpCode;
import com.nexus.backend.auth.entity.OtpPurpose;
import com.nexus.backend.user.entity.User;
import java.security.SecureRandom;
import java.time.Duration;
import java.time.OffsetDateTime;
import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;

/**
 * Phát hành và kiểm tra OTP 6 chữ số.
 *
 * Lưu ý: lớp này CỐ Ý không đặt @Transactional — nó chạy trong transaction của AuthServiceImpl.
 * Các method có thể ném ApiException (400/429); bên gọi dùng noRollbackFor = ApiException.class
 * ở những chỗ cần giữ lại bộ đếm số lần nhập sai.
 */
@Service
public class OtpService {

    static final Duration TTL = Duration.ofMinutes(5);
    static final Duration RESEND_COOLDOWN = Duration.ofSeconds(60);
    static final Duration LIMIT_WINDOW = Duration.ofHours(24);
    /** Tối đa số mã được gửi trong LIMIT_WINDOW cho mỗi (user, purpose). */
    static final int MAX_SENDS_PER_WINDOW = 5;
    /** Tối đa số lần nhập một mã trước khi bị khoá mã đó (phải xin mã mới). */
    static final int MAX_ATTEMPTS = 5;

    static final String INVALID_OTP = "Invalid or expired OTP";

    private final OtpCodeRepository otpRepository;
    private final PasswordEncoder passwordEncoder;
    private final MailService mailService;
    private final SecureRandom random = new SecureRandom();

    public OtpService(OtpCodeRepository otpRepository, PasswordEncoder passwordEncoder, MailService mailService) {
        this.otpRepository = otpRepository;
        this.passwordEncoder = passwordEncoder;
        this.mailService = mailService;
    }

    /**
     * Tạo OTP mới, vô hiệu mã cũ và gửi email SAU KHI transaction commit (để không gửi mail
     * cho một tài khoản rồi sau đó bị rollback).
     * Ném 429 nếu gửi quá nhanh (cooldown 60s) hoặc quá hạn mức trong 24h.
     */
    public void issueAndSend(User user, OtpPurpose purpose) {
        OffsetDateTime now = OffsetDateTime.now();

        otpRepository.findFirstByUserUserIdAndPurposeOrderByCreatedAtDesc(user.getUserId(), purpose).ifPresent(last -> {
            long remainingMs = RESEND_COOLDOWN.toMillis() - Duration.between(last.getCreatedAt(), now).toMillis();
            if (remainingMs > 0) {
                long seconds = (remainingMs + 999) / 1000;
                throw new ApiException(HttpStatus.TOO_MANY_REQUESTS, "Please wait " + seconds + "s before requesting a new code");
            }
        });
        long sentInWindow = otpRepository.countByUserUserIdAndPurposeAndCreatedAtAfter(
                user.getUserId(), purpose, now.minus(LIMIT_WINDOW));
        if (sentInWindow >= MAX_SENDS_PER_WINDOW) {
            throw new ApiException(HttpStatus.TOO_MANY_REQUESTS, "24-hour limit exceeded");
        }

        otpRepository.invalidateActive(user.getUserId(), purpose, now);

        String code = String.format("%06d", random.nextInt(1_000_000));
        OtpCode otp = new OtpCode();
        otp.setUser(user);
        otp.setPurpose(purpose);
        otp.setCodeHash(passwordEncoder.encode(code));
        otp.setExpiresAt(now.plus(TTL));
        otp.setFailedAttempts(0);
        otp.setCreatedAt(now);
        otpRepository.save(otp);

        String to = user.getUserMail();
        String name = user.getUserName();
        Runnable send = () -> mailService.sendOtp(to, name, code, purpose, TTL.toMinutes());
        if (TransactionSynchronizationManager.isSynchronizationActive()) {
            TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
                @Override
                public void afterCommit() {
                    send.run();
                }
            });
        } else {
            send.run();
        }
    }

    /**
     * Kiểm tra mã. Sai/hết hạn => 400; nhập sai quá MAX_ATTEMPTS => 429.
     *
     * @param consume true = đánh dấu mã đã dùng khi đúng (dùng 1 lần); false = chỉ kiểm tra, mã vẫn còn dùng được
     */
    public void verify(User user, OtpPurpose purpose, String code, boolean consume) {
        OffsetDateTime now = OffsetDateTime.now();

        OtpCode otp = otpRepository
                .findFirstByUserUserIdAndPurposeAndConsumedAtIsNullOrderByCreatedAtDesc(user.getUserId(), purpose)
                .filter(o -> o.getExpiresAt().isAfter(now))
                .orElseThrow(() -> new ApiException(HttpStatus.BAD_REQUEST, INVALID_OTP));

        // Giữ chỗ lượt thử trước khi so mã để chặn dò mã song song
        if (otpRepository.reserveAttempt(otp.getOtpId(), MAX_ATTEMPTS) == 0) {
            throw new ApiException(HttpStatus.TOO_MANY_REQUESTS, "Too many failed attempts");
        }
        if (!passwordEncoder.matches(code, otp.getCodeHash())) {
            throw new ApiException(HttpStatus.BAD_REQUEST, INVALID_OTP);
        }
        if (consume && otpRepository.consume(otp.getOtpId(), now) == 0) {
            throw new ApiException(HttpStatus.BAD_REQUEST, INVALID_OTP);
        }
    }
}
