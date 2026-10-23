package com.nexus.backend.payment.service;

import com.nexus.backend.cart.repository.CartRepository;
import com.nexus.backend.cart.service.CartService;
import com.nexus.backend.common.exception.ApiException;
import com.nexus.backend.common.util.PublicId;
import com.nexus.backend.payment.dto.CheckoutModels.*;
import com.nexus.backend.payment.repository.CheckoutRepository;
import com.nexus.backend.payment.repository.CheckoutRepository.Deposit;
import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.*;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.ObjectMapper;

@Service
@Transactional
public class CheckoutService {
    private final CheckoutRepository repository;
    private final CartRepository carts;
    private final CartService cartService;
    private final ObjectMapper json;
    private final List<Shipping> shipping;
    private final long timeout;
    public CheckoutService(CheckoutRepository repository, CartRepository carts, CartService cartService, ObjectMapper json,
        @Value("${app.payment.checkout-timeout-minutes:15}") long timeout,
        @Value("${app.payment.shipping.ghn-fee:30000}") BigDecimal ghn,
        @Value("${app.payment.shipping.ghtk-fee:45000}") BigDecimal ghtk) {
        this.repository=repository; this.carts=carts; this.cartService=cartService; this.json=json; this.timeout=timeout;
        if (timeout<1 || ghn.signum()<0 || ghtk.signum()<0) throw new IllegalArgumentException("Invalid checkout configuration");
        shipping=List.of(new Shipping("ghn","GHN Standard","3–5 business days",ghn),new Shipping("ghtk","GHTK Priority","1–2 business days",ghtk));
    }
    private void buyer(long user) {
        if (!carts.lockBuyer(user)) throw ApiException.unauthorized("User no longer exists");
        if (!carts.isBuyer(user)) throw new ApiException(HttpStatus.FORBIDDEN,"Only buyers can use checkout");
    }
    private static ApiException conflict(String text) { return new ApiException(HttpStatus.CONFLICT,text); }
    private static BigDecimal amount(Map<String,Object> item) { return new BigDecimal(item.get("unit_price").toString()); }
    private static long product(Map<String,Object> item) { return CartService.parseId("PRD",item.get("product_id").toString()); }
    private static long auction(Map<String,Object> item) { return Long.parseLong(item.get("lot_number").toString()); }
    private static long cartItem(Map<String,Object> item) { return CartService.parseId("CP",item.get("cart_product_id").toString()); }
    private static OffsetDateTime now() { return OffsetDateTime.now(ZoneOffset.UTC); }

