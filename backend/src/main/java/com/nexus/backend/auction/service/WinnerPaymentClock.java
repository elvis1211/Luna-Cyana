package com.nexus.backend.auction.service;

import com.nexus.backend.auction.entity.Auction;
import com.nexus.backend.auth.service.MailService;
import com.nexus.backend.product.service.PackedMeasurements;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.time.format.DateTimeFormatter;
import java.util.List;
import java.util.Map;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;

/**
 * Đồng hồ thanh toán của người thắng đấu giá (chốt 27/11/2026).
 * Người bán còn thiếu dữ liệu bắt buộc để thanh toán (số đo đóng gói tính phí GHN) thì hạn thanh toán chưa chạy:
 * không có hạn, không tịch thu cọc. Khi dữ liệu đủ (bản bổ sung được duyệt), hệ thống bắt đầu tính đủ cửa sổ thanh toán
 * từ lúc đó và báo người mua qua email. Người bán nhận email kèm liên hệ của người mua để gọi báo nếu cần.
 */
@Service
public class WinnerPaymentClock {

    private static final Logger log = LoggerFactory.getLogger(WinnerPaymentClock.class);
    private static final ZoneOffset VIETNAM = ZoneOffset.ofHours(7);
    private static final DateTimeFormatter AT = DateTimeFormatter.ofPattern("HH:mm 'ngày' dd/MM/yyyy");

    private final JdbcTemplate jdbc;
    private final long paymentHours;

    @Autowired(required = false)
    private MailService mail;

    /** Mẫu "Xác nhận thắng đấu giá" (AUCTION_WIN) Admin soạn; không có thì dùng nội dung mặc định */
    @Autowired(required = false)
    private com.nexus.backend.admin.NotificationTemplateService templates;

    public WinnerPaymentClock(JdbcTemplate jdbc, @Value("${app.cart.payment-window-hours:24}") long paymentHours) {
        this.jdbc = jdbc;
        this.paymentHours = paymentHours;
    }

    /** Hạn thanh toán từ mốc bắt đầu tính giờ; null khi đang chờ người bán bổ sung dữ liệu. */
    public OffsetDateTime dueAt(OffsetDateTime clockStart) {
        return clockStart == null ? null : clockStart.plusHours(paymentHours);
    }

    /**
     * Gọi lúc chốt người thắng, trong transaction chốt phiên: sản phẩm thiếu số đo thì dừng đồng hồ và (sau commit) báo
     * người mua, người bán.
     */
    public void onWinner(Auction auction) {
        boolean missing = !PackedMeasurements.of(auction.getProduct()).complete();
        auction.setAwaitingSellerData(missing);
        long id = auction.getAuctionId();
        if (missing) {
            afterCommit(() -> notifyPaused(id));
        } else {
            // Đủ dữ liệu: hạn thanh toán chạy ngay, báo người thắng theo mẫu AUCTION_WIN (trước đây không gửi gì)
            afterCommit(() -> notifyWon(id));
        }
    }

    private void notifyWon(long auctionId) {
        Map<String, Object> r = lot(auctionId);
        if (r == null || mail == null || r.get("clock_start") == null) {
            return;
        }
        String product = String.valueOf(r.get("product_name"));
        OffsetDateTime due = dueAt(vietnam(r.get("clock_start")));
        sendWin(r, due, "Kết quả đấu giá " + product,
                "Xin chào " + name(r, "buyer") + ",\n\n"
                        + "Bạn đã thắng lô \"" + product + "\" với giá " + vnd(r.get("hammer_price")) + ". "
                        + "Tiền hàng còn lại: " + vnd(amountDue(r)) + ".\n"
                        + "Hạn thanh toán: " + due.format(AT) + " (giờ Việt Nam). Phí giao hàng và tổng cuối cùng hiển thị khi thanh toán. "
                        + "Quá hạn không thanh toán thì tiền cọc bị tịch thu.");
    }

