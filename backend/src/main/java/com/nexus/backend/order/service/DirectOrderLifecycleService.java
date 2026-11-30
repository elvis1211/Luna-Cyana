package com.nexus.backend.order.service;

import com.nexus.backend.audit.service.AuditService;
import com.nexus.backend.common.exception.ApiException;
import com.nexus.backend.common.util.PublicId;
import com.nexus.backend.order.repository.OrderRepository;
import com.nexus.backend.payment.dto.CheckoutModels.Address;
import com.nexus.backend.payment.service.GhnService;
import com.nexus.backend.reputation.ReputationRole;
import com.nexus.backend.reputation.ReputationService;
import com.nexus.backend.staffops.common.OpsSettings;
import com.nexus.backend.staffops.common.OpsTasks;
import com.nexus.backend.task.TaskTypes;
import java.math.BigDecimal;
import java.time.Duration;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.ObjectMapper;

/**
 * Vòng đời đơn Mua trên sàn sau khi Buyer đặt (đặc tả v0.8 mục 4.2-4.5, 7.1, 10.2). Mốc thời gian tính từ lúc Buyer đặt:
 * <ul>
 *   <li>0-1 giờ: Seller xác nhận hoặc từ chối (hoàn 100%, không phạt); quá 1 giờ đơn tự xác nhận (BR-FP-01).</li>
 *   <li>Seller huỷ khi GHN chưa lấy hàng: trước 24 giờ không phạt; 24-48 giờ trừ 10 điểm, ghi lý do bất khả kháng thì
 *       chờ Staff xác minh; sau 48 giờ hết quyền huỷ (BR-SEL-01).</li>
 *   <li>Seller tạo vận đơn GHN (quyết định 3A); 48 giờ chưa có vận đơn thì cảnh báo, 72 giờ thì hệ thống huỷ và trừ 20 điểm.</li>
 *   <li>Đã tạo vận đơn mà GHN 4 ngày chưa lấy: chuyển OPERATIONS xử lý, không phạt Seller (BR-SHIP-01).</li>
 *   <li>Buyer gửi yêu cầu huỷ trước khi GHN lấy hàng; Seller chấp thuận thì huỷ, không phạt hai bên (BR-CAN-01).</li>
 *   <li>Huỷ trước khi GHN lấy hàng cộng lại tồn kho đúng một lần; GHN lấy hàng thì trừ hẳn tồn kho (BR-INV-09).</li>
 *   <li>Huỷ hoặc hoàn cả đơn: phí sàn bằng 0, hoàn 100% tiền đã trả (ghi nhận hoàn tiền demo, BR-PAY-02).</li>
 *   <li>Buyer từ chối nhận COD: trừ 10 điểm, phí ship hoàn ghi thành nợ của Buyer (BR-COD-01).</li>
 *   <li>Giao thành công và qua 7 ngày không có khiếu nại đang mở thì đơn hoàn tất.</li>
 * </ul>
 * GHN là demo (đặc tả mục 7.1, 13.1): sự kiện lấy hàng / giao / giao thất bại / từ chối nhận do OPERATIONS ghi nhận.
 */
@Service
public class DirectOrderLifecycleService {

    public static final String PENDING_CONFIRMATION = "PENDING_CONFIRMATION";
    public static final String CONFIRMED = "CONFIRMED";
    public static final String SHIPPING = "SHIPPING";
    public static final String DELIVERED = "DELIVERED";
    public static final String COMPLETED = "COMPLETED";
    public static final String CANCELLED = "CANCELLED";
    public static final String RETURNING = "RETURNING";
    public static final String RETURNED = "RETURNED";
    static final String REF_TYPE = "ORDER";
    /** Độ dài cột commerce.orders.waybill_code (V42) */
    private static final int WAYBILL_CODE_MAX = 100;
    static final List<String> GHN_EVENTS = List.of("PICKED_UP", "DELIVERED", "DELIVERY_FAILED", "BUYER_REFUSED", "RETURNED_TO_SELLER");

    /** Dòng đơn đã khoá FOR UPDATE */
    record Order(long id, long buyerId, Long sellerId, String status, String paymentStatus, String paymentMethod,
                 BigDecimal total, BigDecimal shippingFee, OffsetDateTime orderTime, OffsetDateTime confirmedAt,
                 String waybillCode, OffsetDateTime waybillCreatedAt, OffsetDateTime pickedUpAt, String cancelRequestStatus,
                 OffsetDateTime stockReleasedAt, String cancelPenaltyStatus, int cancelPenaltyPoints) {
        Duration elapsed(OffsetDateTime now) {
            return Duration.between(orderTime, now);
        }

        boolean cod() {
            return "COD".equals(paymentMethod);
        }
    }

    private final JdbcTemplate jdbc;
    private final OrderLifecycleSettings cfg;
    private final ReputationService reputation;
    private final GhnService ghn;
    private final AuditService audit;
    private final OpsTasks tasks;
    private final OpsSettings opsSettings;
    private final ObjectMapper json = new ObjectMapper();

    public DirectOrderLifecycleService(JdbcTemplate jdbc, OrderLifecycleSettings cfg, ReputationService reputation, GhnService ghn,
                                       AuditService audit, OpsTasks tasks, OpsSettings opsSettings) {
        this.jdbc = jdbc;
        this.cfg = cfg;
        this.reputation = reputation;
        this.ghn = ghn;
        this.audit = audit;
        this.tasks = tasks;
        this.opsSettings = opsSettings;
    }

    // ================================================================== Seller

