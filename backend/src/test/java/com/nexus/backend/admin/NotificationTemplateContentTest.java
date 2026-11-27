package com.nexus.backend.admin;

import org.junit.jupiter.api.Test;
import static org.junit.jupiter.api.Assertions.*;

class NotificationTemplateContentTest {
    @Test void optionalCtaIsAlwaysAStringForTheFrontendContract() {
        var email = new NotificationTemplateService.Email("Luna Cyana", "Nội dung mẫu", null);
        assertEquals("", email.cta_label());
    }
}
