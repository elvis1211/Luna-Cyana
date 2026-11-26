package com.nexus.backend.wallet.service;

import com.nexus.backend.common.util.PublicId;
import com.nexus.backend.order.repository.OrderRepository;
import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Ví Luna Cyana của Seller: số dư, tiền đang giữ, khoản phí gửi trả chưa trừ được và giao dịch gần nhất.
 * Seller nhận tiền giải ngân vào ví; phí ký gửi, phí gửi trả trừ từ ví.
 */
@Service
public class SellerWalletService {

    /** Số giao dịch gần nhất trả về */
    static final int RECENT = 100;

    private final JdbcTemplate jdbc;
    private final WalletTopupService topups;

    public SellerWalletService(JdbcTemplate jdbc, WalletTopupService topups) {
        this.jdbc = jdbc;
        this.topups = topups;
    }

    @Transactional
    public Map<String, Object> wallet(long sellerId) {
        jdbc.update("insert into commerce.wallet (user_id, balance, held_balance) values (?, 0, 0) on conflict (user_id) do nothing", sellerId);
        Map<String, Object> w = jdbc.queryForMap("select wallet_id, balance, held_balance, status from commerce.wallet where user_id = ?", sellerId);
        long walletId = ((Number) w.get("wallet_id")).longValue();
        List<Map<String, Object>> tx = jdbc.query("""
                select transaction_id, transaction_type, amount, status, created_at, order_id, auction_id, topup_reference
                from commerce.wallet_transaction where wallet_id = ?
                order by created_at desc nulls last, transaction_id desc limit ?""", (rs, i) -> {
            Map<String, Object> t = new LinkedHashMap<>();
            t.put("transaction_id", rs.getLong("transaction_id"));
            t.put("type", rs.getString("transaction_type"));
            t.put("amount", rs.getBigDecimal("amount"));
            t.put("status", rs.getString("status"));
            // Nạp qua VNPAY có mã lần nạp; không có mã là số dư cộng tay (dữ liệu mẫu)
            t.put("topup_reference", rs.getString("topup_reference"));
            t.put("created_at", rs.getObject("created_at", OffsetDateTime.class));
            long order = rs.getLong("order_id");
            t.put("order_id", rs.wasNull() ? null : PublicId.format(OrderRepository.ORDER_PREFIX, order));
            long auction = rs.getLong("auction_id");
            t.put("auction_id", rs.wasNull() ? null : auction);
            return t;
        }, walletId, RECENT);
        BigDecimal pendingCharges = jdbc.queryForObject(
                "select coalesce(sum(amount), 0) from commerce.seller_charge where seller_id = ? and status = 'OPEN'", BigDecimal.class, sellerId);
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("balance", w.get("balance"));
        out.put("held_balance", w.get("held_balance"));
        out.put("status", w.get("status"));
        out.put("pending_charges", pendingCharges);
        out.put("transactions", tx);
        out.put("topup_enabled", topups.sellerTopupEnabled(sellerId));
        out.put("topups", topups.sellerTopups(sellerId));
        return out;
    }
}
