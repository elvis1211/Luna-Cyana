package com.nexus.backend.auth;

import com.nexus.backend.auth.entity.OtpPurpose;
import com.nexus.backend.auth.service.MailService;
import jakarta.mail.Session;
import jakarta.mail.internet.MimeMessage;
import java.util.Properties;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.mail.javamail.JavaMailSender;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class MailBrandingTest {
    @Test void defaultSenderBrandsBothOtpPurposesAsLunaCyana() throws Exception {
        var value = MailService.class.getConstructors()[0].getParameters()[2].getAnnotation(Value.class).value();
        String brand = value.substring(value.indexOf(':') + 1, value.length() - 1);
        JavaMailSender sender = mock(JavaMailSender.class);
        for (OtpPurpose purpose : OtpPurpose.values()) {
            MimeMessage message = new MimeMessage(Session.getInstance(new Properties()));
            when(sender.createMimeMessage()).thenReturn(message);
            new MailService(sender, "no-reply@example.test", brand).sendOtp("buyer@example.test", "123456", purpose, 5);
            assertTrue(message.getSubject().startsWith("[Luna Cyana]"));
            assertTrue(message.getFrom()[0].toString().contains("Luna Cyana"));
            assertTrue(message.getContent().toString().contains("Luna Cyana"));
        }
    }
}