    /** Xác nhận đơn trong 1 giờ đầu */
    @Transactional
    public Map<String, Object> confirm(long sellerId, String orderId) {
        Order o = lockForSeller(sellerId, orderId);
        requireStatus(o, PENDING_CONFIRMATION);
        markConfirmed(o, "SELLER", sellerId);
        return actions(o.id(), "SELLER");
    }

    /** Từ chối trong 1 giờ đầu: huỷ, hoàn 100%, không trừ điểm. Lý do không bắt buộc. */
    @Transactional
    public Map<String, Object> reject(long sellerId, String orderId, String reason) {
        Order o = lockForSeller(sellerId, orderId);
        requireStatus(o, PENDING_CONFIRMATION);
        if (o.elapsed(now()).compareTo(cfg.confirmWithin) >= 0) {
            throw new ApiException(HttpStatus.CONFLICT, "The confirmation window has passed; the order was confirmed automatically");
        }
        cancel(o, "SELLER", sellerId, blankToNull(reason) == null ? "Seller declined the order" : reason.trim(), 0, "NONE");
        return actions(o.id(), "SELLER");
    }

    /**
     * Seller huỷ đơn đã xác nhận khi GHN chưa lấy hàng. Trước 24 giờ không phạt; 24-48 giờ trừ 10 điểm, nếu ghi lý do
     * (bất khả kháng) thì chờ SUPPORT xác minh rồi mới quyết định trừ hay miễn; sau 48 giờ không được huỷ.
     */
    @Transactional
    public Map<String, Object> cancelBySeller(long sellerId, String orderId, String reason) {
        Order o = lockForSeller(sellerId, orderId);
        requireStatus(o, CONFIRMED, PENDING_CONFIRMATION);
        Duration elapsed = o.elapsed(now());
        if (elapsed.compareTo(cfg.cancelDeadline) >= 0) {
            throw new ApiException(HttpStatus.CONFLICT, "The seller cancellation window has closed; the order must be shipped");
        }
        String why = blankToNull(reason);
        if (elapsed.compareTo(cfg.freeCancelWithin) < 0) {
            cancel(o, "SELLER", sellerId, why == null ? "Seller cancelled the order" : why, 0, "NONE");
        } else if (why == null) {
            cancel(o, "SELLER", sellerId, "Seller cancelled the order", cfg.penaltyLateCancel, "APPLIED");
        } else {
            cancel(o, "SELLER", sellerId, why, cfg.penaltyLateCancel, "PENDING_REVIEW");
            tasks.open(TaskTypes.ORDER_CANCEL_REVIEW, REF_TYPE, o.id(), opsSettings.slaSupport);
        }
        return actions(o.id(), "SELLER");
    }

    /** Tạo vận đơn GHN (quyết định 3A). Đơn chưa xác nhận thì tạo vận đơn cũng là xác nhận đơn. */
    @Transactional
    public Map<String, Object> createWaybill(long sellerId, String orderId) {
        Order o = lockForSeller(sellerId, orderId);
        requireStatus(o, CONFIRMED, PENDING_CONFIRMATION);
        if (o.waybillCode() != null) {
            throw new ApiException(HttpStatus.CONFLICT, "This order already has a waybill");
        }
        if (PENDING_CONFIRMATION.equals(o.status())) {
            markConfirmed(o, "SELLER", sellerId);
        }
        // Đơn đặt từ giỏ có thể nhiều dòng hàng của cùng Seller ở nhiều kho: mỗi kho một vận đơn (báo phí cũng tách kiện theo kho)
        List<Map<String, Object>> rows = jdbc.queryForList("""
                select op.product_id, op.quantity, op.unit_price, op.inventory_id, i.warehouse_id,
                       coalesce(op.product_snapshot->>'product_name', p.product_name) as product_name
                from trading.order_product op join catalog.product p on p.product_id = op.product_id
                join catalog.inventory i on i.inventory_id = op.inventory_id
                where op.order_id = ? order by op.order_product_id""", o.id());
        Address address = json.readValue(jdbc.queryForObject("select address_snapshot::text from commerce.orders where order_id = ?",
                String.class, o.id()), Address.class);
        List<GhnService.ParcelWaybill> waybills = ghn.createDirectWaybills(o.id(), address, rows.stream().map(r -> new GhnService.Line(
                ((Number) r.get("product_id")).longValue(), (String) r.get("product_name"), (BigDecimal) r.get("unit_price"),
                ((Number) r.get("quantity")).intValue(), ((Number) r.get("inventory_id")).longValue())).toList(),
                o.cod() ? o.total() : BigDecimal.ZERO);
        if (waybills.isEmpty()) {
            throw new ApiException(HttpStatus.SERVICE_UNAVAILABLE, "GHN did not create any waybill; try again later");
        }
        String codes = String.join(", ", waybills.stream().map(GhnService.ParcelWaybill::trackingCode).toList());
        jdbc.update("update commerce.orders set waybill_code = ?, waybill_created_at = now() where order_id = ?",
                codes.length() <= WAYBILL_CODE_MAX ? codes : waybills.get(0).trackingCode() + " (+" + (waybills.size() - 1) + ")", o.id());
        for (int k = 0; k < waybills.size(); k++) {
            GhnService.ParcelWaybill w = waybills.get(k);
            // Phí GHN báo khi tạo từng kiện; demo không có thì ghi cả phí ship của đơn vào kiện đầu
            BigDecimal fee = w.fee() != null ? w.fee() : k == 0 ? o.shippingFee() : BigDecimal.ZERO;
            jdbc.update("""
                    insert into logistics.shipment (order_id, warehouse_id, carrier_name, tracking_number, shipping_fee, cod_amount, status)
                    values (?, ?, 'GHN', ?, ?, ?, 'CREATED')""", o.id(), w.warehouseId(), w.trackingCode(), fee, w.codAmount());
        }
        history(o.id(), CONFIRMED, "SELLER", sellerId, (waybills.size() > 1 ? "Waybills created: " : "Waybill created: ") + codes
                + (waybills.get(0).demo() ? " (GHN demo)" : ""));
        return actions(o.id(), "SELLER");
    }

