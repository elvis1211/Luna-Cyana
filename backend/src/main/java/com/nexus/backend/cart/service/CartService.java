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
    private final AuctionForfeitureService forfeitures;
    private final long paymentHours;
    public CartService(CartRepository repository, AuctionForfeitureService forfeitures,
            @Value("${app.cart.payment-window-hours:24}") long paymentHours) {
        this.repository = repository;
        this.forfeitures = forfeitures;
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
        long productPk = parseId("PRD", productId);
        // BR-MOD-01 / AC-02: sản phẩm chưa duyệt (DRAFT, PENDING_REVIEW, REJECTED) coi như không tồn tại với người mua,
        // dù họ biết product_id. Trả 404 giống chi tiết sản phẩm để không lộ sự tồn tại của sản phẩm.
        if (!repository.productApproved(productPk)) throw new ApiException(HttpStatus.NOT_FOUND, "Auction product not found");
        Lot lot = repository.latestLot(productPk)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Auction product not found"));
        String status = lotStatus(lot, userId, OffsetDateTime.now(ZoneOffset.UTC));
        if (!"AVAILABLE".equals(status) && !"AWAITING_SELLER".equals(status)) throw new ApiException(HttpStatus.CONFLICT,
                "Only your won, unpaid lots within the payment deadline can be added");
        long cartProductId = repository.add(repository.getOrCreate(userId), lot);
        return Map.of("cart_product_id", PublicId.format("CP", cartProductId), "quantity", 1);
    }

    private String lotStatus(Lot lot, long userId, OffsetDateTime now) {
        if (!repository.productAvailable(lot.productId())) return "UNAVAILABLE";
        if (!"ENDED".equals(lot.status()) || lot.endTime().isAfter(now)
                || !Objects.equals(lot.winnerId(), userId)) return "UNAVAILABLE";
        if (repository.forfeited(userId, lot.auctionId())) return "UNAVAILABLE"; // declined: cannot come back to the cart
        // Đang có thanh toán VNPay chưa chốt: hiện trong giỏ nhưng không chọn/thanh toán lại được cho tới khi có kết quả.
        // Thất bại/hết hạn (đơn FAILED) thì lô tự trở lại AVAILABLE.
        if (repository.paymentPending(lot.productId())) return "PAYMENT_PENDING";
        // CHK-01: người bán còn thiếu số đo đóng gói -> chưa có hạn, chưa thanh toán được (giữ trong giỏ, giữ cọc)
        if (lot.payFrom() == null) return repository.ordered(lot.productId()) ? "UNAVAILABLE" : "AWAITING_SELLER";
        // Đang chờ người bán bổ sung dữ liệu: chưa có hạn nên không thể hết hạn (V64)
        if (lot.payFrom() != null && !lot.payFrom().plusHours(paymentHours).isAfter(now)) return "EXPIRED";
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
        row.put("removes_at", "EXPIRED".equals(status) && lot.payFrom() != null ? lot.payFrom().plusHours(paymentHours + 24).toInstant() : null);
        Map<String, Object> deadline = null;
        if (lot != null && Objects.equals(item.auctionId(), lot.auctionId())) {
            deadline = new LinkedHashMap<>();
            // AWAITING_SELLER: người bán đang bổ sung dữ liệu, chưa tính giờ thanh toán (expires_at = null)
            deadline.put("type", lot.payFrom() == null ? "AWAITING_SELLER" : "PAYMENT");
            deadline.put("expires_at", lot.payFrom() == null ? null : lot.payFrom().plusHours(paymentHours).toInstant());
        }
        row.put("deadline", deadline);
        return row;
    }

    public Map<String, Object> list(long userId, int page, int size) {
        buyer(userId);
        if (page < 1 || size < 1 || size > 50) throw new ApiException(HttpStatus.BAD_REQUEST, "Page must be positive; size must be 1–50");
        long cartId = repository.getOrCreate(userId);
        OffsetDateTime now = OffsetDateTime.now(ZoneOffset.UTC);
        List<Map<String, Object>> rows = repository.items(userId).stream().map(i -> response(i, userId, now)).toList();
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
        result.put("summary", summary(rows));
        result.put("payment_window_hours", paymentHours); // cấu hình app.cart.payment-window-hours, giao diện không tự ghi 24 giờ
        return result;
    }

    /** Totals over every selected, payable lot in the cart (all pages). */
    private Map<String, Object> summary(List<Map<String, Object>> rows) {
        BigDecimal subtotal = rows.stream().filter(r -> Boolean.TRUE.equals(r.get("is_selected")) && "AVAILABLE".equals(r.get("item_status")))
                .map(r -> (BigDecimal) r.get("line_total")).reduce(BigDecimal.ZERO, BigDecimal::add);
        BigDecimal tax = subtotal.multiply(new BigDecimal("0.10")).setScale(0, java.math.RoundingMode.HALF_UP);
        return Map.of("subtotal", subtotal, "discount_amount", BigDecimal.ZERO,
                "tax_amount", tax, "shipping_fee", BigDecimal.ZERO, "total_amount", subtotal.add(tax));
    }

    public Map<String, Object> count(long userId) {
        buyer(userId);
        return Map.of("total_items", repository.items(userId).size());
    }

    private static final String LOT_BEING_PAID = "This lot is being paid and cannot be removed";

    private String statusOf(Item item, long userId, OffsetDateTime now) {
        return (String) response(item, userId, now).get("item_status");
    }

    private static ApiException conflict(String message) { return new ApiException(HttpStatus.CONFLICT, message); }

    /**
     * Removing a won lot that can still be paid means declining to pay (FR-CART-02): the buyer's deposit for that
     * auction is forfeited. Overdue winner lots use the same settlement, rather than leaving a HELD deposit behind.
     */
    private BigDecimal forfeitDeposit(long userId, Item item) {
        if (item.auctionId() == null) return BigDecimal.ZERO;
        return forfeitures.decline(userId,item.auctionId());
    }

    /** Removes the lots all-or-nothing (one transaction); returns the cart as it is afterwards. */
    private Map<String, Object> removeLots(long userId, List<Item> targets) {
        OffsetDateTime now = OffsetDateTime.now(ZoneOffset.UTC);
        // Check every target before any forfeiture or deletion, including lots awaiting payment confirmation.
        for (Item item : targets) if (repository.paymentPending(item.productId())) throw conflict(LOT_BEING_PAID);
        BigDecimal forfeited = BigDecimal.ZERO;
        for (Item item : targets.stream().sorted(Comparator.comparing(i -> i.auctionId() == null ? 0L : i.auctionId())).toList()) {
            if (Set.of("AVAILABLE","EXPIRED").contains(statusOf(item,userId,now))) forfeited = forfeited.add(forfeitDeposit(userId,item));
            repository.delete(userId, item.id());
        }
        List<Map<String, Object>> rows = repository.items(userId).stream().map(i -> response(i, userId, now)).toList();
        Map<String, Object> result = new LinkedHashMap<>();
        result.put("message", "Removed from cart");
        result.put("removed_count", targets.size());
        result.put("forfeited_amount", forfeited);
        result.put("total_items", rows.size());
        result.put("selected_count", rows.stream().filter(r -> Boolean.TRUE.equals(r.get("is_selected"))).count());
        result.put("summary", summary(rows));
        return result;
    }

    public Map<String, Object> remove(long userId, String cartProductId) {
        buyer(userId);
        long id = parseId("CP", cartProductId);
        Item item = repository.items(userId).stream().filter(i -> i.id() == id).findFirst()
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Cart item not found"));
        return removeLots(userId, List.of(item));
    }

    /** Removes the lots the buyer sees as selected (selected and still payable), i.e. a decline of each one. */
    public Map<String, Object> removeSelected(long userId) {
        buyer(userId);
        OffsetDateTime now = OffsetDateTime.now(ZoneOffset.UTC);
        List<Item> requested = repository.items(userId).stream().filter(Item::selected).toList();
        // Pending payment hides selection in the response; it must still block the entire removal.
        for (Item item : requested) if (repository.paymentPending(item.productId())) throw conflict(LOT_BEING_PAID);
        List<Item> selected = requested.stream()
                .filter(i -> Boolean.TRUE.equals(response(i, userId, now).get("is_selected"))).toList();
        if (selected.isEmpty()) throw new ApiException(HttpStatus.BAD_REQUEST, "No item selected");
        return removeLots(userId, selected);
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
        if (repository.items(userId).stream().filter(Item::selected).map(i -> response(i, userId, now))
                .anyMatch(row -> "AWAITING_SELLER".equals(row.get("item_status"))))
            throw new ApiException(HttpStatus.CONFLICT, "SELLER_DATA_PENDING: Người bán đang bổ sung số đo đóng gói cho lô này. "
                    + "Thời hạn thanh toán chưa bắt đầu tính; bạn sẽ nhận email khi có thể thanh toán.");
        if (rows.stream().anyMatch(row -> !"AVAILABLE".equals(row.get("item_status"))))
            throw new ApiException(HttpStatus.CONFLICT, "Selected lots are expired or unavailable. Review your cart");
        return rows;
    }
}