    public Options options(long user) {
        buyer(user);
        BigDecimal balance=repository.wallet(user,false).filter(w -> "ACTIVE".equals(w.status()) && "VND".equals(w.currency()))
            .map(CheckoutRepository.Wallet::balance).orElse(BigDecimal.ZERO);
        return new Options(balance,shipping,List.of(
            new Method("card",false,"Visa / Stripe is not configured yet"),
            new Method("paypal",false,"PayPal is not configured yet"),
            new Method("wallet",true,"Pay securely with your Nexus wallet"),
            new Method("vnpay",false,"VNPay is not configured yet")),repository.address(user));
    }
    public Address saveAddress(long user, Address address) {
        buyer(user); Address normalized=address.normalized(); repository.saveAddress(user,normalized); return normalized;
    }
    public Session current(long user) { buyer(user); return repository.current(user).orElse(null); }
    public Session get(long user, UUID id) { buyer(user); return saved(user,id).session(); }
    private CheckoutRepository.Saved saved(long user, UUID id) {
        return repository.find(user,id).orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND,"Checkout not found"));
    }
    private List<Map<String,Object>> lockedSelection(long user) {
        List<Map<String,Object>> items=cartService.checkoutItems(user);
        items.stream().sorted(Comparator.comparingLong(CheckoutService::auction))
            .forEach(item -> repository.lockLot(auction(item),product(item)));
        return cartService.checkoutItems(user);
    }
    private List<Deposit> deposits(long user, List<Map<String,Object>> items) {
        List<Deposit> result=new ArrayList<>();
        for (Map<String,Object> item : items.stream().sorted(Comparator.comparingLong(CheckoutService::auction)).toList()) {
            repository.deposit(user,auction(item)).ifPresent(d -> {
                if (!Set.of("HELD","LOCKED").contains(d.status()) || d.amount().compareTo(amount(item))>0)
                    throw conflict("A lot deposit is not available for settlement. Contact support");
                result.add(d);
            });
        }
        return result;
    }
    private static BigDecimal depositTotal(List<Deposit> deposits) {
        return deposits.stream().map(Deposit::amount).reduce(BigDecimal.ZERO,BigDecimal::add);
    }
    public Session start(long user, UUID key) {
        buyer(user);
        var prior=repository.byKey(user,key);
        if (prior.isPresent()) return prior.get();
        var items=lockedSelection(user);
        BigDecimal subtotal=items.stream().map(CheckoutService::amount).reduce(BigDecimal.ZERO,BigDecimal::add);
        BigDecimal credit=depositTotal(deposits(user,items));
        OffsetDateTime created=now();
        OffsetDateTime expiry=created.plusMinutes(timeout);
        for (var item : items) {
            var deadline=(Map<?,?>)item.get("deadline");
            OffsetDateTime lotExpiry=OffsetDateTime.parse(deadline.get("expires_at").toString());
            if (lotExpiry.isBefore(expiry)) expiry=lotExpiry;
        }
        Session session=new Session(UUID.randomUUID(),items,subtotal,BigDecimal.ZERO,null,BigDecimal.ZERO,credit,
            created,expiry,"ready",null,null,null);
        repository.create(user,key,session);
        return session;
    }
    public Session pay(long user, UUID id, PaymentRequest request) {
        buyer(user); // Serializes retries, new checkouts and cart selection for this buyer.
        var stored=saved(user,id);
        Session session=stored.session();
        Address address=request.address().normalized();
        String hash=fingerprint(request,address);
        if ("paid".equals(session.status())) {
            if (!hash.equals(stored.requestHash())) throw conflict("This checkout was already paid with different details");
            return session;
        }
        if (!"wallet".equals(request.method()))
            throw new ApiException(HttpStatus.SERVICE_UNAVAILABLE,"This payment provider is not configured. Please choose Nexus wallet");
        Shipping delivery=shipping.stream().filter(s -> s.id().equals(request.shippingId())).findFirst()
            .orElseThrow(() -> new ApiException(HttpStatus.BAD_REQUEST,"Invalid delivery service"));
        var items=lockedSelection(user);
        if (items.size()!=session.items().size() || session.items().stream().anyMatch(old -> items.stream().noneMatch(item ->
            cartItem(old)==cartItem(item) && auction(old)==auction(item) && amount(old).compareTo(amount(item))==0)))
            throw conflict("Your cart selection or prices changed. Return to cart to start again");
        var deposits=deposits(user,items);
        BigDecimal credit=depositTotal(deposits);
        if (credit.compareTo(session.depositCredit())!=0) throw conflict("Your deposit changed. Return to cart to review the total");
        BigDecimal total=session.subtotal().subtract(session.discount()).add(session.tax()).add(delivery.fee()).subtract(credit);
        if (total.signum()<0 || total.compareTo(request.expectedTotal())!=0)
            throw conflict("The total changed. Review your checkout before paying");
        // Lock stock before wallet: every lot needs an available unit, and all updates roll back together.
        Map<Long,Long> inventory=new HashMap<>();
        for (var item : items.stream().sorted(Comparator.comparingLong(CheckoutService::product)).toList())
            inventory.put(product(item),repository.inventory(product(item)).orElseThrow(() -> conflict("A selected lot has no available inventory")));
        var wallet=repository.wallet(user,true).orElseThrow(() -> conflict("Your Nexus wallet has not been created"));
        if (!"ACTIVE".equals(wallet.status()) || !"VND".equals(wallet.currency())) throw conflict("Your VND wallet is not active");
        if (wallet.balance().compareTo(total)<0) throw new ApiException(HttpStatus.PAYMENT_REQUIRED,"Insufficient wallet balance");
        if (wallet.held().compareTo(credit)<0) throw conflict("Held deposit balance is inconsistent. Contact support");
        if (!session.expiresAt().isAfter(now())) throw conflict("Checkout expired. Return to cart to start again");
        long order=repository.order(user,session,address,delivery,total);
        long payment=repository.payment(order,total);
        repository.debit(wallet,total,credit,payment,deposits);
        for (var item : items) repository.orderItem(user,order,product(item),auction(item),cartItem(item),
            inventory.get(product(item)),amount(item),item);
        Session paid=new Session(session.id(),session.items(),session.subtotal(),session.discount(),session.voucher(),session.tax(),credit,
            session.createdAt(),session.expiresAt(),"paid",PublicId.format("ORD",order),new Delivery(address,delivery.id()),
            new Receipt(total,delivery.fee(),"wallet",now(),PublicId.format("PAY",payment),credit));
        repository.complete(paid,hash);
        return paid;
    }
    private String fingerprint(PaymentRequest request, Address address) {
        try {
            String value=json.writeValueAsString(List.of(address,request.shippingId(),request.method(),request.expectedTotal().stripTrailingZeros().toPlainString()));
            return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(value.getBytes(StandardCharsets.UTF_8)));
        } catch (java.security.NoSuchAlgorithmException e) { throw new IllegalStateException(e); }
    }
}
