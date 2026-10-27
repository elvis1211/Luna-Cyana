package com.nexus.backend.payment.service;

import com.nexus.backend.common.exception.ApiException;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.*;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@Transactional
public class VoucherService {
    private final JdbcTemplate jdbc;
    public VoucherService(JdbcTemplate jdbc) { this.jdbc=jdbc; }
    public record Discount(String code, BigDecimal amount) {}
    private ApiException invalid(String message) { return new ApiException(HttpStatus.CONFLICT,message); }
    public static BigDecimal vat(BigDecimal subtotal, BigDecimal discount) {
        return subtotal.subtract(discount).multiply(new BigDecimal("0.10")).setScale(0,RoundingMode.HALF_UP);
    }
    public Discount calculate(long user, String input, BigDecimal subtotal) {
        String code=input.trim().toUpperCase(Locale.ROOT);
        var rows=jdbc.queryForList("select * from commerce.voucher where code=? and active and starts_at<=now() and ends_at>now() for update",code);
        if (rows.isEmpty()) throw invalid("Voucher is invalid or expired");
        var voucher=rows.getFirst();
        if (subtotal.compareTo((BigDecimal)voucher.get("min_subtotal"))<0) throw invalid("The selected products do not meet this voucher's minimum subtotal");
        long used=jdbc.queryForObject("select count(*) from commerce.voucher_redemption where code=? and status in ('RESERVED','USED')",Long.class,code);
        Number limit=(Number)voucher.get("max_uses");
        if (limit!=null && used>=limit.longValue()) throw invalid("Voucher usage limit reached");
        long personal=jdbc.queryForObject("select count(*) from commerce.voucher_redemption where code=? and user_id=? and status in ('RESERVED','USED')",Long.class,code,user);
        if (personal>=((Number)voucher.get("per_user_limit")).longValue()) throw invalid("You have already used or reserved this voucher");
        BigDecimal value=(BigDecimal)voucher.get("discount_value");
        BigDecimal amount="PERCENT".equals(voucher.get("discount_type"))?subtotal.multiply(value).movePointLeft(2):value;
        BigDecimal maximum=(BigDecimal)voucher.get("max_discount");
        if (maximum!=null) amount=amount.min(maximum);
        return new Discount(code,amount.min(subtotal).setScale(0,RoundingMode.HALF_UP));
    }
    public void reserve(long user, UUID checkout, String code, BigDecimal subtotal, BigDecimal expected) {
        if (code==null) return;
        Discount discount=calculate(user,code,subtotal);
        if (discount.amount().compareTo(expected)!=0) throw invalid("Voucher value changed. Apply it again to review your total");
        jdbc.update("insert into commerce.voucher_redemption(checkout_id,code,user_id,discount,status) values (?,?,?,?,'RESERVED')",checkout,code,user,expected);
    }
    public void finish(UUID checkout, boolean paid) {
        jdbc.update("update commerce.voucher_redemption set status=? where checkout_id=? and status='RESERVED'",paid?"USED":"RELEASED",checkout);
    }
}
