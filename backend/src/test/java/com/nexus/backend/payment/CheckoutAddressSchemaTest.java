package com.nexus.backend.payment;

import com.nexus.backend.payment.dto.CheckoutModels;
import io.swagger.v3.core.converter.ModelConverters;
import org.junit.jupiter.api.Test;
import static org.junit.jupiter.api.Assertions.*;

class CheckoutAddressSchemaTest {
    @Test void checkoutAddressHasDistinctSchemaAndRequiredCheckoutFields() {
        var schemas = ModelConverters.getInstance().read(CheckoutModels.Address.class);
        assertTrue(schemas.containsKey("CheckoutAddress"));
        var address = schemas.get("CheckoutAddress");
        assertTrue(address.getProperties().keySet().containsAll(java.util.List.of("name", "phone", "street", "city", "district", "ward")));
        assertTrue(address.getRequired().containsAll(java.util.List.of("name", "phone", "street", "city")));
        assertFalse(address.getProperties().containsKey("receiver_name"));
    }
}
