package com.nexus.backend.admin;

import com.nexus.backend.common.security.AuthCookieFactory;
import com.nexus.backend.common.security.JwtService;
import jakarta.servlet.Filter;
import jakarta.servlet.http.Cookie;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.context.WebApplicationContext;
import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest
@Transactional
class NotificationTemplateIntegrationTest {
    @Autowired WebApplicationContext context;
    @Autowired @Qualifier("springSecurityFilterChain") Filter security;
    @Autowired JdbcTemplate jdbc;
    @Autowired JwtService jwt;
    @Autowired NotificationTemplateService templates;
    @org.springframework.test.context.bean.override.mockito.MockitoBean
    org.springframework.mail.javamail.JavaMailSender mailSender;
    MockMvc mvc;
    Cookie admin;
    long adminId;

    @BeforeEach void setup() {
        mvc = MockMvcBuilders.webAppContextSetup(context).addFilters(security).build();
        String name = "template-" + UUID.randomUUID();
        adminId = jdbc.queryForObject("insert into identity.users (user_name,password,user_mail,is_verified) values (?,'x',?,true) returning user_id", Long.class, name, name + "@example.test");
        jdbc.update("insert into identity.role_user(role_id,user_id) select role_id,? from identity.role where role_name='ADMIN'", adminId);
        admin = new Cookie(AuthCookieFactory.ACCESS_COOKIE, jwt.createAccessToken(adminId, List.of("ADMIN"), List.of()));
    }

    @Test void listsAndPublishesPersistedVersionWithAuditAndRejectsUnknownVariables() throws Exception {
        mvc.perform(get("/api/v1/admin/notification-templates").cookie(admin)).andExpect(status().isOk())
                .andExpect(jsonPath("$.templates[?(@.key == 'AUCTION_WIN')]").exists());
        String content = """
                {"email":{"subject":"Luna Cyana: {{lot_name}}","body":"Xin chào {{user_name}}","cta_label":"Xem"},
                "short_text":"Bạn thắng {{lot_name}}","reason":"Kiểm tra phiên bản mẫu"}
                """;
        mvc.perform(put("/api/v1/admin/notification-templates/AUCTION_WIN").cookie(admin).contentType(MediaType.APPLICATION_JSON).content(content))
                .andExpect(status().isOk()).andExpect(jsonPath("$.version").value("1.1"));
        assertEquals(1, jdbc.queryForObject("select count(*) from audit.audit_log where action='NOTIFICATION_TEMPLATE_PUBLISHED' and actor_id=?", Integer.class, adminId));
        assertEquals(2, jdbc.queryForObject("select count(*) from ops.notification_template_version where template_key='AUCTION_WIN'", Integer.class));
        mvc.perform(put("/api/v1/admin/notification-templates/AUCTION_WIN").cookie(admin).contentType(MediaType.APPLICATION_JSON)
                .content(content.replace("{{lot_name}}", "{{unknown_variable}}"))).andExpect(status().isBadRequest());
        mvc.perform(put("/api/v1/admin/notification-templates/AUCTION_WIN").cookie(admin).contentType(MediaType.APPLICATION_JSON)
                .content(content.replace("Luna Cyana", "BLUEMOON"))).andExpect(status().isBadRequest());
        assertEquals(2, jdbc.queryForObject("select count(*) from ops.notification_template_version where template_key='AUCTION_WIN'", Integer.class));
    }

    @Test void requiresAdminRole() throws Exception {
        var buyer = new Cookie(AuthCookieFactory.ACCESS_COOKIE, jwt.createAccessToken(adminId, List.of("BUYER"), List.of()));
        mvc.perform(get("/api/v1/admin/notification-templates").cookie(buyer)).andExpect(status().isForbidden());
        mvc.perform(get("/api/v1/admin/notification-templates")).andExpect(status().isUnauthorized());
    }

    @Test void testSendUsesOnlyAuthenticatedAdminEmailAndDoesNotPublish() throws Exception {
        var message = new jakarta.mail.internet.MimeMessage(jakarta.mail.Session.getInstance(new java.util.Properties()));
        org.mockito.Mockito.when(mailSender.createMimeMessage()).thenReturn(message);
        mvc.perform(post("/api/v1/admin/notification-templates/AUCTION_WIN/test").cookie(admin)
                .contentType(MediaType.APPLICATION_JSON).content("""
                {"email":{"subject":"Luna Cyana {{lot_name}}","body":"Chào {{user_name}}","cta_label":""},
                "short_text":"Thắng {{lot_name}}","to":"outsider@example.test"}
                """))
                .andExpect(status().isOk()).andExpect(jsonPath("$.sent_to[0]").value(
                        jdbc.queryForObject("select user_mail from identity.users where user_id=?", String.class, adminId)));
        org.mockito.Mockito.verify(mailSender).send(message);
        assertFalse(message.getContent().toString().contains("{{"));
        assertEquals(1, jdbc.queryForObject("select count(*) from ops.notification_template_version where template_key='AUCTION_WIN'", Integer.class));
    }

    @Test void realSendUsesTheLatestPublishedTemplateWithRealValues() throws Exception {
        String content = """
                {"email":{"subject":"[Luna Cyana] Bạn thắng {{lot_name}}","body":"Xin chào {{user_name}},\\n\\n**Giá thắng:** {{hammer_price_vnd}}\\n!> Thanh toán trước {{payment_deadline}}","cta_label":""},
                "short_text":"Bạn thắng {{lot_name}}","reason":"Đổi nội dung gửi thật"}
                """;
        mvc.perform(put("/api/v1/admin/notification-templates/AUCTION_WIN").cookie(admin).contentType(MediaType.APPLICATION_JSON).content(content))
                .andExpect(status().isOk());
        var email = templates.renderEmail("AUCTION_WIN", java.util.Map.of("lot_name", "Bình gốm", "user_name", "An",
                "hammer_price_vnd", "1.000.000 đ", "payment_deadline", "20:00 ngày 27/11/2026")).orElseThrow();
        assertEquals("[Luna Cyana] Bạn thắng Bình gốm", email.subject());
        assertEquals("Xin chào An,\n\nGiá thắng: 1.000.000 đ\nLưu ý: Thanh toán trước 20:00 ngày 27/11/2026", email.body());
        assertTrue(templates.renderEmail("NO_SUCH_TEMPLATE", java.util.Map.of()).isEmpty());
    }
}
