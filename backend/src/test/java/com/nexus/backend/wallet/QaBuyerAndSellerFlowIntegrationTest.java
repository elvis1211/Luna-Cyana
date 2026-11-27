package com.nexus.backend.wallet;

import static org.junit.jupiter.api.Assertions.*;

import com.nexus.backend.auctiondeposit.service.DepositService;
import com.nexus.backend.bid.dto.request.PlaceBidRequest;
import com.nexus.backend.bid.service.BidPlacementService;
import com.nexus.backend.common.exception.ApiException;
import com.nexus.backend.common.config.DevStaffSeeder;
import com.nexus.backend.common.util.PublicId;
import com.nexus.backend.inventory.dto.request.CreateProductRequest;
import com.nexus.backend.inventory.service.SellerInventoryService;
import com.nexus.backend.payment.service.VnpayGateway;
import com.nexus.backend.review.repository.StaffReviewRepository;
import com.nexus.backend.wallet.service.WalletTopupService;
import java.math.BigDecimal;
import java.util.Map;
import java.util.HashMap;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.DefaultApplicationArguments;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.transaction.annotation.Transactional;

@SpringBootTest(properties = {"app.wallet.topup-enabled=true", "VNPAY_TMN_CODE=QA_ONLY",
        "VNPAY_HASH_SECRET=qa-only-not-a-real-provider-key", "VNPAY_RETURN_URL=http://localhost:1000/buyer/payment",
        "app.storage.image-dir=target/scrum540-test-images"})
@Transactional
class QaBuyerAndSellerFlowIntegrationTest {
    @Autowired JdbcTemplate jdbc;
    @Autowired WalletTopupService topups;
    @Autowired VnpayGateway gateway;
    @Autowired DepositService deposits;
    @Autowired BidPlacementService bids;
    @Autowired SellerInventoryService inventory;
    @Autowired PasswordEncoder encoder;
    @Autowired StaffReviewRepository reviewQueue;
    @Autowired com.nexus.backend.product.service.ProductImageService images;
    @Autowired jakarta.persistence.EntityManager entityManager;

    private long user(String role) {
        jdbc.update("insert into identity.role(role_name) values (?) on conflict(role_name) do nothing", role);
        String name = UUID.randomUUID().toString();
        long id = jdbc.queryForObject("insert into identity.users(user_name,password,user_mail) values (?,'x',?) returning user_id",
                Long.class, name, name + "@example.test");
        jdbc.update("insert into identity.role_user(user_id,role_id) select ?,role_id from identity.role where role_name=?", id, role);
        return id;
    }

    @Test
    void emptyWalletCanTopUpThenLockDepositAndBidWithoutDoubleCredit() {
        long buyer = user("BUYER");
        long product = jdbc.queryForObject("insert into catalog.product(category_id,product_name,price) values ((select min(category_id) from catalog.category),'QA funded bid',1000000) returning product_id", Long.class);
        long auction = jdbc.queryForObject("insert into auction.auction(product_id,start_time,end_time,start_price,bid_increment,bid_increment_percent,reserve_price,status) values (?,now()-interval '1 hour',now()+interval '1 day',1000000,50000,5,1000000,'ACTIVE') returning auction_id", Long.class, product);
        String lot = PublicId.format(PublicId.AUCTION, auction);
        assertEquals(0, topups.wallet(buyer).balance().signum());
        assertTrue(topups.wallet(buyer).topupEnabled());
        assertEquals(HttpStatus.PAYMENT_REQUIRED, assertThrows(ApiException.class, () -> deposits.register(buyer, lot)).getStatus());
        UUID key = UUID.randomUUID();
        var payment = topups.create(buyer, key, new BigDecimal("200000"), "127.0.0.1");
        assertEquals(payment.reference(), topups.create(buyer, key, new BigDecimal("200000"), "127.0.0.1").reference());
        assertEquals(0, topups.wallet(buyer).balance().signum(), "Creating a payment URL must not credit the wallet");
        Map<String,String> fields = new HashMap<>(Map.of("vnp_TmnCode", "QA_ONLY", "vnp_TxnRef", payment.reference(),
                "vnp_Amount", "20000000", "vnp_ResponseCode", "00", "vnp_TransactionStatus", "00", "vnp_TransactionNo", UUID.randomUUID().toString()));
        assertEquals("97", topups.ipn(fields).get("RspCode"));
        fields.put("vnp_SecureHash", gateway.sign(VnpayGateway.canonical(fields)));
        assertEquals("00", topups.ipn(fields).get("RspCode"));
        assertEquals("02", topups.ipn(fields).get("RspCode"));
        // The next HTTP request uses a fresh persistence context after the JDBC IPN update.
        entityManager.clear();
        assertTrue(deposits.register(buyer, lot).created());
        assertFalse(deposits.register(buyer, lot).created());
        assertEquals(0, new BigDecimal("100000").compareTo(topups.wallet(buyer).heldBalance()));
        assertEquals(0, new BigDecimal("100000").compareTo(topups.wallet(buyer).balance()));
        assertTrue(bids.placeBid(buyer, new PlaceBidRequest(lot, new BigDecimal("1000000"), true, false), "qa-bid").created());
        assertEquals(1, jdbc.queryForObject("select count(*) from commerce.wallet_transaction where topup_reference=?", Integer.class, payment.reference()));
    }

