package com.nexus.backend.order;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

import com.nexus.backend.common.exception.ApiException;
import com.nexus.backend.order.dto.response.OrderItemResponse;
import com.nexus.backend.order.dto.response.OrderResponse;
import com.nexus.backend.order.dto.response.OrdersPageResponse;
import com.nexus.backend.order.dto.response.ShippingAddressResponse;
import com.nexus.backend.order.repository.OrderRepository;
import com.nexus.backend.order.repository.OrderRepository.Filter;
import com.nexus.backend.order.service.OrderService;
import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.mockito.junit.jupiter.MockitoSettings;
import org.mockito.quality.Strictness;
import org.springframework.http.HttpStatus;

/** Quy tắc xem đơn: tham số, 404, địa chỉ chỉ ở chi tiết, hai trạng thái là hai trường riêng. */
@ExtendWith(MockitoExtension.class)
@MockitoSettings(strictness = Strictness.LENIENT)
@DisplayName("OrderService - Buyer và Seller xem đơn")
class OrderServiceTest {

    private static final long USER = 7L;

    @Mock
    private OrderRepository repository;
    private OrderService service;

    @BeforeEach
    void setUp() {
        service = new OrderService(repository);
    }

    private static OrderResponse order(long id, String orderStatus, String paymentStatus) {
        return new OrderResponse(String.format("ORD-%03d", id), "AUCTION", orderStatus, paymentStatus, "COD", OffsetDateTime.now(),
                "USR-007", "USR-009", BigDecimal.TEN, BigDecimal.ZERO, BigDecimal.ONE, BigDecimal.ONE, BigDecimal.ZERO,
                BigDecimal.ZERO, BigDecimal.TEN, List.of(), null, null, null, null, null, "ORDER", BigDecimal.ZERO);
    }

    @Test
    @DisplayName("Buyer list chỉ lọc theo buyerId, Seller list chỉ theo sellerId; page mặc định hợp lệ")
    void listUsesOwnerFilter() {
        when(repository.count(any())).thenReturn(1L);
        when(repository.page(any(), anyInt(), anyInt())).thenReturn(List.of(order(5, "CONFIRMED", "UNPAID")));
        when(repository.items(any(), any())).thenReturn(Map.of(5L, List.of(new OrderItemResponse("PRD-001", "Dong ho", 1,
                BigDecimal.TEN, BigDecimal.TEN, "AUC-001", "BUY_NOW"))));

        OrdersPageResponse buyer = service.buyerOrders(USER, null, null, null, 1, 10);
        OrdersPageResponse seller = service.sellerOrders(USER, "confirmed", "unpaid", " dong ", 1, 10);

        ArgumentCaptor<Filter> filters = ArgumentCaptor.forClass(Filter.class);
        verify(repository, org.mockito.Mockito.times(2)).count(filters.capture());
        assertEquals(USER, filters.getAllValues().get(0).buyerId());
        assertNull(filters.getAllValues().get(0).sellerId());
        assertNull(filters.getAllValues().get(1).buyerId());
        assertEquals(USER, filters.getAllValues().get(1).sellerId());
        assertEquals("CONFIRMED", filters.getAllValues().get(1).status());
        assertEquals("UNPAID", filters.getAllValues().get(1).paymentStatus());
        assertEquals("dong", filters.getAllValues().get(1).keyword());
        assertEquals(1, buyer.total());
        assertEquals(1, buyer.items().get(0).items().size());
        assertEquals(1, seller.page());
    }

    @Test
    @DisplayName("AC-03: trạng thái đơn và trạng thái thanh toán là hai trường độc lập (COD đã xác nhận nhưng UNPAID)")
    void orderStatusAndPaymentStatusAreIndependent() {
        when(repository.find(anyLong(), any(), any())).thenReturn(Optional.of(order(5, "CONFIRMED", "UNPAID")));
        when(repository.items(any(), any())).thenReturn(Map.of());
        OrderResponse result = service.buyerOrder(USER, "ORD-005");
        assertEquals("CONFIRMED", result.orderStatus());
        assertEquals("UNPAID", result.paymentStatus());
    }

    @Test
    @DisplayName("Tham số sai trả 400 và không chạm DB")
    void invalidParamsReturn400() {
        for (Runnable bad : List.<Runnable>of(
                () -> service.buyerOrders(USER, null, null, null, 0, 10),
                () -> service.buyerOrders(USER, null, null, null, 1, 0),
                () -> service.buyerOrders(USER, null, null, null, 1, 101),
                () -> service.buyerOrders(USER, "NOPE", null, null, 1, 10),
                () -> service.sellerOrders(USER, null, "NOPE", null, 1, 10),
                () -> service.buyerOrders(USER, null, null, "x".repeat(101), 1, 10))) {
            ApiException e = assertThrows(ApiException.class, bad::run);
            assertEquals(HttpStatus.BAD_REQUEST, e.getStatus());
        }
        verifyNoInteractions(repository);
    }

    @Test
    @DisplayName("AC-04: đơn không thuộc người hỏi hoặc id sai định dạng đều 404 giống nhau")
    void foreignAndMalformedIdsAre404() {
        when(repository.find(anyLong(), any(), any())).thenReturn(Optional.empty());
        for (Runnable notFound : List.<Runnable>of(
                () -> service.buyerOrder(USER, "ORD-005"),
                () -> service.sellerOrder(USER, "ORD-005"),
                () -> service.buyerOrder(USER, "abc"),
                () -> service.sellerOrder(USER, "ORD-"),
                () -> service.buyerOrder(USER, null))) {
            ApiException e = assertThrows(ApiException.class, notFound::run);
            assertEquals(HttpStatus.NOT_FOUND, e.getStatus());
            assertEquals("Order not found", e.getMessage());
        }
        verify(repository, never()).address(anyLong());
    }

    @Test
    @DisplayName("Chi tiết hỏi theo đúng chủ đơn: Buyer truyền buyerId, Seller truyền sellerId; có địa chỉ giao hàng")
    void detailQueriesByOwnerAndIncludesAddress() {
        when(repository.find(anyLong(), any(), any())).thenReturn(Optional.of(order(5, "PAID", "PAID")));
        when(repository.items(any(), any())).thenReturn(Map.of());
        when(repository.address(5L)).thenReturn(Optional.of(new ShippingAddressResponse("An", "0900000000", "1 Le Loi", "P1", "Q1", "HCM")));
        when(repository.shipments(5L, null)).thenReturn(List.of());
        when(repository.history(5L)).thenReturn(List.of());

        OrderResponse asBuyer = service.buyerOrder(USER, "ORD-005");
        OrderResponse asSeller = service.sellerOrder(USER, "5");

        verify(repository).find(5L, USER, null);
        verify(repository).find(5L, null, USER);
        assertNotNull(asBuyer.shippingAddress());
        assertEquals("An", asSeller.shippingAddress().receiverName());
    }

    @Test
    @DisplayName("Danh sách không kèm địa chỉ giao hàng (AC-05: chỉ chi tiết của đơn mới có)")
    void listHasNoAddress() {
        when(repository.count(any())).thenReturn(1L);
        when(repository.page(any(), anyInt(), anyInt())).thenReturn(List.of(order(5, "PAID", "PAID")));
        when(repository.items(any(), any())).thenReturn(Map.of());
        assertNull(service.sellerOrders(USER, null, null, null, 1, 10).items().get(0).shippingAddress());
        verify(repository, never()).address(anyLong());
    }
}
