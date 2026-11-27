package com.nexus.backend.order.service;

import com.nexus.backend.auth.service.MailService;
import java.math.BigDecimal;
import java.text.NumberFormat;
import java.util.Locale;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;

/**
 * VNPAY báo thành công cho một lần thanh toán mà đơn / nhóm không còn chờ trả tiền (đã trả bằng link khác, đã hết hạn giữ hàng):
 * tiền đã rời tài khoản người mua nên hoàn ngay toàn bộ khoản đó vào Ví Luna Cyana, giống quy tắc hoàn khi huỷ đơn.
 * Chỉ gọi dưới khoá đơn / nhóm và sau khi attempt chuyển LATE_SUCCESS, nên callback lặp hay QueryDR không hoàn hai lần.
 */
@Component
public class LatePaymentRefund {

    private static final Logger log = LoggerFactory.getLogger(LatePaymentRefund.class);

    private final JdbcTemplate jdbc;

    @Autowired(required = false)
    private MailService mail;

    public LatePaymentRefund(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    /**
     * @param paymentId payment của đơn để ghi biên bản refund (null với nhóm nhiều đơn)
     * @param orderId   đơn gắn vào dòng lịch sử ví (đơn đầu của nhóm)
     */
    public void refund(long buyerId, BigDecimal amount, Long paymentId, Long orderId, String reference) {
        String reason = "VNPAY báo thành công muộn / lặp (mã " + reference + "): hoàn vào Ví Luna Cyana";
        if (paymentId != null) {
            jdbc.update("insert into commerce.refund (payment_id, amount, reason, status) values (?, ?, ?, 'RECORDED')",
                    paymentId, amount, reason);
        }
        jdbc.update("insert into commerce.wallet (user_id, balance, held_balance) values (?, 0, 0) on conflict (user_id) do nothing", buyerId);
        long wallet = jdbc.queryForObject("select wallet_id from commerce.wallet where user_id = ? for update", Long.class, buyerId);
        jdbc.update("update commerce.wallet set balance = balance + ? where wallet_id = ?", amount, wallet);
        // payment_id để trống: payment của đơn có thể còn được hoàn lần nữa khi huỷ (khoá duy nhất payment_id + loại)
        jdbc.update("""
                insert into commerce.wallet_transaction (wallet_id, transaction_type, amount, status, order_id)
                values (?, 'REFUND', ?, 'SUCCESS', ?)""", wallet, amount, orderId);
        log.info("Refunded late VNPay payment {} ({}) to wallet of user {}", reference, amount, buyerId);
        afterCommit(() -> notifyBuyer(buyerId, amount));
    }

    private void notifyBuyer(long buyerId, BigDecimal amount) {
        if (mail == null) {
            return;
        }
        String to = jdbc.query("select user_mail from identity.users where user_id = ?",
                rs -> rs.next() ? rs.getString(1) : null, buyerId);
        String money = NumberFormat.getInstance(Locale.forLanguageTag("vi-VN")).format(amount) + " ₫";
        mail.sendNotice(to, "Đã hoàn " + money + " vào Ví Luna Cyana",
                "Xin chào,\n\n"
                        + "VNPAY vừa xác nhận một lần thanh toán " + money + " của bạn sau khi đơn đã được thanh toán bằng lần khác "
                        + "hoặc đã hết hạn giữ hàng. Khoản này không được dùng cho đơn nên chúng tôi đã hoàn toàn bộ vào Ví Luna Cyana của bạn.\n"
                        + "Bạn có thể dùng số dư ví cho lần mua sau.");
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
