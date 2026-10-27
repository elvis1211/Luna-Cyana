package com.nexus.backend.cart.service;

import com.nexus.backend.cart.repository.CartRepository;
import com.nexus.backend.cart.repository.CartRepository.Item;
import com.nexus.backend.cart.repository.CartRepository.Lot;
import com.nexus.backend.common.exception.ApiException;
import com.nexus.backend.common.util.PublicId;
import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.*;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@Transactional
public class CartService {
    private final CartRepository repository;
    private final long paymentHours;
    public CartService(CartRepository repository, @Value("${app.cart.payment-window-hours:24}") long paymentHours) {
        this.repository = repository;
        if (paymentHours < 1) throw new IllegalArgumentException("Payment window must be positive");
        this.paymentHours = paymentHours;
    }

    private void buyer(long userId) {
        if (!repository.lockBuyer(userId)) throw ApiException.unauthorized("User no longer exists");
        if (!repository.isBuyer(userId)) throw new ApiException(HttpStatus.FORBIDDEN, "Only buyers can use a cart");
        expireItems(userId);
    }

    private void expireItems(long userId) {
        OffsetDateTime expiredBefore = OffsetDateTime.now(ZoneOffset.UTC).minusHours(paymentHours);
        repository.expireItems(userId, expiredBefore, expiredBefore.minusHours(24));
    }

    public List<Long> expiredCartOwners() {
        return repository.expiredCartOwners(OffsetDateTime.now(ZoneOffset.UTC).minusHours(paymentHours));
    }

    public void cleanupExpired(long userId) {
        // Same lock as checkout/cart mutations; cleanup must not race a payment.
        if (repository.lockBuyer(userId)) expireItems(userId);
    }

    public static long parseId(String prefix, String value) {
        Long id = PublicId.parse(prefix, value);
        if (id == null || id < 1) throw new ApiException(HttpStatus.BAD_REQUEST, "Invalid " + prefix + " ID");
        return id;
    }

    public Map<String, Object> add(long userId, String productId, Integer quantity) {
        buyer(userId);
        if (quantity == null || quantity != 1) throw new ApiException(HttpStatus.BAD_REQUEST, "Auction lots must have quantity 1");
        Lot lot = repository.latestLot(parseId("PRD", productId))
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Auction product not found"));
        String status = lotStatus(lot, userId, OffsetDateTime.now(ZoneOffset.UTC));
        if (!"AVAILABLE".equals(status)) throw new ApiException(HttpStatus.CONFLICT,
                "Only your won, unpaid lots within the payment deadline can be added");
        long id = repository.add(repository.getOrCreate(userId), lot);
        return Map.of("cart_product_id", PublicId.format("CP", id), "quantity", 1);
    }

    private String lotStatus(Lot lot, long userId, OffsetDateTime now) {
        if (!repository.productAvailable(lot.productId())) return "UNAVAILABLE";
        if (!"ENDED".equals(lot.status()) || lot.endTime().isAfter(now)
                || !Objects.equals(lot.winnerId(), userId)) return "UNAVAILABLE";
        if (!lot.endTime().plusHours(paymentHours).isAfter(now)) return "EXPIRED";
        if (repository.ordered(lot.productId())) return "UNAVAILABLE";
        return "AVAILABLE";
    }

    private Map<String, Object> response(Item item, long userId, OffsetDateTime now) {
        Lot lot = repository.latestLot(item.productId()).orElse(null);
        String status = lot == null || !Objects.equals(item.auctionId(), lot.auctionId())
                ? "UNAVAILABLE" : lotStatus(lot, userId, now);
        if (item.quantity() != 1 || (lot != null && lot.price() != null && item.price().compareTo(lot.price()) != 0)
                || Set.of("INACTIVE", "CANCELLED", "UNAVAILABLE").contains(item.productStatus())) status = "UNAVAILABLE";
        Map<String, Object> row = new LinkedHashMap<>();
        row.put("cart_product_id", PublicId.format("CP", item.id()));
        row.put("product_id", PublicId.format("PRD", item.productId()));
        row.put("product_name", item.name());
        row.put("product_condition", Objects.requireNonNullElse(item.condition(), ""));
        row.put("warehouse_name", Objects.requireNonNullElse(item.warehouse(), ""));
        row.put("image_url", Objects.requireNonNullElse(item.image(), ""));
        row.put("lot_number", item.auctionId() == null ? "" : item.auctionId().toString());
        row.put("quantity", item.quantity());
        row.put("unit_price", item.price());
        row.put("previous_unit_price", null);
        row.put("line_total", item.price().multiply(BigDecimal.valueOf(item.quantity())));
        row.put("item_status", status);
        row.put("is_selected", item.selected() && "AVAILABLE".equals(status));
        row.put("removes_at", "EXPIRED".equals(status) ? lot.endTime().plusHours(paymentHours + 24).toInstant() : null);
        row.put("deadline", lot == null || !Objects.equals(item.auctionId(), lot.auctionId()) ? null
                : Map.of("type", "PAYMENT", "expires_at", lot.endTime().plusHours(paymentHours).toInstant()));
        return row;
    }