    /** Seller trả lời yêu cầu huỷ của Buyer. Chấp thuận: huỷ, hoàn 100%, không phạt hai bên. */
    @Transactional
    public Map<String, Object> respondCancelRequest(long sellerId, String orderId, boolean approve, String note) {
        Order o = lockForSeller(sellerId, orderId);
        if (!"PENDING".equals(o.cancelRequestStatus())) {
            throw new ApiException(HttpStatus.CONFLICT, "There is no pending cancellation request");
        }
        if (approve) {
            requireStatus(o, CONFIRMED, PENDING_CONFIRMATION);
            jdbc.update("update commerce.orders set cancel_request_status = 'APPROVED' where order_id = ?", o.id());
            cancel(o, "BUYER", o.buyerId(), "Buyer cancellation approved by seller", 0, "NONE");
        } else {
            jdbc.update("update commerce.orders set cancel_request_status = 'REJECTED' where order_id = ?", o.id());
            history(o.id(), o.status(), "SELLER", sellerId, "Buyer cancellation request rejected" + suffix(note));
        }
        return actions(o.id(), "SELLER");
    }

    // ================================================================== Buyer

    /** Buyer gửi yêu cầu huỷ khi GHN chưa lấy hàng (BR-CAN-01) */
    @Transactional
    public Map<String, Object> requestCancel(long buyerId, String orderId, String reason) {
        Order o = lock(orderId);
        if (o.buyerId() != buyerId) {
            throw new ApiException(HttpStatus.NOT_FOUND, "Order not found");
        }
        requireStatus(o, CONFIRMED, PENDING_CONFIRMATION);
        if ("PENDING".equals(o.cancelRequestStatus())) {
            throw new ApiException(HttpStatus.CONFLICT, "A cancellation request is already pending");
        }
        jdbc.update("""
                update commerce.orders set cancel_request_status = 'PENDING', cancel_request_reason = ?, cancel_requested_at = now()
                where order_id = ?""", blankToNull(reason), o.id());
        history(o.id(), o.status(), "BUYER", buyerId, "Buyer requested cancellation" + suffix(reason));
        return actions(o.id(), "BUYER");
    }

    // ================================================================== Staff

