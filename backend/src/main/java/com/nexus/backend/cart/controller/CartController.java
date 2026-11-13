package com.nexus.backend.cart.controller;

import com.nexus.backend.common.security.BlockSeller;
import com.fasterxml.jackson.annotation.JsonProperty;
import com.nexus.backend.cart.service.CartService;
import com.nexus.backend.common.exception.ApiException;
import com.nexus.backend.common.security.AuthenticatedUser;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import java.util.List;
import java.util.Map;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

@BlockSeller // SCRUM-519: Seller nhận 403
@RestController
@RequestMapping("/api/v1/carts")
@Tag(name = "Cart", description = "Buyer's won auction lots; quantity is always 1")
public class CartController {
    private final CartService service;
    public CartController(CartService service) { this.service = service; }
    public record AddRequest(@JsonProperty("product_id") @NotBlank String productId, @NotNull @Min(1) @Max(1) Integer quantity) {}
    public record SelectionRequest(@JsonProperty("is_selected") @NotNull Boolean selected,
                                   @JsonProperty("cart_product_ids") @Size(max=500) List<@NotBlank String> ids) {}

    @GetMapping("/cart_list")
    public Map<String,Object> list(@AuthenticationPrincipal AuthenticatedUser user,
            @RequestParam(defaultValue="1") int page, @RequestParam(defaultValue="4") int size) {
        return service.list(user.userId(), page, size);
    }
    @GetMapping("/count")
    public Map<String,Object> count(@AuthenticationPrincipal AuthenticatedUser user) { return service.count(user.userId()); }
    @PostMapping("/items")
    public Map<String,Object> add(@AuthenticationPrincipal AuthenticatedUser user, @Valid @RequestBody AddRequest request) {
        return service.add(user.userId(), request.productId(), request.quantity());
    }
    @DeleteMapping("/items/{cartProductId}")
    public Map<String,Object> remove(@AuthenticationPrincipal AuthenticatedUser user, @PathVariable String cartProductId) {
        return service.remove(user.userId(), cartProductId);
    }
    @DeleteMapping("/items")
    public Map<String,Object> removeSelected(@AuthenticationPrincipal AuthenticatedUser user,
            @RequestParam(name = "selected", defaultValue = "false") boolean selected) {
        if (!selected) throw new ApiException(HttpStatus.BAD_REQUEST, "Only selected=true is supported");
        return service.removeSelected(user.userId());
    }
    @PatchMapping("/selection")
    public Map<String,String> select(@AuthenticationPrincipal AuthenticatedUser user, @Valid @RequestBody SelectionRequest request) {
        service.select(user.userId(), request.selected(), request.ids());
        return Map.of("message", "Selection updated");
    }
    @PostMapping("/validate")
    public Map<String,Object> validate(@AuthenticationPrincipal AuthenticatedUser user) { return service.validate(user.userId()); }

    // No invented promotions: expose an empty catalogue until discount rules are implemented.
    @GetMapping("/vouchers")
    public Map<String,Object> vouchers(@AuthenticationPrincipal AuthenticatedUser user) {
        service.count(user.userId());
        return Map.of("data", List.of());
    }
    @PostMapping("/vouchers")
    public void applyVoucher() { throw new ApiException(HttpStatus.CONFLICT, "Cart vouchers are not available yet"); }
}
