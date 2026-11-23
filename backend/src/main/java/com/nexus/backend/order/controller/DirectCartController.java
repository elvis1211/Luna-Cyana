package com.nexus.backend.order.controller;

import com.fasterxml.jackson.annotation.JsonProperty;
import com.nexus.backend.common.security.AuthenticatedUser;
import com.nexus.backend.order.service.DirectCartService;
import com.nexus.backend.order.service.DirectCartService.Line;
import com.nexus.backend.payment.dto.CheckoutModels.Address;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import java.math.BigDecimal;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/** Giỏ hàng Mua trên sàn nhiều Seller (mục 4.1): tách đơn theo Seller, VNPAY trả một lần cho cả nhóm. Giỏ đấu giá ở /api/v1/carts. */
@RestController
@RequestMapping("/api/v1/direct-cart")
@PreAuthorize("hasRole('BUYER')")
@Tag(name = "Direct Cart", description = "Giỏ hàng Mua trên sàn: nhiều sản phẩm, nhiều Seller, tách đơn theo Seller")
public class DirectCartController {

    private final DirectCartService service;

    public DirectCartController(DirectCartService service) {
        this.service = service;
    }

    public record ItemRequest(@JsonProperty("product_id") String productId, @JsonProperty("quantity") Integer quantity) {
    }

    public record LineRequest(@JsonProperty("product_id") String productId, @JsonProperty("quantity") Integer quantity) {
        Line line() {
            return new Line(productId, quantity);
        }
    }

    /** items rỗng = mọi sản phẩm trong giỏ */
    public record QuoteRequest(@JsonProperty("items") List<LineRequest> items, @JsonProperty("address") @NotNull @Valid Address address) {
    }

    public record CheckoutRequest(@JsonProperty("items") List<LineRequest> items, @JsonProperty("address") @NotNull @Valid Address address,
                                  @JsonProperty("payment_method") String paymentMethod,
                                  @JsonProperty("expected_total") BigDecimal expectedTotal) {
    }

    private static List<Line> lines(List<LineRequest> items) {
        return items == null ? List.of() : items.stream().map(LineRequest::line).toList();
    }

    @Operation(summary = "Xem giỏ, nhóm theo Seller; mỗi dòng có purchasable/issue (NOT_FOR_SALE, OUT_OF_STOCK)")
    @GetMapping
    public Map<String, Object> cart(@AuthenticationPrincipal AuthenticatedUser user) {
        return service.cart(user.userId());
    }

    @Operation(summary = "Thêm sản phẩm Kho bán trực tiếp vào giỏ (cộng dồn số lượng, không vượt tồn kho)")
    @PostMapping("/items")
    public Map<String, Object> add(@AuthenticationPrincipal AuthenticatedUser user, @RequestBody ItemRequest body) {
        return service.add(user.userId(), body.productId(), body.quantity());
    }

    @Operation(summary = "Đổi số lượng (0 = bỏ khỏi giỏ)")
    @PatchMapping("/items/{productId}")
    public Map<String, Object> update(@AuthenticationPrincipal AuthenticatedUser user, @PathVariable String productId,
                                      @RequestBody ItemRequest body) {
        return service.update(user.userId(), productId, body.quantity());
    }

    @DeleteMapping("/items/{productId}")
    public Map<String, Object> remove(@AuthenticationPrincipal AuthenticatedUser user, @PathVariable String productId) {
        return service.remove(user.userId(), productId);
    }

    @Operation(summary = "Báo giá: một đơn mỗi Seller (tiền hàng + phí ship GHN riêng); total_amount gồm nợ cũ, dùng làm expected_total")
    @PostMapping("/quote")
    public Map<String, Object> quote(@AuthenticationPrincipal AuthenticatedUser user, @Valid @RequestBody QuoteRequest body) {
        return service.quote(user.userId(), lines(body.items()), body.address());
    }

    @Operation(summary = "Thanh toán giỏ: tách đơn theo Seller (Idempotency-Key bắt buộc)",
            description = "VNPAY: một payment_url cho cả nhóm, giữ hàng 15 phút; IPN ghi nhận từng đơn. COD: mỗi đơn chờ Seller xác nhận, "
                    + "thu riêng khi giao. 409 hết hàng / tổng tiền đã đổi.")
    @PostMapping("/checkout")
    @ResponseStatus(HttpStatus.CREATED)
    public Map<String, Object> checkout(@AuthenticationPrincipal AuthenticatedUser user, @RequestHeader("Idempotency-Key") UUID key,
                                        @Valid @RequestBody CheckoutRequest body, HttpServletRequest http) {
        return service.checkout(user.userId(), key, lines(body.items()), body.address(), body.paymentMethod(), body.expectedTotal(),
                http.getRemoteAddr());
    }

    @GetMapping("/checkouts/{checkoutId}")
    public Map<String, Object> checkoutDetail(@AuthenticationPrincipal AuthenticatedUser user, @PathVariable String checkoutId) {
        return service.group(user.userId(), checkoutId);
    }

    @Operation(summary = "Thanh toán lại VNPAY cho cả nhóm trong hạn giữ hàng gốc; 410 khi đã hết hạn")
    @PostMapping("/checkouts/{checkoutId}/vnpay-payment")
    public Map<String, Object> retry(@AuthenticationPrincipal AuthenticatedUser user, @PathVariable String checkoutId, HttpServletRequest http) {
        return service.retryPayment(user.userId(), checkoutId, http.getRemoteAddr());
    }
}
