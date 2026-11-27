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
    private final VnpayGateway vnpay;
    private final GhnService ghn;
    private final GhtkService legacyGhtk;
    private final VoucherService vouchers;
    private final long expiryGraceMinutes;
    public CheckoutService(CheckoutRepository repository, CartRepository carts, CartService cartService, ObjectMapper json,
        @Value("${app.payment.checkout-timeout-minutes:15}") long timeout,
        VnpayGateway vnpay, GhnService ghn, GhtkService legacyGhtk, VoucherService vouchers,
        @Value("${app.payment.vnpay-expiry-grace-minutes:10}") long expiryGraceMinutes) {
        this.repository=repository; this.carts=carts; this.cartService=cartService; this.json=json; this.timeout=timeout;
        this.vnpay=vnpay; this.ghn=ghn; this.legacyGhtk=legacyGhtk; this.vouchers=vouchers; this.expiryGraceMinutes=expiryGraceMinutes;
        if (timeout<1 || expiryGraceMinutes<0) throw new IllegalArgumentException("Invalid checkout configuration");
        shipping=List.of(new Shipping("ghn","GHN","Get a delivery quote for your address",null,ghn.enabled()));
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
            new Method("wallet",true,"Pay securely with your Luna Cyana wallet"),
            new Method("vnpay",vnpay.enabled(),vnpay.enabled()?"Continue to VNPay for secure payment":"VNPay is not configured yet")),repository.address(user));
    }
    public Session current(long user) { buyer(user); return repository.current(user).map(this::refreshPricing).orElse(null); }
    public Session get(long user, UUID id) { buyer(user); return refreshPricing(saved(user,id).session()); }
    private Session refreshPricing(Session session) {
        if ("pending".equals(session.status()) && session.pendingShipping()==null) {
            BigDecimal committedShipping=repository.shippingForCheckout(session.id()).orElse(null);
            return new Session(session.id(),session.items(),session.subtotal(),session.discount(),session.voucher(),session.tax(),session.depositCredit(),
                session.createdAt(),session.expiresAt(),session.status(),session.orderId(),session.delivery(),session.receipt(),
                session.paymentUrl(),session.pendingTotal(),committedShipping);
        }
        if (!"ready".equals(session.status())) return session;
        BigDecimal tax=VoucherService.vat(session.subtotal(),session.discount());
        if (tax.compareTo(session.tax())==0) return session;
        Session updated=withDiscount(session,session.voucher(),session.discount());
        repository.complete(updated,null);
        return updated;
    }
    private Session withDiscount(Session session,String code,BigDecimal discount) {
        return new Session(session.id(),session.items(),session.subtotal(),discount,code,VoucherService.vat(session.subtotal(),discount),session.depositCredit(),
            session.createdAt(),session.expiresAt(),session.status(),session.orderId(),session.delivery(),session.receipt());
    }
    public Session voucher(long user, UUID id, String code) {
        buyer(user); var session=saved(user,id).session();
        if (!"ready".equals(session.status()) || !session.expiresAt().isAfter(now())) throw conflict("Start a new checkout before changing a voucher");
        VoucherService.Discount discount=code==null?new VoucherService.Discount(null,BigDecimal.ZERO):vouchers.calculate(user,code,session.subtotal());
        Session updated=withDiscount(session,discount.code(),discount.amount());
        repository.complete(updated,null);
        return updated;
    }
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
    /** Shared checkout: the header has a Seller only when every line belongs to that Seller. */
    private Long sellerOf(Map<Long,Long> inventory) {
        List<Long> sellers=inventory.values().stream().map(i -> repository.seller(i).orElse(null)).distinct().toList();
        return sellers.size()==1?sellers.getFirst():null;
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
            // CHK-01: lô chưa có hạn (chờ người bán) đã bị chặn ở giỏ; không bao giờ đọc hạn null
            if (deadline==null || deadline.get("expires_at")==null)
                throw conflict("SELLER_DATA_PENDING: Người bán đang bổ sung thông tin cho lô này, chưa thể thanh toán");
            OffsetDateTime lotExpiry=OffsetDateTime.parse(deadline.get("expires_at").toString());
            if (lotExpiry.isBefore(expiry)) expiry=lotExpiry;
        }
        Session session=new Session(UUID.randomUUID(),items,subtotal,BigDecimal.ZERO,null,VoucherService.vat(subtotal,BigDecimal.ZERO),credit,
            created,expiry,"ready",null,null,null);
        repository.create(user,key,session);
        return session;
    }
    public Shipping quote(long user, UUID id, Address address) {
        buyer(user);
        var session=saved(user,id).session();
        if (!"ready".equals(session.status()) || !session.expiresAt().isAfter(now())) throw conflict("Start a new checkout before requesting shipping");
        return ghn.quote(session,address.normalized());
    }
    public List<Map<String,Object>> shipment(long user, UUID id) {
        buyer(user); var session=saved(user,id).session();
        return session.orderId()==null?List.of():"ghtk".equals(session.delivery().shippingId())?legacyGhtk.status(CartService.parseId("ORD",session.orderId())):ghn.status(CartService.parseId("ORD",session.orderId()));
    }
    public Session pay(long user, UUID id, PaymentRequest request, String ip) {
        buyer(user); // Serializes retries, new checkouts and cart selection for this buyer.
        var stored=saved(user,id);
        Session session=stored.session();
        Address address=request.address().normalized();
        String hash=fingerprint(request,address);
        if (Set.of("paid","pending").contains(session.status())) {
            if (!hash.equals(stored.requestHash())) throw conflict("This checkout was already paid with different details");
            return session;
        }
        if ("failed".equals(session.status())) throw conflict("Payment failed. Return to cart and start a new checkout");
        if (session.tax().compareTo(VoucherService.vat(session.subtotal(),session.discount()))!=0)
            throw conflict("VAT has been updated. Reload checkout to review your total");
        boolean external="vnpay".equals(request.method());
        if (!"wallet".equals(request.method()) && !external)
            throw new ApiException(HttpStatus.SERVICE_UNAVAILABLE,"This payment provider is not configured. Please choose Luna Cyana wallet");
        if (external && !vnpay.enabled()) throw new ApiException(HttpStatus.SERVICE_UNAVAILABLE,"VNPay is not configured");
        if (!"ghn".equals(request.shippingId())) throw new ApiException(HttpStatus.BAD_REQUEST,"Choose GHN and request a fresh delivery quote");
        Shipping delivery=ghn.validatedQuote(session,address);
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
        if (!external && wallet.balance().compareTo(total)<0) throw new ApiException(HttpStatus.PAYMENT_REQUIRED,"Insufficient wallet balance");
        if (wallet.held().compareTo(credit)<0) throw conflict("Held deposit balance is inconsistent. Contact support");
        if (!session.expiresAt().isAfter(now())) throw conflict("Checkout expired. Return to cart to start again");
        vouchers.reserve(user,id,session.voucher(),session.subtotal(),session.discount());
        String reference=UUID.randomUUID().toString().replace("-","");
        String paymentUrl=external?vnpay.paymentUrl(reference,total,session.expiresAt(),ip):null;
        long order=repository.order(user,session,address,delivery,total);
        repository.stampOrder(order,id,sellerOf(inventory),external?"VNPAY":"NEXUS_WALLET",external?"PENDING":"PAID",
            repository.orderSource(items.stream().map(CheckoutService::auction).toList()));
        if (external) {
            repository.pendingPayment(user,id,order,total,reference);
            for (var item:items) repository.orderItem(user,order,product(item),auction(item),cartItem(item),inventory.get(product(item)),amount(item),item,false);
            Session pending=new Session(session.id(),session.items(),session.subtotal(),session.discount(),session.voucher(),session.tax(),credit,
                session.createdAt(),session.expiresAt(),"pending",PublicId.format("ORD",order),new Delivery(address,delivery.id()),null,paymentUrl,total,delivery.fee());
            repository.complete(pending,hash);
            return pending;
        }
        long payment=repository.payment(order,total);
        repository.debit(wallet,total,credit,payment,deposits);
        for (var item : items) repository.orderItem(user,order,product(item),auction(item),cartItem(item),
            inventory.get(product(item)),amount(item),item);
        repository.markSettled(order);
        Session paid=new Session(session.id(),session.items(),session.subtotal(),session.discount(),session.voucher(),session.tax(),credit,
            session.createdAt(),session.expiresAt(),"paid",PublicId.format("ORD",order),new Delivery(address,delivery.id()),
            new Receipt(total,delivery.fee(),"wallet",now(),PublicId.format("PAY",payment),credit));
        repository.complete(paid,hash);
        vouchers.finish(id,true);
        ghn.queue(order,id);
        return paid;
    }
    public Map<String,String> ipn(Map<String,String> fields) {
        if (!vnpay.verify(fields)) return acknowledgement("97","Invalid signature");
        return settleVerified(fields);
    }
    public void reconcile(String reference) {
        var attempt=repository.attempt(reference).orElseThrow();
        if (!carts.lockBuyer(attempt.user())) return;
        var session=saved(attempt.user(),attempt.checkout()).session();
        if (!"pending".equals(session.status())) return;
        var result=vnpay.query(reference,session.paymentUrl());
        if (!result.isEmpty()) settleVerified(result);
        // Giao dịch bỏ dở không bao giờ có kết quả cuối (QueryDR "không tìm thấy", IPN không tới được localhost),
        // nên quá hạn link VNPay (vnp_ExpireDate = expiresAt) + thời gian chờ thì huỷ để lô trở lại giỏ (giống DirectCartService.expireGroup).
        attempt=repository.attempt(reference).orElseThrow();
        if ("PENDING".equals(attempt.state()) && session.expiresAt().plusMinutes(expiryGraceMinutes).isBefore(now())) expire(attempt);
    }
    private void expire(CheckoutRepository.Attempt attempt) {
        var stored=saved(attempt.user(),attempt.checkout());
        Session session=stored.session();
        for (var item:session.items().stream().sorted(Comparator.comparingLong(CheckoutService::auction)).toList()) repository.lockLot(auction(item),product(item));
        repository.releaseInventory(attempt.order());
        repository.finishAttempt(attempt,false,null,"EXPIRED");
        vouchers.finish(session.id(),false);
        repository.complete(new Session(session.id(),session.items(),session.subtotal(),session.discount(),session.voucher(),session.tax(),
            session.depositCredit(),session.createdAt(),session.expiresAt(),"failed",session.orderId(),session.delivery(),null),stored.requestHash());
    }
    private Map<String,String> settleVerified(Map<String,String> fields) {
        var found=repository.attempt(fields.getOrDefault("vnp_TxnRef",""));
        if (found.isEmpty()) return acknowledgement("01","Order not found");
        var attempt=found.get();
        if (!carts.lockBuyer(attempt.user())) return acknowledgement("01","Order not found");
        attempt=repository.attempt(attempt.reference()).orElseThrow();
        try {
            if (new BigDecimal(fields.getOrDefault("vnp_Amount","-1")).compareTo(attempt.amount().movePointRight(2))!=0)
                return acknowledgement("04","Invalid amount");
        } catch (NumberFormatException e) { return acknowledgement("04","Invalid amount"); }
        if (!"PENDING".equals(attempt.state())) return acknowledgement("02","Order already confirmed");
        String code=fields.getOrDefault("vnp_ResponseCode","");
        String state=fields.getOrDefault("vnp_TransactionStatus","");
        boolean success="00".equals(code) && "00".equals(state);
        if (!success && !"02".equals(state)) return acknowledgement("99","Awaiting final payment status");
        String transaction=fields.getOrDefault("vnp_TransactionNo","");
        if (success && (transaction.isBlank() || transaction.equals("0"))) return acknowledgement("99","Missing transaction reference");
        var stored=saved(attempt.user(),attempt.checkout());
        Session session=stored.session();
        for (var item:session.items().stream().sorted(Comparator.comparingLong(CheckoutService::auction)).toList()) repository.lockLot(auction(item),product(item));
        if (success) {
            var deposits=deposits(attempt.user(),session.items());
            var wallet=repository.wallet(attempt.user(),true).orElseThrow(() -> conflict("Wallet missing"));
            if (depositTotal(deposits).compareTo(session.depositCredit())!=0 || wallet.held().compareTo(session.depositCredit())<0)
                throw conflict("Deposit reconciliation required");
            repository.consumeExternalDeposit(wallet,session.depositCredit(),attempt.payment(),deposits);
            repository.clearCart(attempt.user(),session.items());
        } else repository.releaseInventory(attempt.order());
        repository.finishAttempt(attempt,success,transaction,code);
        if (success) repository.markSettled(attempt.order());
        vouchers.finish(session.id(),success);
        BigDecimal fee=attempt.amount().subtract(session.subtotal()).add(session.discount()).subtract(session.tax()).add(session.depositCredit());
        Session result=new Session(session.id(),session.items(),session.subtotal(),session.discount(),session.voucher(),session.tax(),session.depositCredit(),
            session.createdAt(),session.expiresAt(),success?"paid":"failed",session.orderId(),session.delivery(),
            success?new Receipt(attempt.amount(),fee,"vnpay",now(),PublicId.format("PAY",attempt.payment()),session.depositCredit()):null);
        repository.complete(result,stored.requestHash());
        if (success && "ghn".equals(session.delivery().shippingId())) ghn.queue(attempt.order(),session.id());
        if (success && "ghtk".equals(session.delivery().shippingId())) legacyGhtk.queue(attempt.order(),session.id());
        return acknowledgement("00","Confirm success");
    }
    private static Map<String,String> acknowledgement(String code,String message) { return Map.of("RspCode",code,"Message",message); }
    private String fingerprint(PaymentRequest request, Address address) {
        try {
            String value=json.writeValueAsString(List.of(address,request.shippingId(),request.method(),request.expectedTotal().stripTrailingZeros().toPlainString()));
            return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(value.getBytes(StandardCharsets.UTF_8)));
        } catch (java.security.NoSuchAlgorithmException e) { throw new IllegalStateException(e); }
    }
}
