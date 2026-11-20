package com.nexus.backend.order.service;

import com.nexus.backend.common.exception.ApiException;
import com.nexus.backend.common.util.PublicId;
import com.nexus.backend.order.dto.response.OrderItemResponse;
import com.nexus.backend.order.dto.response.OrderResponse;
import com.nexus.backend.order.dto.response.OrdersPageResponse;
import com.nexus.backend.order.enums.OrderStatus;
import com.nexus.backend.order.enums.PaymentStatus;
import com.nexus.backend.order.repository.OrderRepository;
import com.nexus.backend.order.repository.OrderRepository.Filter;
import java.util.List;
import java.util.Map;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Xem đơn hàng cho Buyer và Seller (chỉ đọc). Chưa có xác nhận, huỷ, vận đơn, trả hàng (sprint 6).
 * Đơn không thuộc người hỏi và id sai định dạng đều trả 404 như nhau, để không lộ việc đơn có tồn tại hay không.
 */
@Service
@Transactional(readOnly = true)
public class OrderService {

    public static final int DEFAULT_SIZE = 10;
    public static final int MAX_SIZE = 100;
    public static final int MAX_KEYWORD = 100;
    static final String NOT_FOUND = "Order not found";

    private final OrderRepository repository;

    public OrderService(OrderRepository repository) {
        this.repository = repository;
    }

    public OrdersPageResponse buyerOrders(long buyerId, String status, String paymentStatus, String keyword, int page, int size) {
        return list(new Filter(buyerId, null, status(status), paymentStatus(paymentStatus), keyword(keyword)), page, size);
    }

    public OrdersPageResponse sellerOrders(long sellerId, String status, String paymentStatus, String keyword, int page, int size) {
        return list(new Filter(null, sellerId, status(status), paymentStatus(paymentStatus), keyword(keyword)), page, size);
    }

    /** Buyer xem đơn của mình, kèm địa chỉ giao hàng của chính mình. */
    public OrderResponse buyerOrder(long buyerId, String publicId) {
        return detail(publicId, buyerId, null);
    }

    /** Seller xem đơn bán của mình, kèm địa chỉ giao hàng (AC-05). */
    public OrderResponse sellerOrder(long sellerId, String publicId) {
        return detail(publicId, null, sellerId);
    }

    private OrdersPageResponse list(Filter filter, int page, int size) {
        if (page < 1) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "page must be at least 1");
        }
        if (size < 1 || size > MAX_SIZE) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "size must be between 1 and " + MAX_SIZE);
        }
        long total = repository.count(filter);
        List<OrderResponse> rows = total == 0 ? List.of() : repository.page(filter, page, size);
        Map<Long, List<OrderItemResponse>> items = repository.items(rows.stream().map(o -> idOf(o.orderId())).toList(), filter.sellerId());
        List<OrderResponse> result = rows.stream().map(o -> sellerView(o.withItems(items.getOrDefault(idOf(o.orderId()), List.of())), filter.sellerId())).toList();
        return new OrdersPageResponse(page, size, total, result);
    }

    private OrderResponse detail(String publicId, Long buyerId, Long sellerId) {
        Long id = PublicId.parse(OrderRepository.ORDER_PREFIX, publicId);
        if (id == null) {
            throw new ApiException(HttpStatus.NOT_FOUND, NOT_FOUND);
        }
        OrderResponse order = repository.find(id, buyerId, sellerId).orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, NOT_FOUND));
        List<OrderItemResponse> items = repository.items(List.of(id), sellerId).getOrDefault(id, List.of());
        return sellerView(order.withItems(items), sellerId)
                .withDetail(repository.address(id).orElse(null), repository.shipments(id, sellerId), repository.history(id));
    }

    private static OrderResponse sellerView(OrderResponse order, Long sellerId) {
        return sellerId == null ? order : order.forSeller(PublicId.format(PublicId.USER, sellerId));
    }

    private static long idOf(String publicId) {
        return PublicId.parse(OrderRepository.ORDER_PREFIX, publicId);
    }

    private static String status(String value) {
        if (value == null || value.isBlank()) {
            return null;
        }
        OrderStatus parsed = OrderStatus.parse(value);
        if (parsed == null) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Unknown order status: " + value.trim());
        }
        return parsed.name();
    }

    private static String paymentStatus(String value) {
        if (value == null || value.isBlank()) {
            return null;
        }
        PaymentStatus parsed = PaymentStatus.parse(value);
        if (parsed == null) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Unknown payment status: " + value.trim());
        }
        return parsed.name();
    }

    private static String keyword(String value) {
        if (value == null || value.isBlank()) {
            return null;
        }
        String trimmed = value.trim();
        if (trimmed.length() > MAX_KEYWORD) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "keyword is too long");
        }
        return trimmed;
    }
}
