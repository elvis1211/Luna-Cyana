package com.nexus.backend.cart;

import com.nexus.backend.common.security.JwtService;
import java.net.URI;
import java.net.http.*;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.CompletableFuture;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.jdbc.core.JdbcTemplate;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;
import static org.junit.jupiter.api.Assertions.*;

/** Run against the dedicated Nexus_cart_test PostgreSQL database, never production. */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@EnabledIfEnvironmentVariable(named = "NEXUS_CART_INTEGRATION", matches = "true")
class CartIntegrationTest {
    @Value("${local.server.port}") int port;
    @Autowired JdbcTemplate db;
    @Autowired JwtService jwt;
    final HttpClient http = HttpClient.newHttpClient();
    final JsonMapper json = JsonMapper.builder().build();

    HttpResponse<String> call(String method, String path, String body, String token) throws Exception {
        var builder = HttpRequest.newBuilder(URI.create("http://127.0.0.1:" + port + "/api/v1/carts" + path))
                .header("Content-Type", "application/json");
        if (token != null) builder.header("Cookie", "access_token=" + token);
        return http.send(builder.method(method, body == null ? HttpRequest.BodyPublishers.noBody()
                : HttpRequest.BodyPublishers.ofString(body)).build(), HttpResponse.BodyHandlers.ofString());
    }
    JsonNode expect(int status, String method, String path, String body, String token) throws Exception {
        var response = call(method, path, body, token);
        assertEquals(status, response.statusCode(), response.body());
        return json.readTree(response.body());
    }
    long user(boolean buyer) {
        String name = "cart-test-" + UUID.randomUUID();
        long id = db.queryForObject("insert into identity.users(user_name,user_mail,password) values (?,?,?) returning user_id",
                Long.class, name, name + "@example.test", "not-a-login-password");
        if (buyer) db.update("""
            insert into identity.role_user(user_id,role_id)
            select ?,role_id from identity.role where role_name='BUYER'
            """, id);
        return id;
    }
    long lot(long category, long winner, String status, String endedAgo) {
        long product = db.queryForObject("""
            insert into catalog.product(category_id,product_name,price,status)
            values (?,'Cart integration lot',100,'ACTIVE') returning product_id
            """, Long.class, category);
        long auction = db.queryForObject("""
            insert into auction.auction(product_id,start_time,end_time,bid_increment,start_price,status)
            values (?,now()-interval '3 days',now()-cast(? as interval),10,100,?) returning auction_id
            """, Long.class, product, endedAgo, status);
        db.update("insert into trading.bid(user_id,auction_id,bid_amount,bid_time,status) values (?,?,250000,now()-interval '4 days','VALID')",
                winner, auction);
        return product;
    }
    String body(long product, int qty) { return "{\"product_id\":\"PRD-" + product + "\",\"quantity\":" + qty + "}"; }

    @Test void cartApiPersistsAndProtectsAuctionLots() throws Exception {
        assertEquals("Nexus_cart_test", db.queryForObject("select current_database()", String.class));
        db.update("insert into identity.role(role_name) values ('BUYER') on conflict do nothing");
        long buyer = user(true), other = user(true), seller = user(false);
        String token = jwt.createAccessToken(buyer, List.of("BUYER"), List.of());
        String otherToken = jwt.createAccessToken(other, List.of("BUYER"), List.of());
        String sellerToken = jwt.createAccessToken(seller, List.of("SELLER"), List.of());
        long category = db.queryForObject("insert into catalog.category(category_name) values ('Cart test') returning category_id", Long.class);
        long product = lot(category, buyer, "ENDED", "1 hour");
        long expired = lot(category, buyer, "ENDED", "25 hours");
        long active = lot(category, buyer, "ACTIVE", "-1 hour");
        expect(401, "GET", "/cart_list", null, null);
        expect(403, "POST", "/items", body(product, 1), sellerToken);
        expect(409, "POST", "/items", body(product, 1), otherToken);
        expect(409, "POST", "/items", body(expired, 1), token);
        expect(409, "POST", "/items", body(active, 1), token);
        expect(400, "POST", "/items", body(product, 2), token);
        expect(400, "POST", "/items", "{\"product_id\":\"bad\",\"quantity\":1}", token);
        expect(404, "POST", "/items", body(999999999, 1), token);
        assertFalse(expect(200, "POST", "/validate", null, token).get("is_valid").asBoolean());

        // Parallel first inserts must create one cart and one item, not increment quantity.
        var a = CompletableFuture.supplyAsync(() -> { try { return call("POST", "/items", body(product,1),token); } catch(Exception e) { throw new RuntimeException(e); } });
        var b = CompletableFuture.supplyAsync(() -> { try { return call("POST", "/items", body(product,1),token); } catch(Exception e) { throw new RuntimeException(e); } });
        assertEquals(200, a.join().statusCode());
        assertEquals(200, b.join().statusCode());
        var added = expect(200, "POST", "/items", body(product,1),token);
        String itemId = added.get("cart_product_id").asText();
        var cart = expect(200,"GET","/cart_list",null,token);
        assertEquals(1, cart.get("total_items").asInt());
        assertEquals(250000, cart.get("summary").get("subtotal").asInt());
        assertEquals(1, cart.get("items").get(0).get("quantity").asInt());
        assertEquals(1, db.queryForObject("select count(*) from commerce.cart where user_id=?", Integer.class, buyer));
        assertEquals(1, db.queryForObject("""
            select count(*) from trading.cart_product cp join commerce.cart c on c.cart_id=cp.cart_id
            where c.user_id=?
            """, Integer.class, buyer));
        expect(404,"PATCH","/selection","{\"is_selected\":false,\"cart_product_ids\":[\"" + itemId + "\"]}",otherToken);
        assertEquals(0,expect(200,"GET","/cart_list",null,otherToken).get("total_items").asInt());
        expect(200,"PATCH","/selection","{\"is_selected\":false}",token);
        assertEquals(0,expect(200,"GET","/cart_list",null,token).get("summary").get("subtotal").asInt());
        expect(200,"PATCH","/selection","{\"is_selected\":true}",token);
        assertTrue(expect(200,"POST","/validate",null,token).get("is_valid").asBoolean());
        expect(400,"GET","/cart_list?page=0",null,token);

        long second = lot(category,buyer,"ENDED","2 hours");
        expect(200,"POST","/items",body(second,1),token);
        var page = expect(200,"GET","/cart_list?page=2&size=1",null,token);
        assertEquals(1,page.get("items").size());
        assertEquals(500000,page.get("summary").get("subtotal").asInt());
        db.update("update auction.auction set end_time=now()-interval '25 hours' where product_id=?",product);
        assertFalse(expect(200,"POST","/validate",null,token).get("is_valid").asBoolean());
        assertEquals(250000,expect(200,"GET","/cart_list",null,token).get("summary").get("subtotal").asInt());
        // No delete endpoint for auction obligations.
        expect(405,"DELETE","/items",null,token);
    }
}
