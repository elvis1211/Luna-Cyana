package com.nexus.backend.auth.service;

import com.nexus.backend.auth.entity.OtpPurpose;
import jakarta.mail.internet.MimeMessage;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.time.format.DateTimeFormatter;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.mail.javamail.MimeMessageHelper;
import org.springframework.scheduling.annotation.Async;
import org.springframework.stereotype.Service;

/**
 * Gửi email. Chạy bất đồng bộ (@Async) để API không phải chờ SMTP; nếu gửi lỗi chỉ ghi log,
 * người dùng bấm "Resend OTP" để gửi lại.
 *
 * Tài khoản SMTP cấu hình ở application.yml (spring.mail.username / spring.mail.password).
 */
@Service
public class MailService {

    private static final Logger log = LoggerFactory.getLogger(MailService.class);

    private final JavaMailSender mailSender;
    private final String from;
    private final String fromName;

    public MailService(JavaMailSender mailSender,
                       @Value("${app.mail.from}") String from,
                       @Value("${app.mail.from-name:Nexus Auction}") String fromName) {
        this.mailSender = mailSender;
        this.from = from;
        this.fromName = fromName;
    }

    @Async
    public void sendOtp(String to, String code, OtpPurpose purpose, long validMinutes) {
        String subject;
        String intro;
        switch (purpose) {
            case REGISTER -> {
                subject = "[" + fromName + "] Verify your email";
                intro = "Use this code to verify your email address:";
            }
            case RESET_PASSWORD -> {
                subject = "[" + fromName + "] Reset your password";
                intro = "Use this code to reset your password:";
            }
            default -> throw new IllegalArgumentException("Unsupported OTP purpose: " + purpose);
        }
        String body = intro + "\n\n"
                + "    " + code + "\n\n"
                + "This code is valid for " + validMinutes + " minutes. "
                + "Never share it with anyone.\n"
                + "If you did not request this, you can safely ignore this email.\n\n"
                + "— " + fromName;
        try {
            MimeMessage message = mailSender.createMimeMessage();
            MimeMessageHelper helper = new MimeMessageHelper(message, false, "UTF-8");
            helper.setFrom(from, fromName);
            helper.setTo(to);
            helper.setSubject(subject);
            helper.setText(body, false);
            mailSender.send(message);
        } catch (Exception ex) {
            // Không ném lỗi ra ngoài: đang chạy ở luồng async, và không được làm hỏng luồng đăng ký/quên mật khẩu
            log.error("Không gửi được email OTP ({}) tới {}: {}", purpose, to, ex.getMessage(), ex);
        }
    }

    /** Báo seller phiên đã được duyệt và sẽ mở lúc startTime (hiển thị theo UTC). Lỗi gửi chỉ ghi log. */
    @Async
    public void sendAuctionApproved(String to, String sellerName, String auctionTitle, OffsetDateTime startTime) {
        String subject = "[" + fromName + "] Your auction has been approved";
        String greeting = sellerName == null || sellerName.isBlank() ? "Hello," : "Hello " + sellerName + ",";
        String body = greeting + "\n\n"
                + "Your auction \"" + auctionTitle + "\" has been approved and is now scheduled.\n"
                + "It will open for bidding at "
                + startTime.withOffsetSameInstant(ZoneOffset.UTC).format(DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm")) + " UTC.\n\n"
                + "— " + fromName;
        try {
            MimeMessage message = mailSender.createMimeMessage();
            MimeMessageHelper helper = new MimeMessageHelper(message, false, "UTF-8");
            helper.setFrom(from, fromName);
            helper.setTo(to);
            helper.setSubject(subject);
            helper.setText(body, false);
            mailSender.send(message);
        } catch (Exception ex) {
            // Không ném lỗi ra ngoài: đang chạy ở luồng async và không được ảnh hưởng việc duyệt đã lưu
            log.error("Không gửi được email duyệt phiên tới {}: {}", to, ex.getMessage(), ex);
        }
    }
}