    /**
     * Email báo người thắng thanh toán: dùng mẫu AUCTION_WIN với dữ liệu thật của phiên; mẫu không dùng được thì gửi nội dung mặc định.
     */
    private void sendWin(Map<String, Object> r, OffsetDateTime due, String fallbackSubject, String fallbackBody) {
        String to = (String) r.get("buyer_mail");
        Map<String, String> values = new java.util.HashMap<>();
        values.put("user_name", name(r, "buyer"));
        values.put("lot_name", String.valueOf(r.get("product_name")));
        values.put("ended_at", r.get("ended_at") == null ? "" : vietnam(r.get("ended_at")).format(AT));
        values.put("hammer_price_vnd", vnd(r.get("hammer_price")));
        values.put("deposit_deducted_vnd", vnd(r.get("deposit_amount")));
        values.put("amount_due_vnd", vnd(amountDue(r)));
        values.put("payment_deadline", due.format(AT));
        var rendered = templates == null ? java.util.Optional.<com.nexus.backend.admin.NotificationTemplateService.RenderedEmail>empty()
                : templates.renderEmail("AUCTION_WIN", values);
        if (rendered.isPresent()) {
            mail.sendRendered(to, rendered.get().subject(), rendered.get().body());
        } else {
            mail.sendNotice(to, fallbackSubject, fallbackBody);
        }
    }

    private static java.math.BigDecimal amountDue(Map<String, Object> r) {
        java.math.BigDecimal hammer = r.get("hammer_price") == null ? java.math.BigDecimal.ZERO : (java.math.BigDecimal) r.get("hammer_price");
        java.math.BigDecimal deposit = r.get("deposit_amount") == null ? java.math.BigDecimal.ZERO : (java.math.BigDecimal) r.get("deposit_amount");
        return hammer.subtract(deposit).max(java.math.BigDecimal.ZERO);
    }

    /** "1.000.000 đ" */
    public static String vnd(Object amount) {
        if (amount == null) {
            return "";
        }
        java.math.BigDecimal v = ((java.math.BigDecimal) amount).setScale(0, java.math.RoundingMode.HALF_UP);
        return String.format(java.util.Locale.ROOT, "%,d", v.longValueExact()).replace(',', '.') + " đ";
    }

    private static OffsetDateTime vietnam(Object at) {
        return at instanceof java.sql.Timestamp t ? t.toInstant().atOffset(VIETNAM) : ((OffsetDateTime) at).withOffsetSameInstant(VIETNAM);
    }

    /** Dữ liệu sản phẩm vừa đủ: bắt đầu tính giờ cho các phiên đang chờ của sản phẩm này. */
    @Transactional
    public int resumeForProduct(long productId) {
        return resume("and a.product_id = ?", productId);
    }

    /** Quét định kỳ phòng trường hợp dữ liệu được bổ sung qua đường khác (sửa tay, migration...). */
    @Scheduled(fixedDelayString = "${app.auction.payment-clock-sweep:60s}", initialDelayString = "${app.auction.payment-clock-sweep:60s}")
    @Transactional
    public int sweep() {
        return resume("");
    }

    private int resume(String filter, Object... args) {
        List<Long> started = jdbc.queryForList("""
                update auction.auction a set awaiting_seller_data = false, payment_clock_at = now()
                from catalog.product p
                where p.product_id = a.product_id and a.awaiting_seller_data
                  and p.shipping_weight_grams between 1 and 50000 and p.shipping_length_cm between 1 and 200
                  and p.shipping_width_cm between 1 and 200 and p.shipping_height_cm between 1 and 200
                """ + filter + " returning a.auction_id", Long.class, args);
        for (long id : started) {
            afterCommit(() -> notifyStarted(id));
        }
        return started.size();
    }

    private void notifyPaused(long auctionId) {
        Map<String, Object> r = lot(auctionId);
        if (r == null || mail == null) {
            return;
        }
        String product = String.valueOf(r.get("product_name"));
        mail.sendNotice((String) r.get("buyer_mail"), "Bạn đã thắng " + product + " - chờ người bán bổ sung thông tin",
                "Xin chào " + name(r, "buyer") + ",\n\n"
                        + "Bạn đã thắng lô \"" + product + "\". Người bán đang bổ sung số đo đóng gói để tính phí giao hàng GHN.\n"
                        + "Thời hạn thanh toán " + paymentHours + " giờ CHƯA bắt đầu tính. Khi thông tin đầy đủ, chúng tôi sẽ gửi email báo "
                        + "và lúc đó mới bắt đầu tính giờ. Tiền cọc của bạn vẫn được giữ nguyên.");
        String phone = r.get("buyer_phone") == null ? "" : "\nLiên hệ người mua: " + name(r, "buyer") + " - " + r.get("buyer_phone");
        mail.sendNotice((String) r.get("seller_mail"), "Bổ sung số đo đóng gói cho " + product + " để người mua thanh toán",
                "Xin chào " + name(r, "seller") + ",\n\n"
                        + "Lô \"" + product + "\" đã có người thắng nhưng sản phẩm chưa có đủ khối lượng (g) và dài, rộng, cao (cm) khi đã đóng gói.\n"
                        + "Người mua chưa thể thanh toán và thời hạn thanh toán đang tạm dừng. Vào Kho > sản phẩm > \"Bổ sung số đo đóng gói\"; "
                        + "bản bổ sung được duyệt thì người mua bắt đầu có " + paymentHours + " giờ để thanh toán." + phone);
    }

