package com.nexus.backend.auth.service;

import com.nexus.backend.auth.entity.OtpPurpose;
import jakarta.mail.internet.MimeMessage;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.time.format.DateTimeFormatter;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import com.nexus.backend.admin.NotificationTemplateService;
import java.util.Map;
import org.springframework.beans.factory.annotation.Autowired;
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

    /** Mẫu Admin soạn (trang Mẫu thông báo); không có bean (test dựng tay) thì dùng nội dung mặc định */
    @Autowired(required = false)
    private NotificationTemplateService templates;

    /** Giờ Việt Nam cố định UTC+7 (không có giờ mùa hè) */
    private static final ZoneOffset VIETNAM = ZoneOffset.ofHours(7);

    public MailService(JavaMailSender mailSender,
                       @Value("${app.mail.from}") String from,
                       @Value("${app.mail.from-name:Luna Cyana}") String fromName) {
        this.mailSender = mailSender;
        this.from = from;
        this.fromName = fromName;
    }

    @Async
    public void sendOtp(String to, String code, OtpPurpose purpose, long validMinutes) {
        sendOtp(to, null, code, purpose, validMinutes);
    }

    /**
     * OTP xác thực email khi đăng ký dùng mẫu OTP_VERIFY Admin đang lưu; mẫu không dùng được (hoặc OTP đặt lại mật khẩu,
     * chưa có mẫu riêng) thì dùng nội dung mặc định bên dưới.
     */
    @Async
    public void sendOtp(String to, String userName, String code, OtpPurpose purpose, long validMinutes) {
        if (purpose == OtpPurpose.REGISTER && templates != null) {
            var rendered = templates.renderEmail("OTP_VERIFY", Map.of(
                    "user_name", userName == null ? "" : userName,
                    "otp_code", code,
                    "expires_minutes", String.valueOf(validMinutes)));
            if (rendered.isPresent()) {
                send(to, rendered.get().subject(), rendered.get().body(), "OTP (" + purpose + ")");
                return;
            }
        }
        String subject;
        String intro;
        switch (purpose) {
            case REGISTER -> {
                subject = "[" + fromName + "] Mã xác thực email của bạn";
                intro = "Cảm ơn bạn đã đăng ký tài khoản. Nhập mã dưới đây để xác thực email:";
            }
            case RESET_PASSWORD -> {
                subject = "[" + fromName + "] Mã đặt lại mật khẩu";
                intro = "Bạn vừa yêu cầu đặt lại mật khẩu. Nhập mã dưới đây để tạo mật khẩu mới:";
            }
            default -> throw new IllegalArgumentException("Unsupported OTP purpose: " + purpose);
        }
        String body = "Xin chào,\n\n"
                + intro + "\n\n"
                + "    " + code + "\n\n"
                + "Mã có hiệu lực trong " + validMinutes + " phút và chỉ dùng được một lần. "
                + "Tuyệt đối không chia sẻ mã này với bất kỳ ai, kể cả nhân viên " + fromName + ".\n"
                + "Nếu bạn không thực hiện yêu cầu này, hãy bỏ qua email.\n\n"
                + "Trân trọng,\n"
                + fromName;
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

    /** Email đã có đủ tiêu đề và nội dung (vd. render từ mẫu Admin), gửi nguyên văn. Lỗi gửi chỉ ghi log. */
    @Async
    public void sendRendered(String to, String subject, String body) {
        if (to == null || to.isBlank()) {
            return;
        }
        send(to, subject, body, "theo mẫu");
    }

    private void send(String to, String subject, String body, String kind) {
        try {
            MimeMessage message = mailSender.createMimeMessage();
            MimeMessageHelper helper = new MimeMessageHelper(message, false, "UTF-8");
            helper.setFrom(from, fromName);
            helper.setTo(to);
            helper.setSubject(subject);
            helper.setText(body, false);
            mailSender.send(message);
        } catch (Exception ex) {
            log.error("Không gửi được email {} tới {}: {}", kind, to, ex.getMessage(), ex);
        }
    }

    /** Email thông báo dạng văn bản (subject đã có tiền tố thương hiệu bên trong). Lỗi gửi chỉ ghi log. */
    @Async
    public void sendNotice(String to, String subject, String body) {
        if (to == null || to.isBlank()) {
            return;
        }
        try {
            MimeMessage message = mailSender.createMimeMessage();
            MimeMessageHelper helper = new MimeMessageHelper(message, false, "UTF-8");
            helper.setFrom(from, fromName);
            helper.setTo(to);
            helper.setSubject("[" + fromName + "] " + subject);
            helper.setText(body + "\n\nTrân trọng,\n" + fromName, false);
            mailSender.send(message);
        } catch (Exception ex) {
            log.error("Không gửi được email thông báo tới {}: {}", to, ex.getMessage(), ex);
        }
    }

    /** Báo seller phiên đã được duyệt và sẽ mở lúc startTime (hiển thị theo giờ Việt Nam, UTC+7). Lỗi gửi chỉ ghi log. */
    @Async
    public void sendAuctionApproved(String to, String sellerName, String auctionTitle, OffsetDateTime startTime) {
        String subject = "[" + fromName + "] Phiên đấu giá của bạn đã được duyệt";
        String greeting = sellerName == null || sellerName.isBlank() ? "Xin chào," : "Xin chào " + sellerName + ",";
        String opensAt = startTime.withOffsetSameInstant(VIETNAM)
                .format(DateTimeFormatter.ofPattern("HH:mm 'ngày' dd/MM/yyyy"));
        String body = greeting + "\n\n"
                + "Phiên đấu giá \"" + auctionTitle + "\" đã được duyệt và đã lên lịch.\n"
                + "Phiên sẽ mở nhận giá lúc " + opensAt + " (giờ Việt Nam).\n\n"
                + "Trân trọng,\n"
                + fromName;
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
