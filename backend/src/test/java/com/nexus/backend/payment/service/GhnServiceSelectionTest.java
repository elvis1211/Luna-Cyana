package com.nexus.backend.payment.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;

import com.nexus.backend.common.exception.ApiException;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

/** Chọn dịch vụ GHN theo tuyến và cân nặng (đơn số lượng 2 không còn bị đẩy sang hàng nặng). */
class GhnServiceSelectionTest {

    private final ObjectMapper json = new ObjectMapper();

    private JsonNode services(String raw) {
        return json.readTree(raw);
    }

    private static final String BOTH = "[{\"service_id\":53320,\"service_type_id\":2},{\"service_id\":100039,\"service_type_id\":5}]";

    @Test
    void lightParcelUsesStandardServiceEvenWithManyItems() {
        // 2 chiếc đồng hồ, 2 kg: trước đây gửi service_type_id 5 và GHN báo "Cân nặng không hợp lệ"
        assertEquals(2, GhnService.serviceFor(services(BOTH), 2000).path("service_type_id").asInt());
        assertEquals(53320, GhnService.serviceFor(services(BOTH), 19999).path("service_id").asInt());
    }

    @Test
    void heavyParcelUsesHeavyService() {
        assertEquals(5, GhnService.serviceFor(services(BOTH), 20000).path("service_type_id").asInt());
    }

    @Test
    void routeWithOnlyOneServiceUsesIt() {
        assertEquals(5, GhnService.serviceFor(services("[{\"service_id\":100039,\"service_type_id\":5}]"), 500).path("service_type_id").asInt());
    }

    @Test
    void routeWithoutServiceAsksBuyerToChangeAddress() {
        ApiException e = assertThrows(ApiException.class, () -> GhnService.serviceFor(services("[]"), 1000));
        assertEquals(HttpStatus.UNPROCESSABLE_CONTENT, e.getStatus());
        assertThrows(ApiException.class, () -> GhnService.serviceFor(json.nullNode(), 1000));
    }
}
