package com.nexus.backend.payment.service;

import com.nexus.backend.common.exception.ApiException;
import com.nexus.backend.payment.dto.CheckoutModels.*;
import java.math.BigDecimal;
import java.net.URI;
import java.net.http.*;
import java.time.Duration;
import java.time.OffsetDateTime;
import java.util.*;
import org.springframework.core.env.Environment;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

@Service
public class GhtkService {
    private final Environment env;
    private final JdbcTemplate jdbc;
    private final ObjectMapper json;
    private final HttpClient http=HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(5)).build();
    public GhtkService(Environment env, JdbcTemplate jdbc, ObjectMapper json) { this.env=env; this.jdbc=jdbc; this.json=json; }
    private String setting(String key) { return env.getProperty(key,""); }
    public boolean enabled() {
        return List.of("GHTK_TOKEN","GHTK_WAREHOUSE_ID","GHTK_PICK_NAME","GHTK_PICK_PHONE","GHTK_PICK_ADDRESS",
            "GHTK_PICK_PROVINCE","GHTK_PICK_DISTRICT","GHTK_PICK_WARD").stream().allMatch(k -> !setting(k).isBlank());
    }
    private ApiException unavailable(String text) { return new ApiException(HttpStatus.SERVICE_UNAVAILABLE,text); }
    private Map<String,Object> payload(Session session, Address address) {
        if (!enabled()) throw unavailable("GHTK pickup and API credentials are not configured");
        if (address.district().isBlank() || address.ward().isBlank())
            throw new ApiException(HttpStatus.BAD_REQUEST,"Enter district and ward for GHTK delivery");
        long warehouse=Long.parseLong(setting("GHTK_WAREHOUSE_ID"));
        var products=new ArrayList<Map<String,Object>>();
        var inventory=new TreeMap<String,Long>();
        for (var item:session.items()) {
            long product=com.nexus.backend.cart.service.CartService.parseId("PRD",item.get("product_id").toString());
            var stocks=jdbc.queryForList("""
                select i.inventory_id,i.warehouse_id,p.shipping_weight_grams from catalog.inventory i
                join catalog.product p on p.product_id=i.product_id where i.product_id=?
                and i.total_quantity-i.reserved_quantity-i.unavailable_quantity>=1 order by i.inventory_id limit 1
                """,product);
            if (stocks.isEmpty()) throw unavailable("A lot is not available for shipping");
            var stock=stocks.getFirst();
            if (((Number)stock.get("warehouse_id")).longValue()!=warehouse)
                throw unavailable("Selected lots must be at the configured GHTK pickup warehouse");
            Number grams=(Number)stock.get("shipping_weight_grams");
            if (grams==null || grams.intValue()<=0) throw unavailable("A lot has no shipping weight. Please contact the seller");
            inventory.put(Long.toString(product),((Number)stock.get("inventory_id")).longValue());
            products.add(Map.of("name",item.get("product_name"),"weight",BigDecimal.valueOf(grams.longValue(),3),
                "quantity",1,"price",new BigDecimal(item.get("unit_price").toString())));
        }
        var order=new LinkedHashMap<String,Object>();
        order.put("pick_name",setting("GHTK_PICK_NAME")); order.put("pick_tel",setting("GHTK_PICK_PHONE"));
        order.put("pick_address",setting("GHTK_PICK_ADDRESS")); order.put("pick_province",setting("GHTK_PICK_PROVINCE"));
        order.put("pick_district",setting("GHTK_PICK_DISTRICT")); order.put("pick_ward",setting("GHTK_PICK_WARD"));
        order.put("name",address.name()); order.put("tel",address.phone()); order.put("address",address.street());
        order.put("province",address.city()); order.put("district",address.district()); order.put("ward",address.ward());
        order.put("hamlet","Khác"); order.put("value",session.subtotal()); order.put("pick_money",0);
        order.put("is_freeship",1); order.put("transport","road"); order.put("pick_option","cod");
        return Map.of("warehouseId",warehouse,"inventory",inventory,"request",Map.of("products",products,"order",order));
    }
    public Shipping quote(Session session, Address address) {
        var payload=payload(session,address);
        JsonNode root=json.valueToTree(payload);
        JsonNode order=root.path("request").path("order");
        var fields=new TreeMap<String,String>();
        for (String key:List.of("pick_address","pick_province","pick_district","pick_ward","address","province","district","ward","transport","value"))
            fields.put(key,order.path(key).asText());
        BigDecimal grams=BigDecimal.ZERO;
        for (JsonNode product:root.path("request").path("products")) grams=grams.add(product.path("weight").decimalValue().movePointRight(3));
        fields.put("weight",grams.toBigIntegerExact().toString());
        JsonNode response=call("GET","/services/shipment/fee?"+VnpayGateway.canonical(fields),null);
        JsonNode fee=response.path("fee");
        if (!response.path("success").asBoolean() || !fee.path("delivery").asBoolean() || !fee.path("fee").isNumber())
            throw unavailable("GHTK cannot deliver to this address. Check your address or choose another carrier");
        // GHTK fee includes transport surcharges; insurance is returned separately.
        BigDecimal total=fee.path("fee").decimalValue().add(fee.path("insurance_fee").isNumber()?fee.path("insurance_fee").decimalValue():BigDecimal.ZERO);
        if (total.signum()<0) throw unavailable("GHTK returned an invalid delivery fee");
        jdbc.update("""
            insert into commerce.shipping_quote(checkout_id,address,fee,payload,expires_at) values (?,?::jsonb,?,?::jsonb,?)
            on conflict(checkout_id) do update set address=excluded.address,fee=excluded.fee,payload=excluded.payload,expires_at=excluded.expires_at
            """,session.id(),json.writeValueAsString(address),total,json.writeValueAsString(payload),OffsetDateTime.now().plusMinutes(5));
        return new Shipping("ghtk","GHTK","Fee includes shipping and insurance; quote valid for 5 minutes",total);
    }
    public Shipping validatedQuote(Session session, Address address) {
        String payload=json.writeValueAsString(payload(session,address));
        var fees=jdbc.query("""
            select fee from commerce.shipping_quote where checkout_id=? and expires_at>now()
            and address=?::jsonb and payload=?::jsonb
            """,(r,n)->r.getBigDecimal(1),session.id(),json.writeValueAsString(address),payload);
        if (fees.isEmpty()) throw new ApiException(HttpStatus.CONFLICT,"Get a fresh GHTK delivery quote for this address before paying");
        return new Shipping("ghtk","GHTK","GHTK delivery",fees.getFirst());
    }
    public void queue(long order, UUID checkout) {
        jdbc.update("""
            insert into logistics.ghtk_dispatch(order_id,payload)
            select ?,payload from commerce.shipping_quote where checkout_id=?
            on conflict(order_id) do nothing
            """,order,checkout);
        jdbc.update("""
            insert into logistics.shipment(order_id,warehouse_id,carrier_name,shipping_fee,weight,cod_amount,status)
            select ?, (q.payload->>'warehouseId')::bigint,'GHTK',q.fee,
                (select sum((p->>'weight')::numeric) from jsonb_array_elements(q.payload->'request'->'products') p),0,'PENDING'
            from commerce.shipping_quote q where q.checkout_id=?
              and not exists(select 1 from logistics.shipment s where s.order_id=? and s.carrier_name='GHTK')
            """,order,checkout,order);
    }
    public List<Map<String,Object>> status(long order) {
        return jdbc.queryForList("select status,tracking_number,last_error from logistics.ghtk_dispatch where order_id=?",order);
    }
    private JsonNode call(String method,String path,JsonNode body) {
        String base=env.getProperty("GHTK_BASE_URL","https://services.giaohangtietkiem.vn");
        var request=HttpRequest.newBuilder(URI.create(base+path)).timeout(Duration.ofSeconds(15)).header("Token",setting("GHTK_TOKEN"));
        if (!setting("GHTK_PARTNER_CODE").isBlank()) request.header("X-Client-Source",setting("GHTK_PARTNER_CODE"));
        if (method.equals("POST")) request.header("Content-Type","application/json").POST(HttpRequest.BodyPublishers.ofString(json.writeValueAsString(body)));
        else request.GET();
        try {
            var response=http.send(request.build(),HttpResponse.BodyHandlers.ofString());
            if (response.statusCode()!=200) throw unavailable("GHTK is temporarily unavailable");
            return json.readTree(response.body());
        } catch (InterruptedException e) { Thread.currentThread().interrupt(); throw unavailable("GHTK request interrupted"); }
        catch (java.io.IOException e) { throw unavailable("GHTK did not respond. Please try again later"); }
    }
    @Scheduled(fixedDelay=30000,initialDelay=20000)
    public void dispatch() {
        if (!enabled()) return;
        // Claim and persist before the network call. A timeout/crash is reconciled by lookup, never blind resubmission.
        var jobs=jdbc.queryForList("""
            update logistics.ghtk_dispatch set status='SENDING',attempts=attempts+1,next_attempt_at=now()+interval '2 minutes'
            where order_id in (select d.order_id from logistics.ghtk_dispatch d join commerce.orders o on o.order_id=d.order_id
              where d.status in ('QUEUED','SENDING','UNKNOWN') and d.next_attempt_at<=now() and o.order_status='PAID'
              order by d.order_id limit 10 for update of d skip locked)
            returning order_id,payload::text,attempts
            """);
        for (var job:jobs) {
            long order=((Number)job.get("order_id")).longValue();
            String partnerId="NEXUS-"+order;
            try {
                JsonNode response;
                if (((Number)job.get("attempts")).intValue()==1) {
                    var request=(tools.jackson.databind.node.ObjectNode)json.readTree(job.get("payload").toString()).path("request");
                    ((tools.jackson.databind.node.ObjectNode)request.path("order")).put("id",partnerId);
                    response=call("POST","/services/shipment/order",request);
                } else response=call("GET","/services/shipment/v2/"+VnpayGateway.encode("partner_id:"+partnerId),null);
                String tracking=response.path("order").path("label").asText("");
                if (tracking.isBlank()) tracking=response.path("order").path("label_id").asText("");
                if (!response.path("success").asBoolean() || tracking.isBlank()) throw unavailable("Shipment needs reconciliation with GHTK before retrying");
                jdbc.update("update logistics.ghtk_dispatch set status='CREATED',tracking_number=?,last_error=null where order_id=?",tracking,order);
                jdbc.update("update logistics.shipment set tracking_number=?,status='CREATED',updated_at=now() where order_id=? and carrier_name='GHTK'",tracking,order);
            } catch (Exception e) {
                jdbc.update("update logistics.ghtk_dispatch set status='UNKNOWN',last_error=?,next_attempt_at=now()+interval '5 minutes' where order_id=?",
                    "Awaiting GHTK confirmation. Do not create another shipment; contact support if this persists.",order);
            }
        }
    }
}
