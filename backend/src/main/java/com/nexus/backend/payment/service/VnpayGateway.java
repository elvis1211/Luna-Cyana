package com.nexus.backend.payment.service;

import com.nexus.backend.common.exception.ApiException;
import java.math.BigDecimal;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.OffsetDateTime;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.*;
import java.util.stream.Collectors;
import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import org.springframework.core.env.Environment;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;

@Component
public class VnpayGateway {
    private final Environment env;
    public VnpayGateway(Environment env) { this.env=env; }
    public boolean enabled() {
        return !setting("VNPAY_TMN_CODE", "").isBlank() && !setting("VNPAY_HASH_SECRET", "").isBlank()
            && setting("VNPAY_RETURN_URL", "").startsWith("http");
    }
    private String setting(String key, String fallback) { return env.getProperty(key, fallback); }
    public static String encode(String value) { return URLEncoder.encode(value,StandardCharsets.UTF_8); }
    public static String canonical(Map<String,String> fields) {
        return new TreeMap<>(fields).entrySet().stream().filter(e -> e.getValue()!=null && !e.getValue().isEmpty())
            .map(e -> encode(e.getKey())+"="+encode(e.getValue())).collect(Collectors.joining("&"));
    }
    public String sign(String text) {
        try {
            Mac mac=Mac.getInstance("HmacSHA512");
            mac.init(new SecretKeySpec(setting("VNPAY_HASH_SECRET", "").getBytes(StandardCharsets.UTF_8),"HmacSHA512"));
            return HexFormat.of().formatHex(mac.doFinal(text.getBytes(StandardCharsets.UTF_8)));
        } catch (java.security.GeneralSecurityException e) { throw new IllegalStateException(e); }
    }
    public boolean verify(Map<String,String> input) {
        if (!enabled() || !setting("VNPAY_TMN_CODE", "").equals(input.get("vnp_TmnCode"))) return false;
        String signature=input.getOrDefault("vnp_SecureHash", "");
        if (!signature.matches("[a-fA-F0-9]{128}")) return false;
        var fields=new TreeMap<String,String>();
        input.forEach((k,v) -> { if (k.startsWith("vnp_") && !k.equals("vnp_SecureHash") && !k.equals("vnp_SecureHashType")) fields.put(k,v); });
        return MessageDigest.isEqual(HexFormat.of().parseHex(signature),HexFormat.of().parseHex(sign(canonical(fields))));
    }
    public String paymentUrl(String reference, BigDecimal amount, OffsetDateTime expires, String ip) {
        return paymentUrl(reference,amount,expires,ip,setting("VNPAY_RETURN_URL", ""));
    }
    public String paymentUrl(String reference, BigDecimal amount, OffsetDateTime expires, String ip, String returnUrl) {
        if (!enabled()) throw new ApiException(HttpStatus.SERVICE_UNAVAILABLE,"VNPay is not configured");
        if (amount.signum()<=0 || amount.stripTrailingZeros().scale()>0)
            throw new ApiException(HttpStatus.BAD_REQUEST,"VNPay requires a positive whole VND amount");
        var formatter=DateTimeFormatter.ofPattern("yyyyMMddHHmmss").withZone(ZoneId.of("Asia/Ho_Chi_Minh"));
        var fields=new TreeMap<String,String>();
        fields.put("vnp_Version","2.1.0"); fields.put("vnp_Command","pay");
        fields.put("vnp_TmnCode",setting("VNPAY_TMN_CODE", "")); fields.put("vnp_Amount",amount.movePointRight(2).toBigIntegerExact().toString());
        fields.put("vnp_CurrCode","VND"); fields.put("vnp_TxnRef",reference);
        fields.put("vnp_OrderInfo","Nexus order "+reference); fields.put("vnp_OrderType","other");
        fields.put("vnp_Locale","vn"); fields.put("vnp_ReturnUrl",returnUrl);
        fields.put("vnp_IpAddr",ip); fields.put("vnp_CreateDate",formatter.format(OffsetDateTime.now()));
        fields.put("vnp_ExpireDate",formatter.format(expires));
        String query=canonical(fields);
        return setting("VNPAY_PAYMENT_URL","https://sandbox.vnpayment.vn/paymentv2/vpcpay.html")+"?"+query+"&vnp_SecureHash="+sign(query);
    }
    /** QueryDr has a different, pipe-delimited signature from payment/IPN. */
    public Map<String,String> query(String reference, String paymentUrl) {
        if (!enabled()) return Map.of();
        String transactionDate=Arrays.stream(java.net.URI.create(paymentUrl).getRawQuery().split("&"))
            .filter(p -> p.startsWith("vnp_CreateDate=")).map(p -> p.substring("vnp_CreateDate=".length())).findFirst().orElseThrow();
        var fields=new LinkedHashMap<String,String>();
        fields.put("vnp_RequestId",UUID.randomUUID().toString().replace("-",""));
        fields.put("vnp_Version","2.1.0"); fields.put("vnp_Command","querydr");
        fields.put("vnp_TmnCode",setting("VNPAY_TMN_CODE","")); fields.put("vnp_TxnRef",reference);
        fields.put("vnp_TransactionDate",transactionDate);
        fields.put("vnp_CreateDate",DateTimeFormatter.ofPattern("yyyyMMddHHmmss").withZone(ZoneId.of("Asia/Ho_Chi_Minh")).format(OffsetDateTime.now()));
        fields.put("vnp_IpAddr",setting("VNPAY_SERVER_IP","127.0.0.1")); fields.put("vnp_OrderInfo","Query Nexus "+reference);
        fields.put("vnp_SecureHash",sign(String.join("|",fields.values())));
        var mapper=new tools.jackson.databind.ObjectMapper();
        var request=java.net.http.HttpRequest.newBuilder(java.net.URI.create(setting("VNPAY_QUERY_URL","https://sandbox.vnpayment.vn/merchant_webapi/api/transaction")))
            .timeout(java.time.Duration.ofSeconds(15)).header("Content-Type","application/json")
            .POST(java.net.http.HttpRequest.BodyPublishers.ofString(mapper.writeValueAsString(fields))).build();
        try {
            var response=java.net.http.HttpClient.newBuilder().connectTimeout(java.time.Duration.ofSeconds(5)).build()
                .send(request,java.net.http.HttpResponse.BodyHandlers.ofString());
            if (response.statusCode()!=200) return Map.of();
            var node=mapper.readTree(response.body());
            var result=new TreeMap<String,String>();
            for (var entry:node.properties()) result.put(entry.getKey(),entry.getValue().asText(""));
            String signature=result.getOrDefault("vnp_SecureHash","");
            String text=List.of("vnp_ResponseId","vnp_Command","vnp_ResponseCode","vnp_Message","vnp_TmnCode","vnp_TxnRef",
                "vnp_Amount","vnp_BankCode","vnp_PayDate","vnp_TransactionNo","vnp_TransactionType","vnp_TransactionStatus",
                "vnp_OrderInfo","vnp_PromotionCode","vnp_PromotionAmount").stream().map(k -> result.getOrDefault(k,"")).collect(Collectors.joining("|"));
            if (!signature.matches("[a-fA-F0-9]{128}") || !MessageDigest.isEqual(HexFormat.of().parseHex(signature),HexFormat.of().parseHex(sign(text)))
                || !reference.equals(result.get("vnp_TxnRef")) || !fields.get("vnp_TmnCode").equals(result.get("vnp_TmnCode"))
                || !"00".equals(result.get("vnp_ResponseCode")) || !"01".equals(result.get("vnp_TransactionType"))) return Map.of();
            return result;
        } catch (InterruptedException e) { Thread.currentThread().interrupt(); return Map.of(); }
        catch (java.io.IOException e) { return Map.of(); }
    }
}
