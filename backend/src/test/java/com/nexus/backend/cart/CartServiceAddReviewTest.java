package com.nexus.backend.cart;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.nexus.backend.cart.repository.CartRepository;
import com.nexus.backend.cart.repository.CartRepository.Lot;
import com.nexus.backend.cart.service.CartService;
import com.nexus.backend.cart.service.AuctionForfeitureService;
import com.nexus.backend.common.exception.ApiException;
import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.Map;
import java.util.Optional;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.mockito.junit.jupiter.MockitoSettings;
import org.mockito.quality.Strictness;
import org.springframework.http.HttpStatus;

/**
 * BR-MOD-01 / AC-02: POST /api/v1/carts/items không được nhận sản phẩm chưa duyệt
 * (DRAFT, PENDING_REVIEW, REJECTED), dù người mua biết product_id.
 * Việc "APPROVED hay không" do CartRepository.productApproved quyết định (SQL: review_status = 'APPROVED');
 * test này khoá hành vi của service quanh kết quả đó.
 */
@ExtendWith(MockitoExtension.class)
@MockitoSettings(strictness = Strictness.LENIENT)
@DisplayName("CartService - add: chỉ sản phẩm đã duyệt")
class CartServiceAddReviewTest {

    private static final long USER = 7L;
    private static final long PRODUCT = 10L;
    private static final long CART = 5L;

    @Mock
    private CartRepository repository;
    private CartService service;
    private Lot lot;

    @BeforeEach
    void setUp() {
        service = new CartService(repository, org.mockito.Mockito.mock(AuctionForfeitureService.class), 24);
        when(repository.lockBuyer(USER)).thenReturn(true);
        when(repository.isBuyer(USER)).thenReturn(true);
        when(repository.productAvailable(PRODUCT)).thenReturn(true);
        when(repository.ordered(PRODUCT)).thenReturn(false);
        when(repository.getOrCreate(USER)).thenReturn(CART);
        OffsetDateTime end = OffsetDateTime.now(ZoneOffset.UTC).minusHours(2);
        lot = new Lot(100L, PRODUCT, "ENDED", end, USER, new BigDecimal("150000"));
        when(repository.latestLot(PRODUCT)).thenReturn(Optional.of(lot));
        when(repository.add(CART, lot)).thenReturn(1L);
    }

    @Test
    @DisplayName("AC-02: sản phẩm DRAFT / PENDING_REVIEW / REJECTED (productApproved = false) -> 404, không tạo giỏ, không thêm dòng")
    void unapprovedProductIsRejectedWith404() {
        when(repository.productApproved(PRODUCT)).thenReturn(false);

        ApiException e = assertThrows(ApiException.class, () -> service.add(USER, "PRD-10", 1));

        assertEquals(HttpStatus.NOT_FOUND, e.getStatus());
        verify(repository, never()).latestLot(anyLong());
        verify(repository, never()).getOrCreate(anyLong());
        verify(repository, never()).add(anyLong(), any());
    }

    @Test
    @DisplayName("AC-02: sản phẩm APPROVED và lô thắng còn hạn thanh toán vẫn thêm được")
    void approvedProductCanStillBeAdded() {
        when(repository.productApproved(PRODUCT)).thenReturn(true);

        Map<String, Object> result = service.add(USER, "PRD-10", 1);

        assertEquals("CP-001", result.get("cart_product_id"));
        verify(repository).add(CART, lot);
    }
}
