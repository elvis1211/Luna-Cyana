package com.nexus.backend.auction;

import static org.junit.jupiter.api.Assertions.assertDoesNotThrow;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.nexus.backend.auction.event.AuctionApprovedEvent;
import com.nexus.backend.auction.event.AuctionApprovedListener;
import com.nexus.backend.auth.service.MailService;
import jakarta.mail.Session;
import jakarta.mail.internet.MimeMessage;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.Properties;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.mail.MailSendException;
import org.springframework.mail.javamail.JavaMailSender;

/** Listener gửi mail cho seller và MailService.sendAuctionApproved: thành công, thiếu seller, lỗi gửi. */
class AuctionApprovedNotificationTest {

    private static final OffsetDateTime START = OffsetDateTime.of(2030, 1, 2, 10, 30, 0, 0, ZoneOffset.UTC);

    private AuctionApprovedEvent event(String email) {
        return new AuctionApprovedEvent(10L, 9L, START.minusDays(1), "Rolex", START, 5L, "shop", email);
    }

    @Test
    @DisplayName("Listener gọi gửi mail cho seller")
    void listenerSendsMail() {
        MailService mail = mock(MailService.class);
        new AuctionApprovedListener(mail).onAuctionApproved(event("shop@example.com"));
        verify(mail).sendAuctionApproved("shop@example.com", "shop", "Rolex", START);
    }

    @Test
    @DisplayName("Không có seller/email: không gửi, không lỗi")
    void listenerWithoutSeller() {
        MailService mail = mock(MailService.class);
        assertDoesNotThrow(() -> new AuctionApprovedListener(mail).onAuctionApproved(event(null)));
        verify(mail, never()).sendAuctionApproved(anyString(), any(), any(), any());
    }

    @Test
    @DisplayName("Mail ném lỗi: listener nuốt lỗi")
    void listenerSwallowsFailure() {
        MailService mail = mock(MailService.class);
        doThrow(new RuntimeException("smtp down")).when(mail).sendAuctionApproved(anyString(), any(), any(), any());
        assertDoesNotThrow(() -> new AuctionApprovedListener(mail).onAuctionApproved(event("shop@example.com")));
    }

    @Test
    @DisplayName("MailService: nội dung nêu tên phiên và giờ bắt đầu")
    void mailContainsTitleAndStart() throws Exception {
        JavaMailSender sender = mock(JavaMailSender.class);
        MimeMessage message = new MimeMessage(Session.getInstance(new Properties()));
        when(sender.createMimeMessage()).thenReturn(message);
        new MailService(sender, "no-reply@example.com", "Luna System")
                .sendAuctionApproved("shop@example.com", "shop", "Rolex", START);
        verify(sender).send(eq(message));
        message.saveChanges();
        String content = (String) message.getContent();
        assertTrue(content.contains("Rolex"));
        // START là 10:30 UTC => 17:30 giờ Việt Nam
        assertTrue(content.contains("17:30 ngày 02/01/2030 (giờ Việt Nam)"));
        assertTrue(message.getSubject().contains("Phiên đấu giá của bạn đã được duyệt"));
        assertEquals("shop@example.com", message.getAllRecipients()[0].toString());
    }

    @Test
    @DisplayName("MailService: SMTP lỗi chỉ ghi log, không ném ra ngoài")
    void mailFailureIsNotThrown() {
        JavaMailSender sender = mock(JavaMailSender.class);
        when(sender.createMimeMessage()).thenReturn(new MimeMessage(Session.getInstance(new Properties())));
        doThrow(new MailSendException("down")).when(sender).send(any(MimeMessage.class));
        MailService service = new MailService(sender, "no-reply@example.com", "Luna System");
        assertDoesNotThrow(() -> service.sendAuctionApproved("shop@example.com", "shop", "Rolex", START));
    }
}