    /**
     * OPERATIONS ghi nhận sự kiện GHN (GHN demo): PICKED_UP, DELIVERED, DELIVERY_FAILED, BUYER_REFUSED (chỉ COD),
     * RETURNED_TO_SELLER. Sai trạng thái trả 409 nên không chuyển trạng thái ngoài bảng 10.2.
     */
    @Transactional
    public Map<String, Object> ghnEvent(long staffId, String orderId, String event, String note) {
        String e = event == null ? null : event.trim().toUpperCase(java.util.Locale.ROOT);
        if (e == null || !GHN_EVENTS.contains(e)) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "event must be one of " + GHN_EVENTS);
        }
        Order o = lock(orderId);
        switch (e) {
            case "PICKED_UP" -> {
                requireStatus(o, CONFIRMED);
                if (o.waybillCode() == null) {
                    throw new ApiException(HttpStatus.CONFLICT, "The order has no waybill yet");
                }
                // Hàng rời kho: trừ hẳn tồn kho, bỏ phần đang giữ
                jdbc.update("""
                        update catalog.inventory i set total_quantity = greatest(i.total_quantity - op.quantity, 0),
                               reserved_quantity = greatest(i.reserved_quantity - op.quantity, 0)
                        from trading.order_product op where op.order_id = ? and op.inventory_id = i.inventory_id""", o.id());
                jdbc.update("update commerce.orders set order_status = 'SHIPPING', picked_up_at = now() where order_id = ?", o.id());
                jdbc.update("update logistics.shipment set status = 'PICKED', shipped_at = now(), updated_at = now() where order_id = ?", o.id());
                if ("PENDING".equals(o.cancelRequestStatus())) {
                    jdbc.update("update commerce.orders set cancel_request_status = 'REJECTED' where order_id = ?", o.id());
                }
                closeTask(TaskTypes.ORDER_PICKUP_DELAY, o.id(), staffId, "PICKED_UP");
                history(o.id(), SHIPPING, "STAFF", staffId, "GHN picked up the parcel" + suffix(note));
            }
            case "DELIVERED" -> {
                requireStatus(o, SHIPPING);
                jdbc.update("update commerce.orders set order_status = 'DELIVERED' where order_id = ?", o.id());
                jdbc.update("update logistics.shipment set status = 'DELIVERED', delivered_at = now(), updated_at = now() where order_id = ?", o.id());
                history(o.id(), DELIVERED, "STAFF", staffId, "GHN delivered the parcel" + suffix(note));
            }
            case "DELIVERY_FAILED", "BUYER_REFUSED" -> {
                requireStatus(o, SHIPPING);
                boolean refused = "BUYER_REFUSED".equals(e);
                if (refused && !o.cod()) {
                    throw new ApiException(HttpStatus.CONFLICT, "Only cash-on-delivery orders can be refused at delivery");
                }
                jdbc.update("update commerce.orders set order_status = 'RETURNING', return_cause = ? where order_id = ?", e, o.id());
                jdbc.update("update logistics.shipment set status = 'RETURNING', failed_reason = ?, updated_at = now() where order_id = ?",
                        refused ? "Buyer refused the COD parcel" : blankToNull(note), o.id());
                if (refused) {
                    // Buyer từ chối nhận COD: trừ 10 điểm, phí ship hoàn là nợ của Buyer (trừ vào lần thanh toán sau)
                    reputation.changeScore(o.buyerId(), ReputationRole.BUYER, -cfg.penaltyCodRefusal, "Từ chối nhận hàng COD",
                            REF_TYPE, publicId(o.id()), "cod-refusal:" + o.id());
                    if (o.shippingFee() != null && o.shippingFee().signum() > 0) {
                        jdbc.update("""
                                insert into commerce.buyer_debt (buyer_id, order_id, amount, reason) values (?, ?, ?, ?)
                                on conflict (order_id) do nothing""", o.buyerId(), o.id(), o.shippingFee(),
                                "Phí ship hoàn do từ chối nhận hàng COD " + publicId(o.id()));
                    }
                }
                history(o.id(), RETURNING, "STAFF", staffId, (refused ? "Buyer refused the COD parcel" : "GHN delivery failed") + suffix(note));
            }
            default -> { // RETURNED_TO_SELLER
                requireStatus(o, RETURNING);
                jdbc.update("update commerce.orders set order_status = 'RETURNED', returned_at = now(), platform_fee = 0 where order_id = ?", o.id());
                jdbc.update("update logistics.shipment set status = 'RETURNED', updated_at = now() where order_id = ?", o.id());
                refundIfPaid(o, "Parcel returned to seller before delivery");
                history(o.id(), RETURNED, "STAFF", staffId, "Parcel returned to seller" + suffix(note));
            }
        }
        audit.record(staffId, "GHN_EVENT_RECORDED", REF_TYPE, publicId(o.id()), blankToNull(note), null,
                Map.of("order_status", o.status()), Map.of("event", e));
        return actions(o.id(), "STAFF");
    }

    /** OPERATIONS huỷ đơn khi GHN không lấy hàng sau 4 ngày (lỗi GHN): hoàn 100%, không phạt Seller */
    @Transactional
    public Map<String, Object> cancelForPickupDelay(long staffId, String orderId, String reason) {
        Order o = lock(orderId);
        long taskId = tasks.requireHeld(TaskTypes.ORDER_PICKUP_DELAY, REF_TYPE, o.id(), staffId);
        requireStatus(o, CONFIRMED);
        String why = required(reason, "reason");
        cancel(o, "STAFF", staffId, "GHN did not pick up the parcel: " + why, 0, "NONE");
        tasks.complete(taskId, staffId, "CANCELLED");
        audit.record(staffId, "ORDER_CANCELLED_PICKUP_DELAY", REF_TYPE, publicId(o.id()), why, null,
                Map.of("order_status", o.status()), Map.of("order_status", CANCELLED));
        return actions(o.id(), "STAFF");
    }

    /** SUPPORT xác minh lý do bất khả kháng khi Seller huỷ ở giờ 24-48: miễn (WAIVED) hoặc trừ điểm (APPLIED) */
    @Transactional
    public Map<String, Object> decideCancelPenalty(long staffId, String orderId, boolean waive, String note) {
        Order o = lock(orderId);
        long taskId = tasks.requireHeld(TaskTypes.ORDER_CANCEL_REVIEW, REF_TYPE, o.id(), staffId);
        if (!"PENDING_REVIEW".equals(o.cancelPenaltyStatus())) {
            throw new ApiException(HttpStatus.CONFLICT, "This cancellation is not waiting for review");
        }
        String why = required(note, "note");
        if (!waive) {
            reputation.changeScore(o.sellerId(), ReputationRole.SELLER, -o.cancelPenaltyPoints(),
                    "Huỷ đơn từ giờ 24 đến 48, lý do không được chấp nhận", REF_TYPE, publicId(o.id()), "order-cancel:" + o.id());
        }
        jdbc.update("update commerce.orders set cancel_penalty_status = ? where order_id = ?", waive ? "WAIVED" : "APPLIED", o.id());
        tasks.complete(taskId, staffId, waive ? "WAIVED" : "APPLIED");
        audit.record(staffId, waive ? "ORDER_CANCEL_PENALTY_WAIVED" : "ORDER_CANCEL_PENALTY_APPLIED", REF_TYPE, publicId(o.id()), why,
                null, Map.of("cancel_penalty_status", "PENDING_REVIEW"), Map.of("cancel_penalty_status", waive ? "WAIVED" : "APPLIED"));
        return actions(o.id(), "STAFF");
    }

    // ================================================================== Job (DirectOrderLifecycleJob)

    public List<Long> dueAutoConfirm() {
        return jdbc.queryForList("""
                select order_id from commerce.orders where source_type = 'DIRECT_SALE' and order_status = 'PENDING_CONFIRMATION'
                  and order_time <= now() - ? * interval '1 second' order by order_time limit 200""", Long.class, cfg.confirmWithin.toSeconds());
    }

    /** Quá 1 giờ Seller chưa thao tác: đơn tự xác nhận. COD tự xác nhận không có nghĩa là đã thanh toán (BR-COD-01). */
    @Transactional
    public boolean autoConfirm(long orderId) {
        Order o = lock(orderId);
        if (!PENDING_CONFIRMATION.equals(o.status()) || o.elapsed(now()).compareTo(cfg.confirmWithin) < 0) {
            return false;
        }
        markConfirmed(o, "AUTO", null);
        return true;
    }

    public List<Long> dueWaybillWarning() {
        return jdbc.queryForList("""
                select order_id from commerce.orders where source_type = 'DIRECT_SALE' and order_status = 'CONFIRMED'
                  and waybill_code is null and waybill_warning_at is null
                  and order_time <= now() - ? * interval '1 second' order by order_time limit 200""", Long.class, cfg.cancelDeadline.toSeconds());
    }

    /** 48 giờ chưa tạo vận đơn: cảnh báo Seller (ghi vào lịch sử đơn, API trạng thái đơn trả cờ cảnh báo) */
    @Transactional
    public boolean warnNoWaybill(long orderId) {
        Order o = lock(orderId);
        if (!CONFIRMED.equals(o.status()) || o.waybillCode() != null || o.elapsed(now()).compareTo(cfg.cancelDeadline) < 0) {
            return false;
        }
        int updated = jdbc.update("update commerce.orders set waybill_warning_at = now() where order_id = ? and waybill_warning_at is null", o.id());
        if (updated > 0) {
            history(o.id(), CONFIRMED, "SYSTEM", null, "Warning: no GHN waybill after " + cfg.cancelDeadline.toHours()
                    + " hours; the order is cancelled automatically at " + cfg.autoCancelAfter.toHours() + " hours");
        }
        return updated > 0;
    }

    public List<Long> dueAutoCancel() {
        return jdbc.queryForList("""
                select order_id from commerce.orders where source_type = 'DIRECT_SALE'
                  and order_status in ('PENDING_CONFIRMATION', 'CONFIRMED') and waybill_code is null
                  and order_time <= now() - ? * interval '1 second' order by order_time limit 200""", Long.class, cfg.autoCancelAfter.toSeconds());
    }

    /** 72 giờ chưa có vận đơn: hệ thống huỷ, hoàn 100% cho Buyer, trừ 20 điểm Seller (lỗi Seller) */
    @Transactional
    public boolean autoCancelNoWaybill(long orderId) {
        Order o = lock(orderId);
        if (!List.of(PENDING_CONFIRMATION, CONFIRMED).contains(o.status()) || o.waybillCode() != null
                || o.elapsed(now()).compareTo(cfg.autoCancelAfter) < 0) {
            return false;
        }
        cancel(o, "SYSTEM", null, "No GHN waybill within " + cfg.autoCancelAfter.toHours() + " hours", cfg.penaltyNoWaybill, "APPLIED");
        return true;
    }

    public List<Long> duePickupDelay() {
        return jdbc.queryForList("""
                select order_id from commerce.orders where source_type = 'DIRECT_SALE' and order_status = 'CONFIRMED'
                  and waybill_created_at is not null and pickup_delay_flagged_at is null
                  and waybill_created_at <= now() - ? * interval '1 second' order by waybill_created_at limit 200""",
                Long.class, cfg.pickupDelayAfter.toSeconds());
    }

    /** Đã tạo vận đơn mà GHN 4 ngày chưa lấy hàng: mở task OPERATIONS, không phạt Seller (lỗi GHN) */
    @Transactional
    public boolean flagPickupDelay(long orderId) {
        Order o = lock(orderId);
        if (!CONFIRMED.equals(o.status()) || o.waybillCreatedAt() == null
                || Duration.between(o.waybillCreatedAt(), now()).compareTo(cfg.pickupDelayAfter) < 0) {
            return false;
        }
        int updated = jdbc.update("update commerce.orders set pickup_delay_flagged_at = now() where order_id = ? and pickup_delay_flagged_at is null", o.id());
        if (updated > 0) {
            tasks.open(TaskTypes.ORDER_PICKUP_DELAY, REF_TYPE, o.id(), opsSettings.slaOutbound);
            history(o.id(), CONFIRMED, "SYSTEM", null, "GHN has not picked up the parcel after " + cfg.pickupDelayAfter.toDays()
                    + " days; handed to Operations (no seller penalty)");
        }
        return updated > 0;
    }

    public List<Long> dueCompletion() {
        return jdbc.queryForList("""
                select o.order_id from commerce.orders o
                where o.source_type = 'DIRECT_SALE' and o.order_status = 'DELIVERED'
                  and (select max(s.delivered_at) from logistics.shipment s where s.order_id = o.order_id) <= now() - ? * interval '1 second'
                  and not exists (select 1 from ops.complaint c where c.order_id = o.order_id and c.status in ('NEW', 'AWAITING_RETURN'))
                order by o.order_id limit 200""", Long.class, cfg.completeAfter.toSeconds());
    }

    /** Hết 7 ngày sau khi giao, không có Return đang xử lý: đơn hoàn tất (đủ điều kiện +2 điểm và payout) */
    @Transactional
    public boolean complete(long orderId) {
        Order o = lock(orderId);
        if (!DELIVERED.equals(o.status())) {
            return false;
        }
        int updated = jdbc.update("""
                update commerce.orders o set order_status = 'COMPLETED', completed_at = now()
                where o.order_id = ? and o.order_status = 'DELIVERED'
                  and not exists (select 1 from ops.complaint c where c.order_id = o.order_id and c.status in ('NEW', 'AWAITING_RETURN'))""", o.id());
        if (updated > 0) {
            history(o.id(), COMPLETED, "SYSTEM", null, "Return window closed");
        }
        return updated > 0;
    }

    // ================================================================== Trạng thái và hành động khả dụng

    /** Trạng thái vòng đời, các mốc thời gian và thao tác khả dụng cho từng bên (giao diện dùng để hiện nút và đồng hồ) */
    /**
     * Danh sách cho OPERATIONS ghi sự kiện GHN (demo): đơn Mua trên sàn đã có vận đơn, chưa kết thúc giao/hoàn.
     * status: CONFIRMED (chờ GHN lấy), SHIPPING, RETURNING; delayed = chỉ đơn bị gắn cờ GHN không lấy hàng sau 4 ngày.
     */
    @Transactional(readOnly = true)
    public Map<String, Object> staffList(String status, boolean delayed) {
        List<String> allowed = List.of(CONFIRMED, SHIPPING, "RETURNING");
        String st = status == null || status.isBlank() ? null : status.trim().toUpperCase(java.util.Locale.ROOT);
        if (st != null && !allowed.contains(st)) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "status must be one of " + allowed);
        }
        List<Map<String, Object>> rows = jdbc.queryForList("""
                select o.order_id, o.order_status, o.payment_method_code, o.order_time, o.waybill_code, o.waybill_created_at,
                       o.picked_up_at, o.pickup_delay_flagged_at, o.total_amount,
                       (select coalesce(op.product_snapshot->>'product_name', p.product_name) from trading.order_product op
                        join catalog.product p on p.product_id = op.product_id where op.order_id = o.order_id order by op.order_product_id limit 1) as product_name,
                       (select count(*) from trading.order_product op where op.order_id = o.order_id) as line_count,
                       coalesce(sp.full_name, su.user_name) as seller_name, coalesce(bp.full_name, bu.user_name) as buyer_name
                from commerce.orders o
                left join identity.users su on su.user_id = o.seller_id left join identity.profile sp on sp.user_id = o.seller_id
                join identity.users bu on bu.user_id = o.user_id left join identity.profile bp on bp.user_id = o.user_id
                where o.source_type = 'DIRECT_SALE' and o.waybill_code is not null
                  and o.order_status in ('CONFIRMED', 'SHIPPING', 'RETURNING')
                  and (cast(? as varchar) is null or o.order_status = ?)
                  and (not ? or o.pickup_delay_flagged_at is not null)
                order by (o.pickup_delay_flagged_at is not null) desc, o.waybill_created_at, o.order_id
                limit 200""", st, st, delayed);
        List<Map<String, Object>> data = new ArrayList<>();
        for (Map<String, Object> r : rows) {
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("order_id", publicId(((Number) r.get("order_id")).longValue()));
            m.put("order_status", r.get("order_status"));
            m.put("payment_method", r.get("payment_method_code"));
            m.put("order_time", ts(r.get("order_time")));
            m.put("waybill_code", r.get("waybill_code"));
            m.put("waybill_created_at", ts(r.get("waybill_created_at")));
            m.put("picked_up_at", ts(r.get("picked_up_at")));
            m.put("pickup_delayed", r.get("pickup_delay_flagged_at") != null);
            m.put("total_amount", r.get("total_amount"));
            m.put("product_name", r.get("product_name"));
            m.put("line_count", r.get("line_count"));
            m.put("seller_name", r.get("seller_name"));
            m.put("buyer_name", r.get("buyer_name"));
            data.add(m);
        }
        return Map.of("data", data);
    }

    /** JdbcTemplate trả timestamptz dạng java.sql.Timestamp: đổi sang OffsetDateTime để JSON ra chuỗi ISO như các API khác */
    private static Object ts(Object v) {
        return v instanceof java.sql.Timestamp t ? t.toInstant().atOffset(java.time.ZoneOffset.UTC) : v;
    }

    @Transactional(readOnly = true)
    public Map<String, Object> actionsForBuyer(long buyerId, String orderId) {
        Order o = find(orderId);
        if (o.buyerId() != buyerId) {
            throw new ApiException(HttpStatus.NOT_FOUND, "Order not found");
        }
        return actions(o.id(), "BUYER");
    }

    @Transactional(readOnly = true)
    public Map<String, Object> actionsForSeller(long sellerId, String orderId) {
        Order o = find(orderId);
        if (o.sellerId() == null || o.sellerId() != sellerId) {
            throw new ApiException(HttpStatus.NOT_FOUND, "Order not found");
        }
        return actions(o.id(), "SELLER");
    }

    Map<String, Object> actions(long orderId, String viewer) {
        Order o = load(orderId, false);
        OffsetDateTime now = now();
        Duration elapsed = o.elapsed(now);
        boolean beforePickup = List.of(PENDING_CONFIRMATION, CONFIRMED).contains(o.status());
        List<String> available = new ArrayList<>();
        if ("SELLER".equals(viewer)) {
            if (PENDING_CONFIRMATION.equals(o.status()) && elapsed.compareTo(cfg.confirmWithin) < 0) {
                available.add("CONFIRM");
                available.add("REJECT");
            }
            if (beforePickup && o.waybillCode() == null) {
                available.add("CREATE_WAYBILL");
            }
            if (beforePickup && elapsed.compareTo(cfg.cancelDeadline) < 0) {
                available.add("CANCEL");
            }
            if ("PENDING".equals(o.cancelRequestStatus()) && beforePickup) {
                available.add("RESPOND_CANCEL_REQUEST");
            }
        } else if ("BUYER".equals(viewer) && beforePickup && !"PENDING".equals(o.cancelRequestStatus())) {
            available.add("REQUEST_CANCEL");
        } else if ("BUYER".equals(viewer) && DELIVERED.equals(o.status()) && !Boolean.TRUE.equals(jdbc.queryForObject("""
                select exists (select 1 from ops.complaint c where c.order_id = ? and c.status in ('NEW', 'AWAITING_RETURN'))""",
                Boolean.class, o.id()))) {
            // Hàng đã tới: Buyer xác nhận sớm (POST /orders/{id}/confirm-received) hoặc để hệ thống tự hoàn tất sau 7 ngày
            available.add("CONFIRM_RECEIVED");
        }
        String penaltyIfCancelNow = !beforePickup || elapsed.compareTo(cfg.cancelDeadline) >= 0 ? null
                : elapsed.compareTo(cfg.freeCancelWithin) < 0 ? "NONE" : "LATE_CANCEL_" + cfg.penaltyLateCancel;
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("order_id", publicId(o.id()));
        m.put("order_status", o.status());
        m.put("payment_status", o.paymentStatus());
        m.put("payment_method", o.paymentMethod());
        m.put("order_time", o.orderTime());
        m.put("confirm_deadline", o.orderTime().plus(cfg.confirmWithin));
        m.put("free_cancel_until", o.orderTime().plus(cfg.freeCancelWithin));
        m.put("seller_cancel_until", o.orderTime().plus(cfg.cancelDeadline));
        m.put("waybill_deadline", o.orderTime().plus(cfg.cancelDeadline));
        m.put("auto_cancel_at", o.waybillCode() == null && beforePickup ? o.orderTime().plus(cfg.autoCancelAfter) : null);
        m.put("waybill_warning", jdbc.queryForObject("select waybill_warning_at is not null from commerce.orders where order_id = ?", Boolean.class, o.id()));
        m.put("seller_cancel_penalty_now", "SELLER".equals(viewer) ? penaltyIfCancelNow : null);
        m.put("confirmed_at", o.confirmedAt());
        m.put("waybill_code", o.waybillCode());
        m.put("waybill_created_at", o.waybillCreatedAt());
        m.put("picked_up_at", o.pickedUpAt());
        m.put("cancel_request_status", o.cancelRequestStatus());
        m.put("cancel_penalty_status", o.cancelPenaltyStatus());
        m.put("available_actions", available);
        return m;
    }

    // ================================================================== nội bộ

    private void markConfirmed(Order o, String by, Long actorId) {
        jdbc.update("update commerce.orders set order_status = 'CONFIRMED', confirmed_at = now(), confirmed_by = ? where order_id = ?", by, o.id());
        history(o.id(), CONFIRMED, "AUTO".equals(by) ? "SYSTEM" : "SELLER", actorId,
                "AUTO".equals(by) ? "Confirmed automatically after " + cfg.confirmWithin.toMinutes() + " minutes" : "Seller confirmed the order");
    }

    /**
     * Huỷ đơn trước khi GHN lấy hàng: huỷ vận đơn (nếu có), cộng lại tồn kho đúng một lần, hoàn 100% tiền đã trả,
     * phí sàn bằng 0, trừ điểm Seller nếu penaltyStatus = APPLIED.
     */
    private void cancel(Order o, String byType, Long actorId, String reason, int penalty, String penaltyStatus) {
        if (o.waybillCode() != null && o.pickedUpAt() == null) {
            // Đơn nhiều kho có nhiều vận đơn: huỷ từng vận đơn theo bảng shipment (đơn cũ chưa có dòng shipment thì huỷ theo waybill_code)
            List<String> codes = jdbc.queryForList("""
                    select tracking_number from logistics.shipment
                    where order_id = ? and carrier_name = 'GHN' and tracking_number is not null order by shipment_id""", String.class, o.id());
            (codes.isEmpty() ? List.of(o.waybillCode()) : codes).forEach(ghn::cancelWaybill);
            jdbc.update("update logistics.shipment set status = 'CANCELLED', updated_at = now() where order_id = ?", o.id());
        }
        if (o.stockReleasedAt() == null) {
            jdbc.update("""
                    update catalog.inventory i set reserved_quantity = greatest(i.reserved_quantity - op.quantity, 0)
                    from trading.order_product op where op.order_id = ? and op.inventory_id = i.inventory_id""", o.id());
        }
        jdbc.update("""
                update commerce.orders set order_status = 'CANCELLED', cancelled_at = now(), cancelled_by = ?, cancel_reason = ?,
                       cancel_penalty_points = ?, cancel_penalty_status = ?, platform_fee = 0,
                       stock_released_at = coalesce(stock_released_at, now()),
                       cancel_request_status = case when cancel_request_status = 'PENDING' then
                           case when ? = 'BUYER' then 'APPROVED' else 'REJECTED' end else cancel_request_status end
                where order_id = ?""", byType, reason, penalty, penaltyStatus, byType, o.id());
        if (o.cod() && !"PAID".equals(o.paymentStatus())) {
            jdbc.update("update commerce.payment set status = 'CANCELLED' where order_id = ? and status in ('UNPAID', 'PENDING')", o.id());
        }
        refundIfPaid(o, reason);
        history(o.id(), CANCELLED, byType, actorId, reason);
        if ("APPLIED".equals(penaltyStatus) && penalty > 0 && o.sellerId() != null) {
            reputation.changeScore(o.sellerId(), ReputationRole.SELLER, -penalty,
                    "SYSTEM".equals(byType) ? "Không tạo vận đơn, đơn tự huỷ ở mốc " + cfg.autoCancelAfter.toHours() + " giờ"
                            : "Huỷ đơn từ giờ " + cfg.freeCancelWithin.toHours() + " đến " + cfg.cancelDeadline.toHours(),
                    REF_TYPE, publicId(o.id()), "order-cancel:" + o.id());
        }
    }

    /**
     * Hoàn 100% tiền đã trả vào ví Luna Cyana, kể cả VNPay sandbox (quyết định 26/11/2026).
     * Không gọi hoàn ngân hàng. Khoá đơn và đổi payment trong cùng transaction để retry không cộng trùng.
     */
    private void refundIfPaid(Order o, String reason) {
        if (!"PAID".equals(o.paymentStatus())) {
            return;
        }
        Long paymentId = jdbc.queryForObject("select min(payment_id) from commerce.payment where order_id = ? and status = 'SUCCESS'",
                Long.class, o.id());
        if (paymentId == null) {
            throw new ApiException(HttpStatus.CONFLICT, "Chưa tìm thấy khoản thanh toán thành công để hoàn tiền; cần đối soát trước khi huỷ");
        }
        if (paymentId != null) {
            jdbc.update("insert into commerce.refund (payment_id, amount, reason, status) values (?, ?, ?, 'RECORDED')",
                    paymentId, o.total(), reason);
            jdbc.update("update commerce.payment set status = 'REFUNDED' where payment_id = ?", paymentId);
            if (com.nexus.backend.order.repository.DirectOrderRepository.PROVIDER_WALLET.equals(o.paymentMethod())
                    || "VNPAY".equals(o.paymentMethod())) {
                jdbc.update("insert into commerce.wallet (user_id, balance, held_balance) values (?, 0, 0) on conflict (user_id) do nothing", o.buyerId());
                long wallet = jdbc.queryForObject("select wallet_id from commerce.wallet where user_id = ? for update", Long.class, o.buyerId());
                jdbc.update("update commerce.wallet set balance = balance + ? where wallet_id = ?", o.total(), wallet);
                jdbc.update("""
                        insert into commerce.wallet_transaction (wallet_id, transaction_type, amount, status, payment_id)
                        values (?, 'REFUND', ?, 'SUCCESS', ?)""", wallet, o.total(), paymentId);
            }
        }
        jdbc.update("update commerce.orders set payment_status = 'REFUNDED' where order_id = ?", o.id());
        // Hoàn cả phần nợ cũ đã thu qua đơn này -> khoản nợ mở lại, không bị xoá mất (ORD-03 mục nghi ngờ WALLET + huỷ)
        jdbc.update("""
                update commerce.buyer_debt set status = 'OPEN', settled_order_id = null, settled_at = null, reserved_order_id = null
                where settled_order_id = ? and status = 'SETTLED'""", o.id());
    }

    private void closeTask(String type, long orderId, long staffId, String result) {
        jdbc.update("""
                update ops.staff_task set status = 'DONE', closed_at = now(), result = ?, lease_expires_at = null,
                       assignee_id = coalesce(assignee_id, ?), claimed_at = coalesce(claimed_at, now())
                where task_type = ? and ref_type = ? and ref_id = ? and status in ('OPEN', 'IN_PROGRESS')""",
                result, staffId, type, REF_TYPE, orderId);
    }

    private Order lockForSeller(long sellerId, String orderId) {
        Order o = lock(orderId);
        if (o.sellerId() == null || o.sellerId() != sellerId) {
            throw new ApiException(HttpStatus.NOT_FOUND, "Order not found");
        }
        return o;
    }

    private Order lock(String orderId) {
        return load(parse(orderId), true);
    }

    private Order lock(long orderId) {
        return load(orderId, true);
    }

    private Order find(String orderId) {
        return load(parse(orderId), false);
    }

    private Order load(long id, boolean forUpdate) {
        List<Order> rows = jdbc.query("""
                select order_id, user_id, seller_id, order_status, payment_status, payment_method_code, total_amount, shipping_fee,
                       order_time, confirmed_at, waybill_code, waybill_created_at, picked_up_at, cancel_request_status,
                       stock_released_at, cancel_penalty_status, cancel_penalty_points
                from commerce.orders where order_id = ? and source_type = 'DIRECT_SALE'""" + (forUpdate ? " for update" : ""),
                (rs, i) -> new Order(rs.getLong(1), rs.getLong(2), rs.getObject(3, Long.class), rs.getString(4), rs.getString(5),
                        rs.getString(6), rs.getBigDecimal(7), rs.getBigDecimal(8), rs.getObject(9, OffsetDateTime.class),
                        rs.getObject(10, OffsetDateTime.class), rs.getString(11), rs.getObject(12, OffsetDateTime.class),
                        rs.getObject(13, OffsetDateTime.class), rs.getString(14), rs.getObject(15, OffsetDateTime.class),
                        rs.getString(16), rs.getInt(17)), id);
        if (rows.isEmpty()) {
            throw new ApiException(HttpStatus.NOT_FOUND, "Order not found");
        }
        return rows.get(0);
    }

    private static long parse(String orderId) {
        Long id = PublicId.parse(OrderRepository.ORDER_PREFIX, orderId);
        if (id == null) {
            throw new ApiException(HttpStatus.NOT_FOUND, "Order not found");
        }
        return id;
    }

    private static void requireStatus(Order o, String... allowed) {
        if (!List.of(allowed).contains(o.status())) {
            throw new ApiException(HttpStatus.CONFLICT, "Order status " + o.status() + " does not allow this action");
        }
    }

    private void history(long orderId, String status, String actorType, Long actorId, String reason) {
        jdbc.update("insert into commerce.order_status_history(order_id,status,actor_type,actor_id,reason) values (?,?,?,?,?)",
                orderId, status, actorType, actorId, reason);
    }

    static String publicId(long id) {
        return PublicId.format(OrderRepository.ORDER_PREFIX, id);
    }

    private static String blankToNull(String s) {
        return s == null || s.isBlank() ? null : s.trim();
    }

    private static String required(String s, String field) {
        String v = blankToNull(s);
        if (v == null) {
            throw new ApiException(HttpStatus.BAD_REQUEST, field + " is required");
        }
        return v;
    }

    private static String suffix(String note) {
        String n = blankToNull(note);
        return n == null ? "" : ": " + n;
    }

    static OffsetDateTime now() {
        return OffsetDateTime.now(ZoneOffset.UTC).truncatedTo(ChronoUnit.MICROS);
    }
}
