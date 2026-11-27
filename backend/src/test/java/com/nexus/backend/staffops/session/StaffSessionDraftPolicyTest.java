package com.nexus.backend.staffops.session;

import com.nexus.backend.common.exception.ApiException;
import java.time.OffsetDateTime;
import java.util.Map;
import org.junit.jupiter.api.Test;
import static org.junit.jupiter.api.Assertions.*;

class StaffSessionDraftPolicyTest {
    private Map<String, Object> body(boolean enabled) {
        return Map.of("starts_at", OffsetDateTime.now().plusDays(2).toString(),
                "ends_at", OffsetDateTime.now().plusDays(3).toString(),
                "anti_snipe", Map.of("enabled", enabled));
    }

    @Test void refusesDisablingMandatoryAntiSnipingEvenForDrafts() {
        ApiException ex = assertThrows(ApiException.class, () -> StaffSessionService.Draft.parse(body(false), false));
        assertEquals(400, ex.getStatus().value());
    }

    @Test void acceptsMandatoryAntiSniping() {
        assertEquals(Map.of("enabled", true), StaffSessionService.Draft.parse(body(true), false).settings().get("anti_snipe"));
    }
}
