package com.nexus.backend.payment;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;

import com.nexus.backend.payment.service.GhnService;
import java.math.BigDecimal;
import java.lang.reflect.Method;
import org.junit.jupiter.api.Test;
import org.springframework.mock.env.MockEnvironment;

/** BR-SHIP-02 v0.8: khai giá bằng giá trị hàng; trần chỉ áp khi cấu hình app.shipping.ghn.insurance-cap (quyết định 22/11/2026). */
class GhnInsuranceCapTest {

    private static BigDecimal insured(MockEnvironment env, String value) throws Exception {
        GhnService ghn = new GhnService(env, null, null);
        Method m = GhnService.class.getDeclaredMethod("insured", BigDecimal.class);
        m.setAccessible(true);
        return (BigDecimal) m.invoke(ghn, new BigDecimal(value));
    }

    @Test
    void noCapByDefault_declaresFullValue() throws Exception {
        MockEnvironment env = new MockEnvironment();
        assertEquals(new BigDecimal("30000000"), insured(env, "30000000"));
        Method cap = GhnService.class.getDeclaredMethod("insuranceCap");
        cap.setAccessible(true);
        assertNull(cap.invoke(new GhnService(env, null, null)));
    }

    @Test
    void configuredCap_limitsDeclaredValue() throws Exception {
        MockEnvironment env = new MockEnvironment().withProperty("app.shipping.ghn.insurance-cap", "5000000");
        assertEquals(new BigDecimal("5000000"), insured(env, "30000000"));
        assertEquals(new BigDecimal("1200000"), insured(env, "1200000"));
    }

    @Test
    void zeroCap_meansNoLimit() throws Exception {
        MockEnvironment env = new MockEnvironment().withProperty("app.shipping.ghn.insurance-cap", "0");
        assertEquals(new BigDecimal("30000000"), insured(env, "30000000"));
    }
}