    private void notifyStarted(long auctionId) {
        Map<String, Object> r = lot(auctionId);
        if (r == null || mail == null || r.get("payment_clock_at") == null) {
            return;
        }
        String product = String.valueOf(r.get("product_name"));
        OffsetDateTime due = dueAt(vietnam(r.get("payment_clock_at")));
        // Người mua: mẫu AUCTION_WIN (hạn thanh toán bắt đầu từ lúc này); mẫu không dùng được thì nội dung mặc định
        sendWin(r, due, "Đã có thể thanh toán " + product,
                "Xin chào " + name(r, "buyer") + ",\n\n"
                        + "Người bán đã bổ sung đủ thông tin cho lô \"" + product + "\". Bạn có thể thanh toán ngay bây giờ.\n"
                        + "Hạn thanh toán: " + due.format(AT) + " (giờ Việt Nam, " + paymentHours + " giờ kể từ lúc này). "
                        + "Quá hạn không thanh toán thì tiền cọc bị tịch thu.");
        mail.sendNotice((String) r.get("seller_mail"), "Người mua đã có thể thanh toán " + product,
                "Xin chào " + name(r, "seller") + ",\n\n"
                        + "Số đo đóng gói của \"" + product + "\" đã được duyệt. Người mua bắt đầu có " + paymentHours
                        + " giờ để thanh toán, hạn chót " + due.format(AT) + ".");
    }

    private Map<String, Object> lot(long auctionId) {
        try {
            return jdbc.queryForList("""
                    select p.product_name, a.payment_clock_at, a.hammer_price,
                           coalesce(a.closed_at, a.end_time) as ended_at,
                           case when a.awaiting_seller_data then null else coalesce(a.payment_clock_at, a.end_time) end as clock_start,
                           (select d.required_amount from auction.auction_deposit d
                            where d.auction_id = a.auction_id and d.user_id = a.winner_id and d.status in ('HELD', 'CLEARED')
                            order by d.deposit_id desc limit 1) as deposit_amount,
                           bu.user_mail as buyer_mail, coalesce(bp.full_name, bu.user_name) as buyer_name,
                           (select ad.receiver_phone from identity.user_address ad where ad.user_id = a.winner_id and ad.status = 'ACTIVE'
                            order by ad.is_default desc nulls last, ad.address_id desc limit 1) as buyer_phone,
                           su.user_mail as seller_mail, coalesce(sp.full_name, su.user_name) as seller_name
                    from auction.auction a
                    join catalog.product p on p.product_id = a.product_id
                    join identity.users bu on bu.user_id = a.winner_id left join identity.profile bp on bp.user_id = a.winner_id
                    left join lateral (select i.user_id from catalog.inventory i where i.product_id = a.product_id order by i.inventory_id limit 1) inv on true
                    left join identity.users su on su.user_id = inv.user_id left join identity.profile sp on sp.user_id = inv.user_id
                    where a.auction_id = ?""", auctionId).stream().findFirst().orElse(null);
        } catch (RuntimeException ex) {
            log.warn("Không đọc được thông tin phiên {} để gửi email đồng hồ thanh toán: {}", auctionId, ex.getMessage());
            return null;
        }
    }

    private static String name(Map<String, Object> r, String who) {
        Object v = r.get(who + "_name");
        return v == null ? "bạn" : v.toString();
    }

    private static void afterCommit(Runnable task) {
        if (TransactionSynchronizationManager.isSynchronizationActive()) {
            TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
                @Override
                public void afterCommit() {
                    task.run();
                }
            });
        } else {
            task.run();
        }
    }
}
