package com.nexus.backend.admin;

import static org.junit.jupiter.api.Assertions.assertEquals;

import org.junit.jupiter.api.Test;

/** Markdown rút gọn của trình soạn mẫu chuyển sang văn bản thuần khi gửi email thật / email thử. */
class NotificationTemplatePlainTextTest {

    @Test
    void convertsEditorMarkupToReadablePlainText() {
        String md = "Xin chào **An**, đây là *mã* của bạn:\n!! 123456\n!> Không chia sẻ mã\n> Trích dẫn\n- Mục 1\n---\n[Xem đơn](https://luna.example/orders)";
        assertEquals("Xin chào An, đây là mã của bạn:\n    123456\nLưu ý: Không chia sẻ mã\nTrích dẫn\n- Mục 1\n---\nXem đơn (https://luna.example/orders)",
                NotificationTemplateService.plainText(md));
    }

    @Test
    void leavesPlainArithmeticAndUnderscoresAlone() {
        assertEquals("2 * 3 = 6, user_name", NotificationTemplateService.plainText("2 * 3 = 6, user_name"));
    }
}
