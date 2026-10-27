package com.nexus.backend.payment.service;

import com.nexus.backend.common.exception.ApiException;
import com.nexus.backend.payment.dto.CheckoutModels.*;
import java.math.BigDecimal;
import java.net.URI;
import java.net.http.*;
import java.time.Duration;
import java.time.OffsetDateTime;
import java.text.Normalizer;
import java.util.*;
import org.springframework.core.env.Environment;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

@Service
public class GhnService {
    private final Environment env;
    private final JdbcTemplate jdbc;
    private final ObjectMapper json;
    private final HttpClient http=HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(5)).build();
    public GhnService(Environment env, JdbcTemplate jdbc, ObjectMapper json) { this.env=env; this.jdbc=jdbc; this.json=json; }
    private String setting(String key) { return env.getProperty(key,""); }
    private String base() { return env.getProperty("GHN_BASE_URL","https://dev-online-gateway.ghn.vn"); }
    public boolean enabled() {
        return List.of("GHN_TOKEN","GHN_SHOP_ID","GHN_WAREHOUSE_ID","GHN_PICK_NAME","GHN_PICK_PHONE","GHN_PICK_ADDRESS",
            "GHN_PICK_PROVINCE","GHN_PICK_DISTRICT","GHN_PICK_WARD").stream().allMatch(k -> !setting(k).isBlank());
    }
    private ApiException unavailable(String text) { return new ApiException(HttpStatus.SERVICE_UNAVAILABLE,text); }
    private JsonNode call(String method,String path,Object body) {
        if (setting("GHN_TOKEN").isBlank()) throw unavailable("GHN is not configured");
        var request=HttpRequest.newBuilder(URI.create(base()+"/shiip/public-api"+path)).timeout(Duration.ofSeconds(15))
            .header("Token",setting("GHN_TOKEN")).header("ShopId",setting("GHN_SHOP_ID"));
        if (method.equals("POST")) request.header("Content-Type","application/json").POST(HttpRequest.BodyPublishers.ofString(json.writeValueAsString(body)));
        else request.GET();
        try {
            var response=http.send(request.build(),HttpResponse.BodyHandlers.ofString());
            JsonNode root=json.readTree(response.body());
            if (response.statusCode()!=200 || root.path("code").asInt()!=200)
                throw unavailable("GHN rejected the request. Check the shop, delivery address and parcel information");
            return root.path("data");
        } catch (InterruptedException e) { Thread.currentThread().interrupt(); throw unavailable("GHN request interrupted"); }
        catch (java.io.IOException e) { throw unavailable("GHN did not respond. Please try again later"); }
    }
    public record Location(String id,String name) {}
    private JsonNode catalog(String level,int parent) {
        String path=switch(level) {
            case "provinces" -> "/master-data/province";
            case "districts" -> "/master-data/district?province_id="+parent;
            case "wards" -> "/master-data/ward?district_id="+parent;
            default -> throw new ApiException(HttpStatus.BAD_REQUEST,"Invalid address level");
        };
        if (!level.equals("provinces") && parent<=0) throw new ApiException(HttpStatus.BAD_REQUEST,"Select a parent address first");
        return call("GET",path,null);
    }
    public List<Location> locations(String level,int parent) {
        String prefix=switch(level) { case "provinces" -> "Province"; case "districts" -> "District"; case "wards" -> "Ward"; default -> throw new ApiException(HttpStatus.BAD_REQUEST,"Invalid address level"); };
        var result=new ArrayList<Location>();
        for (JsonNode row:catalog(level,parent)) result.add(new Location(row.path(prefix+(prefix.equals("Ward")?"Code":"ID")).asText(),row.path(prefix+"Name").asText()));
        return result;
    }
    static String normalize(String value) {
        return Normalizer.normalize(value.trim().toLowerCase(Locale.ROOT),Normalizer.Form.NFD).replaceAll("\\p{M}","").replace('đ','d').replaceAll("[^a-z0-9]","");
    }
    private JsonNode match(JsonNode rows,String field,String value) {
        var matches=new ArrayList<JsonNode>();
        for (JsonNode row:rows) {
            boolean matchesName=normalize(row.path(field).asText()).equals(normalize(value));
            for (JsonNode alias:row.path("NameExtension")) matchesName|=normalize(alias.asText()).equals(normalize(value));
            if (matchesName) matches.add(row);
        }
        if (matches.size()!=1) throw new ApiException(HttpStatus.BAD_REQUEST,"Select a valid GHN province, district and ward from the address list");
        return matches.getFirst();
    }
    private record Route(int district,String ward,String provinceName,String districtName,String wardName) {}
    private Route route(String city,String district,String ward) {
        JsonNode p=match(catalog("provinces",0),"ProvinceName",city);
        JsonNode d=match(catalog("districts",p.path("ProvinceID").asInt()),"DistrictName",district);
        JsonNode w=match(catalog("wards",d.path("DistrictID").asInt()),"WardName",ward);
        return new Route(d.path("DistrictID").asInt(),w.path("WardCode").asText(),p.path("ProvinceName").asText(),d.path("DistrictName").asText(),w.path("WardName").asText());
    }
    private int measurement(Map<String,Object> row,String key) {
        if (!(row.get(key) instanceof Number n) || n.intValue()<=0) throw unavailable("A lot has no packed weight or dimensions. Please contact the seller");
        return n.intValue();
    }
    private Map<String,Object> payload(Session session,Address address) {
        if (!enabled()) throw unavailable("GHN pickup and API credentials are not configured");
        if (address.district().isBlank() || address.ward().isBlank()) throw new ApiException(HttpStatus.BAD_REQUEST,"Select district and ward for GHN delivery");
        long warehouse=Long.parseLong(setting("GHN_WAREHOUSE_ID"));
        var items=new ArrayList<Map<String,Object>>();
        var inventory=new TreeMap<String,Long>();
        int weight=0,length=0,width=0,height=0;
        for (var item:session.items()) {
            long product=com.nexus.backend.cart.service.CartService.parseId("PRD",item.get("product_id").toString());
            var stocks=jdbc.queryForList("""
                select i.inventory_id,i.warehouse_id,p.shipping_weight_grams,p.shipping_length_cm,p.shipping_width_cm,p.shipping_height_cm
                from catalog.inventory i join catalog.product p on p.product_id=i.product_id
                where i.product_id=? and i.total_quantity-i.reserved_quantity-i.unavailable_quantity>=1 order by i.inventory_id limit 1
                """,product);
            if (stocks.isEmpty()) throw unavailable("A lot is not available for shipping");
            var stock=stocks.getFirst();
            if (((Number)stock.get("warehouse_id")).longValue()!=warehouse) throw unavailable("Selected lots must be at the configured GHN pickup warehouse");
            int g=measurement(stock,"shipping_weight_grams"),l=measurement(stock,"shipping_length_cm"),w=measurement(stock,"shipping_width_cm"),h=measurement(stock,"shipping_height_cm");
            weight=Math.addExact(weight,g); length=Math.max(length,l); width=Math.max(width,w); height=Math.max(height,h);
            inventory.put(Long.toString(product),((Number)stock.get("inventory_id")).longValue());
            items.add(Map.of("name",item.get("product_name"),"code","PRD-"+product,"quantity",1,"price",new BigDecimal(item.get("unit_price").toString()).intValueExact(),"weight",g,"length",l,"width",w,"height",h));
        }
        if (weight>50000) throw unavailable("GHN supports up to 50 kg per order. Split this checkout");
        // Do not silently under-insure high-value auction lots.
        if (session.subtotal().compareTo(new BigDecimal("5000000"))>0) throw unavailable("This order exceeds GHN's 5,000,000 VND declared-value limit. Contact support for suitable shipping");
        Route from=route(setting("GHN_PICK_PROVINCE"),setting("GHN_PICK_DISTRICT"),setting("GHN_PICK_WARD"));
        Route to=route(address.city(),address.district(),address.ward());
        var order=new TreeMap<String,Object>();
        order.put("from_name",setting("GHN_PICK_NAME")); order.put("from_phone",setting("GHN_PICK_PHONE")); order.put("from_address",setting("GHN_PICK_ADDRESS"));
        order.put("from_district_id",from.district()); order.put("from_ward_code",from.ward());
        order.put("from_province_name",from.provinceName()); order.put("from_district_name",from.districtName()); order.put("from_ward_name",from.wardName());
        order.put("to_name",address.name()); order.put("to_phone",address.phone()); order.put("to_address",address.street());
        order.put("to_district_id",to.district()); order.put("to_ward_code",to.ward());
        order.put("to_province_name",to.provinceName()); order.put("to_district_name",to.districtName()); order.put("to_ward_name",to.wardName());
        order.put("is_new_from_address",false); order.put("is_new_to_address",false);
        order.put("insurance_value",session.subtotal().intValueExact()); order.put("cod_amount",0); order.put("payment_type_id",1);
        order.put("required_note","CHOXEMHANGKHONGTHU"); order.put("service_type_id",items.size()>1 || weight>=20000?5:2);
        order.put("weight",weight); order.put("length",length); order.put("width",width); order.put("height",height); order.put("items",items);
        return Map.of("warehouseId",warehouse,"inventory",inventory,"request",order,"shopId",setting("GHN_SHOP_ID"),"baseUrl",base());
    }
    public Shipping quote(Session session,Address address) {
        var payload=payload(session,address);
        JsonNode order=json.valueToTree(payload).path("request");
        JsonNode response=call("POST","/v2/shipping-order/fee",order);
        if (!response.path("total").isNumber() || response.path("total").decimalValue().signum()<0) throw unavailable("GHN returned an invalid delivery fee");
        BigDecimal fee=response.path("total").decimalValue();
        jdbc.update("""
            insert into commerce.shipping_quote(checkout_id,address,fee,payload,expires_at) values (?,?::jsonb,?,?::jsonb,?)
            on conflict(checkout_id) do update set address=excluded.address,fee=excluded.fee,payload=excluded.payload,expires_at=excluded.expires_at
            """,session.id(),json.writeValueAsString(address),fee,json.writeValueAsString(payload),OffsetDateTime.now().plusMinutes(5));
        return new Shipping("ghn","GHN","Shipping and insurance included; quote valid for 5 minutes",fee);
    }
    public Shipping validatedQuote(Session session,Address address) {
        String payload=json.writeValueAsString(payload(session,address));
        var fees=jdbc.query("select fee from commerce.shipping_quote where checkout_id=? and expires_at>now() and address=?::jsonb and payload=?::jsonb",
            (r,n)->r.getBigDecimal(1),session.id(),json.writeValueAsString(address),payload);
        if (fees.isEmpty()) throw new ApiException(HttpStatus.CONFLICT,"Get a fresh GHN delivery quote for this address before paying");
        return new Shipping("ghn","GHN","GHN delivery",fees.getFirst());
    }
    public void queue(long order,UUID checkout) {
        jdbc.update("""
            insert into logistics.ghn_dispatch(order_id,client_order_code,payload)
            select ?,?,payload from commerce.shipping_quote where checkout_id=? and payload->>'shopId' is not null
            on conflict(order_id) do nothing
            """,order,"NEXUS-"+checkout,checkout);
        jdbc.update("""
            insert into logistics.shipment(order_id,warehouse_id,carrier_name,shipping_fee,weight,cod_amount,status)
            select ?, (q.payload->>'warehouseId')::bigint,'GHN',q.fee,(q.payload->'request'->>'weight')::numeric/1000,0,'PENDING'
            from commerce.shipping_quote q where q.checkout_id=? and q.payload->>'shopId' is not null
            and not exists(select 1 from logistics.shipment s where s.order_id=? and s.carrier_name='GHN')
            """,order,checkout,order);
    }
    public List<Map<String,Object>> status(long order) {
        return jdbc.queryForList("select status,tracking_number,last_error from logistics.ghn_dispatch where order_id=?",order);
    }
    @Scheduled(fixedDelay=30000,initialDelay=20000)
    public void dispatch() {
        if (!enabled()) return;
        var jobs=jdbc.queryForList("""
            update logistics.ghn_dispatch set status='SENDING',attempts=attempts+1,next_attempt_at=now()+interval '2 minutes'
            where order_id in (select d.order_id from logistics.ghn_dispatch d join commerce.orders o on o.order_id=d.order_id
              where d.status in ('QUEUED','SENDING','UNKNOWN') and d.next_attempt_at<=now() and o.order_status='PAID'
              order by d.order_id limit 10 for update of d skip locked)
            returning order_id,client_order_code,payload::text,attempts
            """);
        for (var job:jobs) {
            long order=((Number)job.get("order_id")).longValue();
            String partner=job.get("client_order_code").toString();
            try {
                JsonNode payload=json.readTree(job.get("payload").toString());
                if (!payload.path("shopId").asText().equals(setting("GHN_SHOP_ID")) || !payload.path("baseUrl").asText().equals(base()))
                    throw unavailable("GHN environment changed; manual reconciliation required");
                JsonNode response;
                if (((Number)job.get("attempts")).intValue()==1) {
                    var request=(tools.jackson.databind.node.ObjectNode)payload.path("request");
                    request.put("client_order_code",partner);
                    response=call("POST","/v2/shipping-order/create",request);
                } else response=call("GET","/v2/shipping-order/detail-by-client-code?client_order_code="+VnpayGateway.encode(partner),null);
                String tracking=response.path("order_code").asText("");
                if (tracking.isBlank()) throw unavailable("Shipment needs reconciliation with GHN before retrying");
                jdbc.update("update logistics.ghn_dispatch set status='CREATED',tracking_number=?,last_error=null where order_id=?",tracking,order);
                jdbc.update("update logistics.shipment set tracking_number=?,status='CREATED',updated_at=now() where order_id=? and carrier_name='GHN'",tracking,order);
            } catch (Exception e) {
                jdbc.update("update logistics.ghn_dispatch set status='UNKNOWN',last_error=?,next_attempt_at=now()+interval '5 minutes' where order_id=?",
                    "Awaiting GHN confirmation. Do not create another shipment; contact support if this persists.",order);
            }
        }
    }
}
