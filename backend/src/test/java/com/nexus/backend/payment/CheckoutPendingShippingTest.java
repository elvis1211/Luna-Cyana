package com.nexus.backend.payment;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.mockito.Mockito.*;
import static org.mockito.ArgumentMatchers.*;
import com.nexus.backend.cart.repository.CartRepository;
import com.nexus.backend.cart.service.CartService;
import com.nexus.backend.payment.dto.CheckoutModels.Session;
import com.nexus.backend.payment.repository.CheckoutRepository;
import com.nexus.backend.payment.service.*;
import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.*;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.ObjectMapper;

class CheckoutPendingShippingTest {
    @Test void legacyPendingSnapshotReadsCommittedOrderShippingWithoutChangingPayment() {
        var repo = mock(CheckoutRepository.class);
        var carts = mock(CartRepository.class);
        when(carts.lockBuyer(7)).thenReturn(true);
        when(carts.isBuyer(7)).thenReturn(true);
        var id = UUID.randomUUID();
        var now = OffsetDateTime.now();
        var pending = new Session(id,List.of(),new BigDecimal("220000"),BigDecimal.ZERO,null,
            new BigDecimal("22000"),new BigDecimal("20000"),now,now.plusMinutes(15),"pending","ORD-008",null,null,
            "https://payment.example/opaque",new BigDecimal("242900"),null);
        when(repo.find(7,id)).thenReturn(Optional.of(new CheckoutRepository.Saved(pending,"unchanged-hash")));
        when(repo.shippingForCheckout(id)).thenReturn(Optional.of(new BigDecimal("20900")));
        var service = new CheckoutService(repo,carts,mock(CartService.class),new ObjectMapper(),15,
            mock(VnpayGateway.class),mock(GhnService.class),mock(GhtkService.class),mock(VoucherService.class),10);
        var result = service.get(7,id);
        assertEquals(new BigDecimal("20900"),result.pendingShipping());
        assertEquals(pending.pendingTotal(),result.pendingTotal());
        assertEquals(pending.paymentUrl(),result.paymentUrl());
        verify(repo,never()).complete(any(),any());
    }
}