    public Map<String, Object> list(long userId, int page, int size) {
        buyer(userId);
        if (page < 1 || size < 1 || size > 50) throw new ApiException(HttpStatus.BAD_REQUEST, "Page must be positive; size must be 1–50");
        long cartId = repository.getOrCreate(userId);
        OffsetDateTime now = OffsetDateTime.now(ZoneOffset.UTC);
        List<Map<String, Object>> rows = repository.items(userId).stream().map(i -> response(i, userId, now)).toList();
        BigDecimal subtotal = rows.stream().filter(r -> Boolean.TRUE.equals(r.get("is_selected")) && "AVAILABLE".equals(r.get("item_status")))
                .map(r -> (BigDecimal) r.get("line_total")).reduce(BigDecimal.ZERO, BigDecimal::add);
        int totalPages = Math.max(1, (rows.size() + size - 1) / size);
        page = Math.min(page, totalPages);
        int from = (page - 1) * size;
        Map<String, Object> result = new LinkedHashMap<>();
        result.put("cart_id", PublicId.format("CART", cartId));
        result.put("currency", "VND");
        result.put("total_items", rows.size());
        result.put("selectable_count", rows.stream().filter(r -> "AVAILABLE".equals(r.get("item_status"))).count());
        result.put("selected_count", rows.stream().filter(r -> Boolean.TRUE.equals(r.get("is_selected"))).count());
        result.put("items", rows.subList(from, Math.min(from + size, rows.size())));
        result.put("pagination", Map.of("page", page, "size", size, "total_items", rows.size(), "total_pages", totalPages));
        result.put("voucher", null);
        BigDecimal tax=subtotal.multiply(new BigDecimal("0.10")).setScale(0,java.math.RoundingMode.HALF_UP);
        result.put("summary", Map.of("subtotal", subtotal, "discount_amount", BigDecimal.ZERO,
                "tax_amount", tax, "shipping_fee", BigDecimal.ZERO, "total_amount", subtotal.add(tax)));
        return result;
    }

    public Map<String, Object> count(long userId) {
        buyer(userId);
        return Map.of("total_items", repository.items(userId).size());
    }

    public void select(long userId, boolean selected, List<String> ids) {
        buyer(userId);
        List<Item> items = repository.items(userId);
        Set<Long> targets = new HashSet<>();
        if (ids == null) items.forEach(i -> targets.add(i.id()));
        else ids.forEach(id -> targets.add(parseId("CP", id)));
        Set<Long> owned = new HashSet<>();
        items.forEach(i -> owned.add(i.id()));
        if (!owned.containsAll(targets)) throw new ApiException(HttpStatus.NOT_FOUND, "Cart item not found");
        if (selected) {
            OffsetDateTime now = OffsetDateTime.now(ZoneOffset.UTC);
            Set<Long> available = new HashSet<>();
            for (Item item : items) {
                if ("AVAILABLE".equals(response(item, userId, now).get("item_status"))) available.add(item.id());
                else if (item.selected()) repository.select(userId, item.id(), false);
            }
            if (ids != null && !available.containsAll(targets))
                throw new ApiException(HttpStatus.CONFLICT, "Expired or unavailable lots cannot be selected");
            targets.retainAll(available);
        }
        targets.forEach(id -> repository.select(userId, id, selected));
    }

    public Map<String, Object> validate(long userId) {
        buyer(userId);
        OffsetDateTime now = OffsetDateTime.now(ZoneOffset.UTC);
        List<Item> selected = repository.items(userId).stream().filter(Item::selected).toList();
        List<Map<String, String>> issues = new ArrayList<>();
        if (selected.isEmpty()) issues.add(Map.of("cart_product_id", "", "code", "EMPTY_SELECTION", "message", "Select at least one lot"));
        for (Item item : selected) {
            String status = (String) response(item, userId, now).get("item_status");
            if (!"AVAILABLE".equals(status)) issues.add(Map.of("cart_product_id", PublicId.format("CP", item.id()),
                    "code", status, "message", "Lot is expired or unavailable"));
        }
        return Map.of("is_valid", issues.isEmpty(), "issues", issues);
    }

    /** Same availability rules as cart, across every page; caller joins this transaction. */
    public List<Map<String,Object>> checkoutItems(long userId) {
        buyer(userId);
        OffsetDateTime now = OffsetDateTime.now(ZoneOffset.UTC);
        List<Map<String,Object>> rows = repository.items(userId).stream().filter(Item::selected)
            .map(i -> response(i, userId, now)).toList();
        if (rows.isEmpty()) throw new ApiException(HttpStatus.CONFLICT, "Select at least one lot before checkout");
        if (rows.stream().anyMatch(row -> !"AVAILABLE".equals(row.get("item_status"))))
            throw new ApiException(HttpStatus.CONFLICT, "Selected lots are expired or unavailable. Review your cart");
        return rows;
    }
}
