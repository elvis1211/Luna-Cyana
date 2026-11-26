package com.nexus.backend.wallet;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

import com.nexus.backend.cart.repository.CartRepository;
import com.nexus.backend.common.exception.ApiException;
import com.nexus.backend.payment.service.VnpayGateway;
import com.nexus.backend.wallet.service.WalletTopupService;
import java.math.BigDecimal;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mock.env.MockEnvironment;

class WalletTopupConfigurationTest {
    @Test
    void defaultsOffEvenWhenTheProviderIsConfigured() {
        var jdbc = mock(JdbcTemplate.class);
        var users = mock(CartRepository.class);
        var gateway = mock(VnpayGateway.class);
        when(users.lockBuyer(1L)).thenReturn(true);
        when(users.isBuyer(1L)).thenReturn(true);
        when(gateway.enabled()).thenReturn(true);
        when(jdbc.queryForMap("select balance,held_balance,status,currency from commerce.wallet where user_id=?", 1L))
                .thenReturn(Map.of("balance", BigDecimal.ZERO, "held_balance", BigDecimal.ZERO, "status", "ACTIVE", "currency", "VND"));
        var service = new WalletTopupService(jdbc, users, gateway, new MockEnvironment());
        assertFalse(service.wallet(1L).topupEnabled());
        var error = assertThrows(ApiException.class, () -> service.create(1L, UUID.randomUUID(), new BigDecimal("10000"), "127.0.0.1"));
        assertEquals(HttpStatus.SERVICE_UNAVAILABLE, error.getStatus());
        verify(gateway, never()).paymentUrl(anyString(), any(), any(), anyString(), anyString());
    }

    @Test
    void sellerTopupNeedsSellerRoleAndFollowsTheSameSwitch() {
        var jdbc = mock(JdbcTemplate.class);
        var users = mock(CartRepository.class);
        var gateway = mock(VnpayGateway.class);
        when(users.lockBuyer(anyLong())).thenReturn(true);
        when(gateway.enabled()).thenReturn(true);
        // user 2 là Seller, user 3 không phải
        when(jdbc.queryForObject(anyString(), eq(Boolean.class), eq(2L))).thenReturn(true);
        when(jdbc.queryForObject(anyString(), eq(Boolean.class), eq(3L))).thenReturn(false);
        var service = new WalletTopupService(jdbc, users, gateway, new MockEnvironment());
        var forbidden = assertThrows(ApiException.class, () -> service.createForSeller(3L, UUID.randomUUID(), new BigDecimal("10000"), "127.0.0.1"));
        assertEquals(HttpStatus.FORBIDDEN, forbidden.getStatus());
        var off = assertThrows(ApiException.class, () -> service.createForSeller(2L, UUID.randomUUID(), new BigDecimal("10000"), "127.0.0.1"));
        assertEquals(HttpStatus.SERVICE_UNAVAILABLE, off.getStatus());
        verify(gateway, never()).paymentUrl(anyString(), any(), any(), anyString(), anyString());
    }
}
