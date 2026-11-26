package com.nexus.backend.wallet.service;

import com.nexus.backend.cart.repository.CartRepository;
import com.nexus.backend.common.exception.ApiException;
import com.nexus.backend.payment.service.VnpayGateway;
import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.*;
import org.springframework.core.env.Environment;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@Transactional
public class WalletTopupService {
    private final JdbcTemplate jdbc;
    private final CartRepository users;
    private final VnpayGateway gateway;
    private final Environment env;
    public WalletTopupService(JdbcTemplate jdbc,CartRepository users,VnpayGateway gateway,Environment env) {
        this.jdbc=jdbc; this.users=users; this.gateway=gateway; this.env=env;
    }
    public record Topup(String reference,BigDecimal amount,String status,String paymentUrl,OffsetDateTime createdAt,OffsetDateTime expiresAt,OffsetDateTime paidAt) {}
    public record Wallet(BigDecimal balance,BigDecimal heldBalance,String status,boolean topupEnabled,List<Topup> topups) {}
    private void buyer(long user) {
        if (!users.lockBuyer(user)) throw ApiException.unauthorized("User no longer exists");
        if (!users.isBuyer(user)) throw new ApiException(HttpStatus.FORBIDDEN,"Only buyers can use this wallet page");
        jdbc.update("insert into commerce.wallet(user_id) values (?) on conflict(user_id) do nothing",user);
    }
    /** Seller nạp ví bằng VNPAY để trả phí ký gửi / phí gửi trả (chốt 26/11/2026, ngoại lệ của SCRUM-519 chỉ cho nạp ví) */
    private void seller(long user) {
        if (!users.lockBuyer(user)) throw ApiException.unauthorized("User no longer exists");
        boolean isSeller=Boolean.TRUE.equals(jdbc.queryForObject("""
            select exists(select 1 from identity.role_user ru join identity.role r on r.role_id=ru.role_id
                          where ru.user_id=? and upper(r.role_name)='SELLER')
            """,Boolean.class,user));
        if (!isSeller) throw new ApiException(HttpStatus.FORBIDDEN,"Only sellers can use this wallet page");
        jdbc.update("insert into commerce.wallet(user_id) values (?) on conflict(user_id) do nothing",user);
    }
    private String buyerReturnUrl() {
        return env.getProperty("VNPAY_TOPUP_RETURN_URL","http://127.0.0.1:1000/buyer/wallet");
    }
    /** Mặc định quay về trang ví Seller trên cùng địa chỉ frontend với trang ví Buyer */
    private String sellerReturnUrl() {
        return env.getProperty("VNPAY_SELLER_TOPUP_RETURN_URL",buyerReturnUrl().replace("/buyer/wallet","/seller/wallet"));
    }
    /** Ví Seller: nạp được không và các lần nạp gần nhất */
    public boolean sellerTopupEnabled(long user) {
        seller(user);
        var w=jdbc.queryForMap("select status,currency from commerce.wallet where user_id=?",user);
        return topupEnabled() && gateway.enabled() && "ACTIVE".equals(w.get("status")) && "VND".equals(w.get("currency"));
    }
    public List<Topup> sellerTopups(long user) {
        seller(user);
        return jdbc.query("select * from commerce.wallet_topup where user_id=? order by created_at desc,reference desc limit 20",mapper(),user);
    }
    public Topup createForSeller(long user, UUID key, BigDecimal amount, String ip) {
        seller(user);
        return doCreate(user,key,amount,ip,sellerReturnUrl());
    }
    public Topup getForSeller(long user,String reference) {
        seller(user);
        return find(user,reference);
    }
    public Topup returnForSeller(long user, Map<String,String> fields) {
        seller(user);
        return doReturn(user,fields);
    }
    private org.springframework.jdbc.core.RowMapper<Topup> mapper() {
        return (r,n)->new Topup(r.getString("reference"),r.getBigDecimal("amount"),r.getString("status"),r.getString("payment_url"),
            r.getObject("created_at",OffsetDateTime.class),r.getObject("expires_at",OffsetDateTime.class),r.getObject("paid_at",OffsetDateTime.class));
    }
    public Wallet wallet(long user) {
        buyer(user);
        var w=jdbc.queryForMap("select balance,held_balance,status,currency from commerce.wallet where user_id=?",user);
        boolean enabled=topupEnabled() && gateway.enabled() && "ACTIVE".equals(w.get("status")) && "VND".equals(w.get("currency"));
        return new Wallet((BigDecimal)w.get("balance"),(BigDecimal)w.get("held_balance"),w.get("status").toString(),enabled,
            jdbc.query("select * from commerce.wallet_topup where user_id=? order by created_at desc,reference desc limit 20",mapper(),user));
    }
    public Topup get(long user,String reference) {
        buyer(user);
        return find(user,reference);
    }
    private Topup find(long user,String reference) {
        return jdbc.query("select * from commerce.wallet_topup where user_id=? and reference=?",mapper(),user,reference).stream().findFirst()
            .orElseThrow(()->new ApiException(HttpStatus.NOT_FOUND,"Top-up not found"));
    }
    public Topup create(long user, UUID key, BigDecimal amount, String ip) {
        buyer(user);
        return doCreate(user,key,amount,ip,buyerReturnUrl());
    }
    private Topup doCreate(long user, UUID key, BigDecimal amount, String ip, String returnUrl) {
        if (!topupEnabled()) throw new ApiException(HttpStatus.SERVICE_UNAVAILABLE,"Wallet top-up is disabled in this environment");
        if (amount==null || amount.compareTo(new BigDecimal("10000"))<0 || amount.compareTo(new BigDecimal("50000000"))>0 || amount.stripTrailingZeros().scale()>0)
            throw new ApiException(HttpStatus.BAD_REQUEST,"Enter a whole VND amount from 10,000 to 50,000,000");
        var previous=jdbc.query("select * from commerce.wallet_topup where user_id=? and idempotency_key=?",mapper(),user,key);
        if (!previous.isEmpty()) {
            if (previous.getFirst().amount().compareTo(amount)!=0) throw new ApiException(HttpStatus.CONFLICT,"This request was already used for a different amount");
            return previous.getFirst();
        }
        var wallet=jdbc.queryForMap("select status,currency from commerce.wallet where user_id=? for update",user);
        if (!"ACTIVE".equals(wallet.get("status")) || !"VND".equals(wallet.get("currency"))) throw new ApiException(HttpStatus.CONFLICT,"Your VND wallet is not active");
        if (!gateway.enabled()) throw new ApiException(HttpStatus.SERVICE_UNAVAILABLE,"VNPay top-up is not configured yet");
        String reference="T"+UUID.randomUUID().toString().replace("-","").substring(1);
        OffsetDateTime expires=OffsetDateTime.now().plusMinutes(15);
        String url=gateway.paymentUrl(reference,amount,expires,ip,returnUrl);
        jdbc.update("insert into commerce.wallet_topup(reference,user_id,idempotency_key,amount,payment_url,expires_at) values (?,?,?,?,?,?)",reference,user,key,amount,url,expires);
        return find(user,reference);
    }
    private boolean topupEnabled() {
        return env.getProperty("app.wallet.topup-enabled", Boolean.class, false);
    }
    public Map<String,String> ipn(Map<String,String> fields) {
        if (!gateway.verify(fields)) return ack("97","Invalid signature");
        return settle(fields,false);
    }
    public Topup returnFromGateway(long user, Map<String,String> fields) {
        buyer(user);
        return doReturn(user,fields);
    }
    private Topup doReturn(long user, Map<String,String> fields) {
        if (!gateway.verify(fields)) throw new ApiException(HttpStatus.BAD_REQUEST,"Unable to verify the VNPay payment result");
        String reference=fields.getOrDefault("vnp_TxnRef","");
        find(user,reference);
        var result=settle(fields,true);
        if (!"00".equals(result.get("RspCode")) && !"02".equals(result.get("RspCode")))
            throw new ApiException(HttpStatus.BAD_GATEWAY,"The payment system could not confirm this transaction");
        return find(user,reference);
    }
    private Map<String,String> settle(Map<String,String> fields, boolean browserReturn) {
        String reference=fields.getOrDefault("vnp_TxnRef","");
        var owners=jdbc.queryForList("select user_id from commerce.wallet_topup where reference=?",Long.class,reference);
        if (owners.isEmpty() || !users.lockBuyer(owners.getFirst())) return ack("01","Top-up not found");
        long user=owners.getFirst();
        var topup=jdbc.query("select * from commerce.wallet_topup where reference=? for update",mapper(),reference).getFirst();
        try {
            if (new BigDecimal(fields.getOrDefault("vnp_Amount","-1")).compareTo(topup.amount().movePointRight(2))!=0) return ack("04","Invalid amount");
        } catch (NumberFormatException e) { return ack("04","Invalid amount"); }
        if (!"PENDING".equals(topup.status())) return ack("02","Top-up already confirmed");
        boolean paid="00".equals(fields.get("vnp_ResponseCode")) && "00".equals(fields.get("vnp_TransactionStatus"));
        boolean failed="02".equals(fields.get("vnp_TransactionStatus"))
            || (browserReturn && !"00".equals(fields.get("vnp_ResponseCode")));
        if (!paid && !failed) return ack("99","Awaiting final status");
        String transaction=fields.getOrDefault("vnp_TransactionNo","");
        if (paid && (transaction.isBlank() || transaction.equals("0"))) return ack("99","Missing transaction reference");
        if (paid) {
            long wallet=jdbc.queryForObject("select wallet_id from commerce.wallet where user_id=? for update",Long.class,user);
            jdbc.update("insert into commerce.wallet_transaction(wallet_id,transaction_type,amount,status,topup_reference) values (?,'TOP_UP',?,'SUCCESS',?)",wallet,topup.amount(),reference);
            jdbc.update("update commerce.wallet set balance=balance+? where wallet_id=?",topup.amount(),wallet);
        }
        jdbc.update("update commerce.wallet_topup set status=?,gateway_transaction=?,paid_at=case when ? then now() else null end where reference=?",
            paid?"SUCCESS":"FAILED",paid?transaction:null,paid,reference);
        return ack("00","Confirm success");
    }
    private Map<String,String> ack(String code,String message) { return Map.of("RspCode",code,"Message",message); }
    public List<String> due() {
        if (!gateway.enabled()) return List.of();
        return jdbc.queryForList("""
            update commerce.wallet_topup set next_query_at=now()+interval '5 minutes'
            where reference in (select reference from commerce.wallet_topup where status='PENDING' and next_query_at<=now()
              order by next_query_at limit 10 for update skip locked) returning reference
            """,String.class);
    }
    public void reconcile(String reference) {
        var rows=jdbc.query("select * from commerce.wallet_topup where reference=?",mapper(),reference);
        if (rows.isEmpty() || !"PENDING".equals(rows.getFirst().status())) return;
        var fields=gateway.query(reference,rows.getFirst().paymentUrl());
        if (!fields.isEmpty()) settle(fields,false);
    }
}