    @Test
    void genuineSellerSubmissionHasSellerNameInReviewQueue() {
        long seller = user("SELLER");
        long category = jdbc.queryForObject("select min(category_id) from catalog.category where status='ACTIVE'", Long.class);
        long warehouse = jdbc.queryForObject("insert into catalog.warehouse(warehouse_name,warehouse_address) values ('QA Seller','Test') returning warehouse_id", Long.class);
        var created = inventory.addProduct(seller, new CreateProductRequest(String.valueOf(category), "QA submitted product", "GOOD", "Khác",
                "A complete product description for QA verification.", new BigDecimal("150000"), warehouse, null, 1, null,
                com.nexus.backend.product.enums.SalesChannel.DIRECT_SALE, null, 750, 25, 18, 12));
        byte[] png = java.util.Base64.getDecoder().decode("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a6xkAAAAASUVORK5CYII=");
        images.uploadImages(seller, PublicId.parse(PublicId.PRODUCT, created.productId()), java.util.List.of(
                new org.springframework.mock.web.MockMultipartFile("files", "qa1.png", "image/png", distinct(png, 1)),
                new org.springframework.mock.web.MockMultipartFile("files", "qa2.png", "image/png", distinct(png, 2)),
                new org.springframework.mock.web.MockMultipartFile("files", "qa3.png", "image/png", distinct(png, 3))));
        inventory.submitReview(seller, created.productId());
        String name = jdbc.queryForObject("select user_name from identity.users where user_id=?", String.class, seller);
        var rows = reviewQueue.searchQueue("OPEN", null, "QA submitted product", null, null, null, 100, 0);
        assertTrue(rows.stream().anyMatch(r -> r.productId().equals(PublicId.parse(PublicId.PRODUCT, created.productId()))
                && name.equals(r.sellerName()) && r.sellerId().equals(seller)));
    }

    @Test
    void staffFixturesHaveSellerOwnershipAndRerunDoesNotDuplicateIt() {
        var seeder = new DevStaffSeeder(jdbc, encoder, "QA-only-password");
        seeder.run(new DefaultApplicationArguments());
        seeder.run(new DefaultApplicationArguments());
        assertEquals(0, jdbc.queryForObject("""
                select count(*) from catalog.product p where p.product_name like 'SCRUM-520 %'
                and not exists(select 1 from catalog.inventory i join identity.users u on u.user_id=i.user_id
                    where i.product_id=p.product_id)
                """, Integer.class));
    }

    /** Ảnh khác nhau về nội dung (một sản phẩm không được có hai ảnh giống hệt) */
    private static byte[] distinct(byte[] image, int n) {
        byte[] copy = java.util.Arrays.copyOf(image, image.length + 1);
        copy[image.length] = (byte) n;
        return copy;
    }
}
