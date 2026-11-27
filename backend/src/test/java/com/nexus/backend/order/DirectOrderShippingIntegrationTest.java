package com.nexus.backend.order;

import static org.junit.jupiter.api.Assertions.*;

import com.nexus.backend.order.dto.request.DirectOrderQuoteRequest;
import com.nexus.backend.order.dto.request.DirectOrderRequest;
import com.nexus.backend.order.repository.DirectOrderRepository;
import com.nexus.backend.order.repository.OrderRepository;
import com.nexus.backend.order.service.DirectOrderService;
import com.nexus.backend.order.service.OrderService;
import com.nexus.backend.payment.dto.CheckoutModels.Address;
import com.nexus.backend.payment.service.GhnService;
import com.nexus.backend.payment.service.VnpayGateway;
import com.sun.net.httpserver.HttpServer;
import java.math.BigDecimal;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DataSourceTransactionManager;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.springframework.mock.env.MockEnvironment;
import org.springframework.transaction.support.TransactionTemplate;
import tools.jackson.databind.ObjectMapper;

/** Real GHN request construction and real inventory SQL, using a local HTTP stub for provider responses. */
@EnabledIfEnvironmentVariable(named = "ORDER_TEST_DB_URL", matches = ".+")
class DirectOrderShippingIntegrationTest {
    @Test
    void quoteAndPurchaseUseTheWarehouseThatCanFulfilTheWholeQuantity() throws Exception {
        var ds = new DriverManagerDataSource(System.getenv("ORDER_TEST_DB_URL"),
                System.getenv().getOrDefault("SPRING_DATASOURCE_USERNAME", "postgres"),
                System.getenv().getOrDefault("SPRING_DATASOURCE_PASSWORD", ""));
        var jdbc = new JdbcTemplate(ds);
        var json = new ObjectMapper();
        var serviceRequests = new java.util.concurrent.atomic.AtomicInteger();
        var feeRequests = new java.util.concurrent.atomic.AtomicInteger();
        var requestedServices = new java.util.concurrent.CopyOnWriteArrayList<Integer>();
        var servicePayloads = new java.util.concurrent.CopyOnWriteArrayList<tools.jackson.databind.JsonNode>();
        var server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        server.createContext("/shiip/public-api", exchange -> {
            String path = exchange.getRequestURI().getPath();
            String data;
            if (path.endsWith("/province")) data = "[{\"ProvinceID\":1,\"ProvinceName\":\"Ho Chi Minh\"}]";
            else if (path.endsWith("/district")) data = "[{\"DistrictID\":11,\"DistrictName\":\"Quan 1\"},{\"DistrictID\":22,\"DistrictName\":\"Quan 2\"}]";
            else if (path.endsWith("/ward")) data = "[{\"WardCode\":\"1\",\"WardName\":\"Ben Nghe\"}]";
            else if (path.endsWith("/available-services")) {
                var payload = json.readTree(new String(exchange.getRequestBody().readAllBytes(), StandardCharsets.UTF_8));
                servicePayloads.add(payload);
                serviceRequests.incrementAndGet();
                data = "[{\"service_id\":53320,\"service_type_id\":2,\"short_name\":\"GHN QA\"}]";
            } else if (path.endsWith("/fee")) {
                var payload = json.readTree(new String(exchange.getRequestBody().readAllBytes(), StandardCharsets.UTF_8));
                feeRequests.incrementAndGet();
                requestedServices.add(payload.path("service_id").asInt());
                data = "{\"total\":" + (payload.path("from_district_id").asInt() == 22 ? 90000 : 30000) + "}";
            } else {
                exchange.sendResponseHeaders(404, -1);
                exchange.close();
                return;
            }
            byte[] body = ("{\"code\":200,\"data\":" + data + "}").getBytes(StandardCharsets.UTF_8);
            exchange.sendResponseHeaders(200, body.length);
            exchange.getResponseBody().write(body);
            exchange.close();
        });
        server.start();
        try {
            var env = new MockEnvironment().withProperty("GHN_TOKEN", "qa-dummy").withProperty("GHN_SHOP_ID", "1")
                    .withProperty("GHN_BASE_URL", "http://127.0.0.1:" + server.getAddress().getPort());
            var shipping = new GhnService(env, jdbc, json);
            var repository = new DirectOrderRepository(jdbc, json);
            var service = new DirectOrderService(repository, new OrderService(new OrderRepository(jdbc)), shipping,
                    new VnpayGateway(env), 15, 10, new BigDecimal("0.06"), new BigDecimal("3000"));
            new TransactionTemplate(new DataSourceTransactionManager(ds)).executeWithoutResult(status -> {
                status.setRollbackOnly();
                long buyer = user(jdbc, "BUYER"), seller = user(jdbc, "SELLER");
                long first = warehouse(jdbc, "Quan 1"), second = warehouse(jdbc, "Quan 2");
                long product = jdbc.queryForObject("insert into catalog.product(category_id,product_name,price,review_status,sales_channel) values ((select min(category_id) from catalog.category),'Shipping QA',100000,'APPROVED','DIRECT_SALE') returning product_id", Long.class);
                jdbc.update("update catalog.product set shipping_weight_grams=750,shipping_length_cm=25,shipping_width_cm=18,shipping_height_cm=12 where product_id=?",product);
                jdbc.update("insert into catalog.inventory(user_id,warehouse_id,product_id,total_quantity) values (?,?,?,1),(?,?,?,2)", seller, first, product, seller, second, product);
                var address = new Address("QA", "0901234567", "QA", "Ho Chi Minh", "Quan 1", "Ben Nghe");
                var quote = service.quote(buyer, new DirectOrderQuoteRequest("PRD-" + product, 2, address));
                assertEquals(0, new BigDecimal("90000").compareTo(quote.shippingFee()));
                var placed = service.place(buyer, UUID.randomUUID(), new DirectOrderRequest("PRD-" + product, 2, address, "COD", new BigDecimal("290000")), "127.0.0.1");
                assertEquals(0, new BigDecimal("90000").compareTo(placed.order().shippingFee()));
                assertEquals(second, jdbc.queryForObject("select i.warehouse_id from trading.order_product op join catalog.inventory i on i.inventory_id=op.inventory_id where op.product_id=?", Long.class, product));
            });
            assertTrue(serviceRequests.get() >= 2, "quote and purchase must both resolve a supported delivery service");
            assertTrue(feeRequests.get() >= 2, "quote and purchase must both price the actual pickup route");
            assertTrue(servicePayloads.stream().allMatch(p -> p.path("shop_id").asInt() == 1
                    && p.path("from_district").asInt() == 22 && p.path("to_district").asInt() == 11),
                    "service lookup must use the warehouse that fulfils all units and the Buyer's delivery district");
            assertTrue(requestedServices.stream().allMatch(id -> id == 53320), "fee requests must use the provider's available service");
        } finally {
            server.stop(0);
        }
    }

    private long user(JdbcTemplate jdbc, String role) {
        String name = "shipping-qa-" + UUID.randomUUID();
        long id = jdbc.queryForObject("insert into identity.users(user_name,password,user_mail,is_verified) values (?,'x',?,true) returning user_id", Long.class, name, name + "@example.test");
        jdbc.update("insert into identity.role(role_name) values (?) on conflict(role_name) do nothing", role);
        jdbc.update("insert into identity.role_user(user_id,role_id) select ?,role_id from identity.role where role_name=?", id, role);
        return id;
    }

    private long warehouse(JdbcTemplate jdbc, String district) {
        return jdbc.queryForObject("insert into catalog.warehouse(warehouse_name,warehouse_address,ghn_province,ghn_district,ghn_ward,contact_phone) values ('Shipping QA','QA','Ho Chi Minh',?,'Ben Nghe','0901234567') returning warehouse_id", Long.class, district);
    }
}
