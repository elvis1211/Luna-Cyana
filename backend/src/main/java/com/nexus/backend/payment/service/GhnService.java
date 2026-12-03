package com.nexus.backend.payment.service;

import com.nexus.backend.common.exception.ApiException;
import com.nexus.backend.payment.dto.CheckoutModels.*;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.net.URI;
import java.net.http.*;
import java.time.Duration;
import java.time.OffsetDateTime;
import java.text.Normalizer;
import java.util.*;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.core.env.Environment;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;
import tools.jackson.databind.node.ObjectNode;

@Service
public class GhnService {
    private static final Logger log=LoggerFactory.getLogger(GhnService.class);
    /** GHN service_type_id: 2 = hàng nhẹ (chuẩn), 5 = hàng nặng (từ 20 kg, GHN từ chối kiện nhẹ hơn: "Cân nặng không hợp lệ") */
    static final int SERVICE_LIGHT=2, SERVICE_HEAVY=5, HEAVY_FROM_GRAMS=20000;
    private final Environment env;
    private final JdbcTemplate jdbc;
    private final ObjectMapper json;
    private final HttpClient http=HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(5)).build();
    public GhnService(Environment env, JdbcTemplate jdbc, ObjectMapper json) { this.env=env; this.jdbc=jdbc; this.json=json; }
    private String setting(String key) { return env.getProperty(key,""); }
    private String base() { return env.getProperty("GHN_BASE_URL","https://dev-online-gateway.ghn.vn"); }
    public boolean enabled() {
        return List.of("GHN_TOKEN","GHN_SHOP_ID").stream().allMatch(k -> !setting(k).isBlank());
    }
    /**
     * GHN chưa cấu hình (MVP chạy GHN demo, đặc tả v0.8 mục 7.1): phí ship cố định mỗi đơn từ app.shipping.ghn.demo-fee
     * để luồng Mua trên sàn vẫn báo giá và đặt được; vận đơn cũng sinh mã demo (createDirectWaybill).
     */
    private BigDecimal demoFee() {
        return new BigDecimal(env.getProperty("app.shipping.ghn.demo-fee","30000"));
    }
    private static String text(Object value) { return value==null?"":value.toString().trim(); }
    private String orSetting(Object value,String key) { return text(value).isBlank()?setting(key):text(value); }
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
            if (response.statusCode()!=200 || root.path("code").asInt()!=200) {
                // Giữ câu báo lỗi gốc của GHN (trước đây bị bỏ, chỉ còn câu chung) để Buyer / Seller và log biết lý do thật
                String reason=root.path("message").asText("").trim();
                log.warn("GHN {} {} rejected (HTTP {}, code {}): {}",method,path.split("[?]",2)[0],response.statusCode(),root.path("code").asText(),reason);
                throw unavailable(reason.isBlank()?"GHN rejected the request. Check the shop, delivery address and parcel information"
                        :"GHN rejected the request: "+reason);
            }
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
    static String exactName(String value) { return Normalizer.normalize(value,Normalizer.Form.NFC).trim().replaceAll("\\s+"," "); }
    // Strictest tier first. Stripping accents too early merges different wards ("Xã Thanh Sơn" / "Xã Thành Sơn"),
    // and GHN staging aliases real names onto test rows ("Hà Nội 02" has alias "Hà Nội").
    private JsonNode match(JsonNode rows,String field,String value,String level) {
        List<java.util.function.Function<String,String>> tiers=List.of(GhnService::exactName,v -> exactName(v).toLowerCase(Locale.ROOT),GhnService::normalize);
        for (var key:tiers) {
            String wanted=key.apply(value);
            var matches=new ArrayList<JsonNode>();
            for (JsonNode row:rows) if (key.apply(row.path(field).asText()).equals(wanted)) matches.add(row);
            // GHN lists a few names twice with different codes (e.g. wards in Huế); the dropdown cannot tell them apart either.
            if (!matches.isEmpty()) return matches.getFirst();
        }
        var aliased=new ArrayList<JsonNode>();
        for (JsonNode row:rows) for (JsonNode alias:row.path("NameExtension")) if (normalize(alias.asText()).equals(normalize(value))) { aliased.add(row); break; }
        if (aliased.size()!=1) throw new ApiException(HttpStatus.BAD_REQUEST,"GHN does not recognise "+level+" \""+value+"\". Select it again from the GHN address list");
        return aliased.getFirst();
    }
    private record Route(int district,String ward,String provinceName,String districtName,String wardName) {}
    private Route route(String city,String district,String ward) {
        JsonNode p=match(catalog("provinces",0),"ProvinceName",city,"province");
        JsonNode d=match(catalog("districts",p.path("ProvinceID").asInt()),"DistrictName",district,"district");
        JsonNode w=match(catalog("wards",d.path("DistrictID").asInt()),"WardName",ward,"ward");
        return new Route(d.path("DistrictID").asInt(),w.path("WardCode").asText(),p.path("ProvinceName").asText(),d.path("DistrictName").asText(),w.path("WardName").asText());
    }
    /**
     * Khai giá bắt buộc bằng giá trị hàng (BR-SHIP-02 v0.8). Trần chỉ áp khi cấu hình app.shipping.ghn.insurance-cap > 0
     * (đặt theo hợp đồng GHN thật); để trống = không giới hạn (quyết định 22/11/2026).
     */
    BigDecimal insuranceCap() {
        String raw=env.getProperty("app.shipping.ghn.insurance-cap","").trim();
        if (raw.isEmpty()) return null;
        BigDecimal cap=new BigDecimal(raw);
        return cap.signum()>0?cap:null;
    }
    BigDecimal insured(BigDecimal value) {
        BigDecimal cap=insuranceCap();
        return cap==null?value:value.min(cap);
    }
    // Never invent actual packed weight or dimensions for an unmeasured item.
    private static int measurement(Map<String,Object> row,String key) {
        if (row.get(key) instanceof Number n && n.intValue()>0) return n.intValue();
        throw new ApiException(HttpStatus.UNPROCESSABLE_CONTENT,
                "Sản phẩm chưa có đủ khối lượng đóng gói (g) và dài, rộng, cao (cm). Vui lòng liên hệ người bán cập nhật số đo thực tế trước khi đặt hàng.");
    }
    /** One GHN parcel per vault holding the selected lots; every parcel goes to the buyer's single delivery address. */
    private Map<String,Object> payload(Session session,Address address) {
        return payload(session.items(),address);
    }
    /**
     * Phí GHN cho một sản phẩm bán giá cố định (đặt mua trực tiếp), cùng cách tính với checkout nhưng không lưu
     * commerce.shipping_quote (bảng đó gắn với checkout_session). quantity đơn vị được cộng dồn khối lượng như nhiều món.
     */
    public BigDecimal quoteFee(long productId,String productName,BigDecimal unitPrice,int quantity,Address address,long inventoryId) {
        return quoteFee(List.of(new Line(productId,productName,unitPrice,quantity,inventoryId)),address);
    }
    /** Một dòng hàng của đơn Mua trên sàn (nhiều dòng khi đặt từ giỏ, cùng một Seller). */
    public record Line(long productId,String productName,BigDecimal unitPrice,int quantity,long inventoryId) {
        Map<String,Object> item() {
            return Map.of("product_id","PRD-"+productId,"product_name",productName,"unit_price",unitPrice.toPlainString(),
                    "quantity",quantity,"inventory_id",inventoryId);
        }
    }

    /** Phí GHN cho một đơn nhiều dòng hàng (giỏ Mua trên sàn, mục 4.1): các dòng cùng kho gộp một kiện. */
    public BigDecimal quoteFee(List<Line> lines,Address address) {
        if (!enabled()) {
            selectedStocks(lines.stream().map(Line::item).toList(),true);
            return demoFee();
        }
        BigDecimal total=BigDecimal.ZERO;
        for (JsonNode parcel:parcels(json.valueToTree(payload(lines.stream().map(Line::item).toList(),address)))) {
            JsonNode response=call("POST","/v2/shipping-order/fee",parcel.path("request"));
            if (!response.path("total").isNumber() || response.path("total").decimalValue().signum()<0) throw unavailable("GHN returned an invalid delivery fee");
            total=total.add(response.path("total").decimalValue());
        }
        return total;
    }
    private Map<String,Object> payload(List<Map<String,Object>> selected,Address address) {
        return payload(selected,address,true);
    }
    private Map<String,Object> payload(List<Map<String,Object>> selected,Address address,boolean requireFreeStock) {
        if (!enabled()) throw unavailable("GHN API credentials are not configured");
        var vaults=selectedStocks(selected,requireFreeStock);
        if (address.district().isBlank() || address.ward().isBlank()) throw new ApiException(HttpStatus.BAD_REQUEST,"Select district and ward for GHN delivery");
        Route to=route(address.city(),address.district(),address.ward());
        var parcels=new ArrayList<Map<String,Object>>();
        for (var vault:vaults.entrySet()) parcels.add(parcel(vault.getKey(),vault.getValue(),address,to));
        return Map.of("parcels",parcels,"shopId",setting("GHN_SHOP_ID"),"baseUrl",base());
    }
    /** The same physical eligibility checks apply to demo quotes and live carrier requests. */
    private TreeMap<Long,List<Map<String,Object>>> selectedStocks(List<Map<String,Object>> selected,boolean requireFreeStock) {
        var vaults=new TreeMap<Long,List<Map<String,Object>>>();
        for (var item:selected) {
            long product=com.nexus.backend.cart.service.CartService.parseId("PRD",item.get("product_id").toString());
            int quantity=item.get("quantity") instanceof Number n?n.intValue():1;
            if (quantity<=0) throw new ApiException(HttpStatus.BAD_REQUEST,"Số lượng vận chuyển phải lớn hơn 0.");
            Long inventory=item.get("inventory_id") instanceof Number n?n.longValue():null;
            var stocks=jdbc.queryForList("""
                select i.inventory_id,i.warehouse_id,p.product_name as catalog_product_name,c.category_name,
                    p.shipping_weight_grams,p.shipping_length_cm,p.shipping_width_cm,p.shipping_height_cm,
                    w.warehouse_name,w.warehouse_address,w.ghn_province,w.ghn_district,w.ghn_ward,w.contact_phone
                from catalog.inventory i join catalog.product p on p.product_id=i.product_id
                join catalog.category c on c.category_id=p.category_id
                join catalog.warehouse w on w.warehouse_id=i.warehouse_id
                where i.product_id=? and (not ? or i.total_quantity-i.reserved_quantity-i.unavailable_quantity>=?)
                  and (?::bigint is null or i.inventory_id=?) order by i.inventory_id limit 1
                """,product,requireFreeStock,quantity,inventory,inventory);
            if (stocks.isEmpty()) throw unavailable("\""+item.get("product_name")+"\" is not available for shipping");
            var stock=new HashMap<String,Object>(stocks.getFirst());
            String category=text(stock.get("category_name"));
            if (List.of("Mô hình xe","Xe sưu tầm","Xe sưu tập").contains(category)
                    && !text(stock.get("catalog_product_name")).toLowerCase(Locale.ROOT).matches(".*(mô hình|scale model|model car|model motorcycle|die.?cast|miniature).*"))
                throw new ApiException(HttpStatus.UNPROCESSABLE_CONTENT,"Danh mục Mô hình xe chỉ nhận xe thu nhỏ có ghi rõ tỉ lệ; không hỗ trợ mua hoặc vận chuyển xe thật.");
            int grams=measurement(stock,"shipping_weight_grams");
            int length=measurement(stock,"shipping_length_cm");
            int width=measurement(stock,"shipping_width_cm");
            int height=measurement(stock,"shipping_height_cm");
            validateParcel((long)grams*quantity,length,width,(long)height*quantity);
            stock.put("product",product); stock.put("product_name",item.get("product_name")); stock.put("unit_price",item.get("unit_price"));
            for (int i=0;i<quantity;i++)
                vaults.computeIfAbsent(((Number)stock.get("warehouse_id")).longValue(),k -> new ArrayList<>()).add(stock);
        }
        if (vaults.isEmpty()) throw unavailable("Checkout has no items to ship");
        for (var stocks:vaults.values()) {
            long grams=0,height=0;
            int length=0,width=0;
            for (var stock:stocks) {
                grams+=measurement(stock,"shipping_weight_grams");
                length=Math.max(length,measurement(stock,"shipping_length_cm"));
                width=Math.max(width,measurement(stock,"shipping_width_cm"));
                height+=measurement(stock,"shipping_height_cm");
            }
            validateParcel(grams,length,width,height);
        }
        return vaults;
    }
    private static void validateParcel(long grams,int length,int width,long height) {
        if (grams>50000 || length>200 || width>200 || height>200)
            throw new ApiException(HttpStatus.UNPROCESSABLE_CONTENT,
                    "Kiện hàng vượt giới hạn vận chuyển: tối đa 50.000 g (50 kg) và 200 cm mỗi chiều sau đóng gói. Vui lòng giảm số lượng hoặc liên hệ người bán; hệ thống không hỗ trợ vận chuyển xe thật.");
    }
    private Map<String,Object> parcel(long warehouse,List<Map<String,Object>> stocks,Address address,Route to) {
        var pickup=stocks.getFirst();
        String vault=text(pickup.get("warehouse_name"));
        var items=new ArrayList<Map<String,Object>>();
        var inventory=new TreeMap<String,Long>();
        int weight=0,length=0,width=0,height=0;
        BigDecimal value=BigDecimal.ZERO;
        for (var stock:stocks) {
            long product=(Long)stock.get("product");
            int g=measurement(stock,"shipping_weight_grams"),l=measurement(stock,"shipping_length_cm"),
                w=measurement(stock,"shipping_width_cm"),h=measurement(stock,"shipping_height_cm");
            weight=Math.addExact(weight,g); length=Math.max(length,l); width=Math.max(width,w); height=Math.addExact(height,h);
            BigDecimal price=new BigDecimal(stock.get("unit_price").toString()).setScale(0,RoundingMode.HALF_UP);
            value=value.add(price);
            inventory.put(Long.toString(product),((Number)stock.get("inventory_id")).longValue());
            items.add(Map.of("name",stock.get("product_name"),"code","PRD-"+product,"quantity",1,"price",price.longValueExact(),"weight",g,"length",l,"width",w,"height",h));
        }
        validateParcel(weight,length,width,height);
        String pickProvince=orSetting(pickup.get("ghn_province"),"GHN_PICK_PROVINCE"),pickDistrict=orSetting(pickup.get("ghn_district"),"GHN_PICK_DISTRICT"),
            pickWard=orSetting(pickup.get("ghn_ward"),"GHN_PICK_WARD");
        String pickPhone=orSetting(pickup.get("contact_phone"),"GHN_PICK_PHONE"),pickAddress=orSetting(pickup.get("warehouse_address"),"GHN_PICK_ADDRESS");
        if (pickProvince.isBlank() || pickDistrict.isBlank() || pickWard.isBlank() || pickPhone.isBlank() || pickAddress.isBlank())
            throw unavailable(vault+" has no GHN pickup address configured");
        Route from=route(pickProvince,pickDistrict,pickWard);
        var order=new TreeMap<String,Object>();
        order.put("from_name",vault.isBlank()?setting("GHN_PICK_NAME"):vault); order.put("from_phone",pickPhone); order.put("from_address",pickAddress);
        order.put("from_district_id",from.district()); order.put("from_ward_code",from.ward());
        order.put("from_province_name",from.provinceName()); order.put("from_district_name",from.districtName()); order.put("from_ward_name",from.wardName());
        order.put("to_name",address.name()); order.put("to_phone",address.phone()); order.put("to_address",address.street());
        order.put("to_district_id",to.district()); order.put("to_ward_code",to.ward());
        order.put("to_province_name",to.provinceName()); order.put("to_district_name",to.districtName()); order.put("to_ward_name",to.wardName());
        order.put("is_new_from_address",false); order.put("is_new_to_address",false);
        order.put("insurance_value",insured(value).setScale(0,java.math.RoundingMode.HALF_UP).longValueExact()); order.put("cod_amount",0); order.put("payment_type_id",1);
        order.put("required_note","CHOXEMHANGKHONGTHU");
        // Dịch vụ theo tuyến và cân nặng thật của kiện (trước đây chọn hàng nặng khi kiện có từ 2 món nên GHN từ chối đơn số lượng 2)
        JsonNode service=serviceFor(availableServices(from.district(),to.district()),weight);
        order.put("service_id",service.path("service_id").asInt()); order.put("service_type_id",service.path("service_type_id").asInt());
        order.put("weight",weight); order.put("length",length); order.put("width",width); order.put("height",height); order.put("items",items);
        return Map.of("warehouseId",warehouse,"warehouseName",vault,"inventory",inventory,"request",order);
    }
    private JsonNode availableServices(int fromDistrict,int toDistrict) {
        long shop;
        try { shop=Long.parseLong(setting("GHN_SHOP_ID").trim()); }
        catch (NumberFormatException e) { throw unavailable("GHN shop id is not a number. Check GHN_SHOP_ID"); }
        return call("POST","/v2/shipping-order/available-services",Map.of("shop_id",shop,"from_district",fromDistrict,"to_district",toDistrict));
    }
    /**
     * Chọn dịch vụ GHN cho kiện: tuyến không có dịch vụ nào → 422 (GHN chưa giao tới khu vực, Buyer đổi địa chỉ);
     * kiện dưới 20 kg ưu tiên hàng nhẹ, từ 20 kg ưu tiên hàng nặng; tuyến chỉ có một loại thì dùng loại đó.
     */
    static JsonNode serviceFor(JsonNode services,int weightGrams) {
        var list=new ArrayList<JsonNode>();
        if (services!=null && services.isArray()) for (JsonNode s:services) if (s.path("service_id").asInt()>0) list.add(s);
        if (list.isEmpty()) throw new ApiException(HttpStatus.UNPROCESSABLE_CONTENT,
                "GHN does not deliver to this area yet. Choose another delivery address");
        int preferred=weightGrams>=HEAVY_FROM_GRAMS?SERVICE_HEAVY:SERVICE_LIGHT;
        return list.stream().filter(s -> s.path("service_type_id").asInt()==preferred).findFirst().orElse(list.getFirst());
    }
    // Quotes stored before multi-vault shipping hold a single parcel at the payload root.
    private JsonNode parcels(JsonNode payload) {
        return payload.has("parcels")?payload.path("parcels"):json.createArrayNode().add(payload);
    }
    public Shipping quote(Session session,Address address) {
        var payload=payload(session,address);
        var fees=new ArrayList<BigDecimal>();
        var parcels=new ArrayList<Parcel>();
        BigDecimal total=BigDecimal.ZERO;
        boolean capped=false;
        for (JsonNode parcel:parcels(json.valueToTree(payload))) {
            JsonNode request=parcel.path("request");
            JsonNode response=call("POST","/v2/shipping-order/fee",request);
            if (!response.path("total").isNumber() || response.path("total").decimalValue().signum()<0) throw unavailable("GHN returned an invalid delivery fee");
            BigDecimal fee=response.path("total").decimalValue();
            fees.add(fee); parcels.add(new Parcel(parcel.path("warehouseName").asText(),fee)); total=total.add(fee);
            long value=0; for (JsonNode item:request.path("items")) value+=item.path("price").asLong();
            capped|=value>request.path("insurance_value").asLong();
        }
        jdbc.update("""
            insert into commerce.shipping_quote(checkout_id,address,fee,payload,parcel_fees,expires_at) values (?,?::jsonb,?,?::jsonb,?::jsonb,?)
            on conflict(checkout_id) do update set address=excluded.address,fee=excluded.fee,payload=excluded.payload,parcel_fees=excluded.parcel_fees,expires_at=excluded.expires_at
            """,session.id(),json.writeValueAsString(address),total,json.writeValueAsString(payload),json.writeValueAsString(fees),OffsetDateTime.now().plusMinutes(5));
        String days=(parcels.size()>1?parcels.size()+" parcels from different vaults, all delivered to this address. ":"")
            +(capped?"Each parcel insured up to "+String.format("%,d",insuranceCap().longValue())+" VND (GHN limit)":"Shipping and insurance included")+"; quote valid for 5 minutes";
        return new Shipping("ghn","GHN",days,total,true,parcels);
    }
    public Shipping validatedQuote(Session session,Address address) {
        String payload=json.writeValueAsString(payload(session,address));
        var fees=jdbc.query("select fee from commerce.shipping_quote where checkout_id=? and expires_at>now() and address=?::jsonb and payload=?::jsonb",
            (r,n)->r.getBigDecimal(1),session.id(),json.writeValueAsString(address),payload);
        if (fees.isEmpty()) throw new ApiException(HttpStatus.CONFLICT,"Get a fresh GHN delivery quote for this address before paying");
        return new Shipping("ghn","GHN","GHN delivery",fees.getFirst());
    }
    /** Queues one GHN shipment per parcel of the paid checkout. Safe to call again for the same order. */
    public void queue(long order,UUID checkout) {
        var quotes=jdbc.queryForList("select fee,payload::text as payload,parcel_fees::text as parcel_fees from commerce.shipping_quote where checkout_id=? and payload->>'shopId' is not null",checkout);
        if (quotes.isEmpty()) return;
        var quote=quotes.getFirst();
        JsonNode payload=json.readTree(quote.get("payload").toString());
        JsonNode fees=quote.get("parcel_fees")==null?null:json.readTree(quote.get("parcel_fees").toString());
        JsonNode parcels=parcels(payload);
        for (int i=0;i<parcels.size();i++) {
            JsonNode parcel=parcels.get(i);
            long warehouse=parcel.path("warehouseId").asLong();
            BigDecimal fee=fees!=null && fees.has(i)?fees.get(i).decimalValue():(BigDecimal)quote.get("fee");
            String code="NEXUS-"+checkout+(parcels.size()>1?"-"+(i+1):"");
            ObjectNode dispatch=json.createObjectNode();
            dispatch.put("shopId",payload.path("shopId").asText()); dispatch.put("baseUrl",payload.path("baseUrl").asText());
            dispatch.put("warehouseId",warehouse); dispatch.set("request",parcel.path("request"));
            jdbc.update("insert into logistics.ghn_dispatch(order_id,client_order_code,payload) values (?,?,?::jsonb) on conflict(client_order_code) do nothing",
                order,code,json.writeValueAsString(dispatch));
            jdbc.update("""
                insert into logistics.shipment(order_id,warehouse_id,carrier_name,shipping_fee,weight,cod_amount,status)
                select ?,?,'GHN',?,?::numeric/1000,0,'PENDING'
                where not exists(select 1 from logistics.shipment s where s.order_id=? and s.warehouse_id=? and s.carrier_name='GHN')
                """,order,warehouse,fee,parcel.path("request").path("weight").asInt(),order,warehouse);
        }
    }
    /** Vận đơn của đơn Mua trên sàn do Seller tạo (đặc tả v0.8 mục 4.2 D06, quyết định 3A). demo = mã sinh khi chưa cấu hình GHN. */
    public record Waybill(String trackingCode,boolean demo) {}

    /**
     * Tạo vận đơn GHN cho đơn Mua trên sàn. Khai giá = giá trị hàng của đơn (BR-SHIP-02, trần theo app.shipping.ghn.insurance-cap).
     * COD: GHN thu tổng tiền đơn (hàng + phí ship do Buyer trả). Mã khách hàng DS-{orderId} để gọi lại không tạo trùng.
     * Chưa cấu hình GHN (môi trường demo/test) thì sinh mã demo, không gọi ra ngoài.
     */
    public Waybill createDirectWaybill(long orderId,Address address,long productId,String productName,BigDecimal unitPrice,
                                       int quantity,long inventoryId,BigDecimal codAmount) {
        return createDirectWaybill(orderId,address,List.of(new Line(productId,productName,unitPrice,quantity,inventoryId)),codAmount);
    }

    /** Vận đơn cho đơn một kho (giữ cho nơi gọi cũ); đơn nhiều kho dùng {@link #createDirectWaybills}. */
    public Waybill createDirectWaybill(long orderId,Address address,List<Line> lines,BigDecimal codAmount) {
        var parcels=createDirectWaybills(orderId,address,lines,codAmount);
        if (parcels.size()!=1) throw unavailable("A direct order ships from exactly one warehouse");
        return new Waybill(parcels.getFirst().trackingCode(),parcels.getFirst().demo());
    }

    /** Một vận đơn của một kho: mã GHN, tiền COD GHN thu ở kiện này, phí GHN báo khi tạo (null nếu không có). */
    public record ParcelWaybill(long warehouseId,String trackingCode,boolean demo,BigDecimal codAmount,BigDecimal fee) {}

    /**
     * Vận đơn cho đơn Mua trên sàn, mỗi kho một vận đơn (đơn cùng Seller có thể lấy hàng ở nhiều kho; báo phí cũng tách kiện theo kho).
     * Mã khách hàng: DS-{orderId} khi đơn một kho (như trước), DS-{orderId}-W{warehouseId} khi nhiều kho, nên gọi lại sau lỗi giữa chừng
     * không tạo trùng: kiện đã tạo được tra lại theo mã khách hàng. COD chia theo giá trị hàng từng kiện, kiện cuối nhận phần lẻ
     * để tổng đúng bằng số tiền COD của đơn.
     */
    public List<ParcelWaybill> createDirectWaybills(long orderId,Address address,List<Line> lines,BigDecimal codAmount) {
        var items=lines.stream().map(Line::item).toList();
        BigDecimal cod=codAmount==null?BigDecimal.ZERO:codAmount.setScale(0,RoundingMode.HALF_UP);
        if (!enabled()) {
            var vaults=selectedStocks(items,false);
            var values=new ArrayList<BigDecimal>();
            for (var stocks:vaults.values()) values.add(stocks.stream().map(st -> new BigDecimal(st.get("unit_price").toString())).reduce(BigDecimal.ZERO,BigDecimal::add));
            var cods=splitCod(cod,values);
            var out=new ArrayList<ParcelWaybill>();
            int k=0;
            String stamp=Long.toString(System.currentTimeMillis()%1_000_000,36).toUpperCase();
            for (long warehouse:vaults.keySet()) {
                String code="GHNDEMO-"+orderId+(vaults.size()>1?"-W"+warehouse:"")+"-"+stamp;
                out.add(new ParcelWaybill(warehouse,code,true,cods.get(k++),null));
            }
            return out;
        }
        JsonNode parcels=parcels(json.valueToTree(payload(items,address,false)));
        var values=new ArrayList<BigDecimal>();
        for (JsonNode parcel:parcels) {
            BigDecimal v=BigDecimal.ZERO;
            for (JsonNode item:parcel.path("request").path("items")) v=v.add(item.path("price").decimalValue().multiply(BigDecimal.valueOf(item.path("quantity").asLong(1))));
            values.add(v);
        }
        var cods=splitCod(cod,values);
        var out=new ArrayList<ParcelWaybill>();
        for (int k=0;k<parcels.size();k++) {
            JsonNode parcel=parcels.get(k);
            long warehouse=parcel.path("warehouseId").asLong();
            String clientCode="DS-"+orderId+(parcels.size()>1?"-W"+warehouse:"");
            var request=(ObjectNode)parcel.path("request");
            request.put("client_order_code",clientCode);
            request.put("cod_amount",cods.get(k).longValueExact());
            JsonNode response;
            try {
                response=call("POST","/v2/shipping-order/create",request);
            } catch (ApiException e) {
                // Lần gọi trước có thể đã tạo xong ở GHN: hỏi lại theo mã khách hàng thay vì tạo vận đơn thứ hai.
                // Không tìm thấy thì báo lỗi gốc của lần tạo (trước đây lỗi tra cứu đè mất lý do GHN từ chối)
                try {
                    response=call("GET","/v2/shipping-order/detail-by-client-code?client_order_code="+VnpayGateway.encode(clientCode),null);
                } catch (ApiException lookup) {
                    throw e;
                }
            }
            String tracking=response.path("order_code").asText("");
            if (tracking.isBlank()) throw unavailable("GHN did not return a tracking code; try again later");
            BigDecimal fee=response.path("total_fee").isNumber()?response.path("total_fee").decimalValue():null;
            out.add(new ParcelWaybill(warehouse,tracking,false,cods.get(k),fee));
        }
        return out;
    }

    /**
     * Vận đơn trả hàng ký gửi từ kho Luna Cyana về Seller (không thu COD). Mã khách hàng CR-{returnId} để gọi lại sau lỗi không
     * tạo vận đơn thứ hai. Chưa cấu hình GHN (demo/test) thì sinh mã demo GHNDEMO-RT-..., không gọi ra ngoài.
     */
    public Waybill createReturnWaybill(long returnId,Address address,Line line) {
        if (!enabled()) {
            return new Waybill("GHNDEMO-RT-"+returnId+"-"+Long.toString(System.currentTimeMillis()%1_000_000,36).toUpperCase(),true);
        }
        JsonNode parcels=parcels(json.valueToTree(payload(List.of(line.item()),address,false)));
        if (parcels.isEmpty()) throw unavailable("The returned item is not available for shipping");
        String clientCode="CR-"+returnId;
        var request=(ObjectNode)parcels.get(0).path("request");
        request.put("client_order_code",clientCode);
        request.put("cod_amount",0);
        JsonNode response;
        try {
            response=call("POST","/v2/shipping-order/create",request);
        } catch (ApiException e) {
            try {
                response=call("GET","/v2/shipping-order/detail-by-client-code?client_order_code="+VnpayGateway.encode(clientCode),null);
            } catch (ApiException lookup) {
                throw e;
            }
        }
        String tracking=response.path("order_code").asText("");
        if (tracking.isBlank()) throw unavailable("GHN did not return a tracking code; try again later");
        return new Waybill(tracking,false);
    }

    /** Chia tiền COD theo tỷ lệ giá trị hàng từng kiện (làm tròn đồng), kiện cuối nhận phần còn lại. */
    static List<BigDecimal> splitCod(BigDecimal cod,List<BigDecimal> values) {
        var out=new ArrayList<BigDecimal>();
        BigDecimal total=values.stream().reduce(BigDecimal.ZERO,BigDecimal::add);
        BigDecimal given=BigDecimal.ZERO;
        for (int k=0;k<values.size();k++) {
            BigDecimal part;
            if (k==values.size()-1) part=cod.subtract(given);
            else if (total.signum()==0) part=k==0?cod:BigDecimal.ZERO;
            else part=cod.multiply(values.get(k)).divide(total,0,RoundingMode.DOWN);
            out.add(part.max(BigDecimal.ZERO));
            given=given.add(part);
        }
        return out;
    }

    /** Huỷ vận đơn GHN chưa lấy hàng (Seller/Buyer huỷ đơn trước khi GHN nhận hàng). Mã demo thì không gọi GHN. */
    public void cancelWaybill(String trackingCode) {
        if (trackingCode==null || trackingCode.startsWith("GHNDEMO-") || !enabled()) return;
        call("POST","/v2/switch-status/cancel",Map.of("order_codes",List.of(trackingCode)));
    }

    public List<Map<String,Object>> status(long order) {
        return jdbc.queryForList("""
            select d.status,d.tracking_number,d.last_error,w.warehouse_name from logistics.ghn_dispatch d
            left join catalog.warehouse w on w.warehouse_id=(d.payload->>'warehouseId')::bigint
            where d.order_id=? order by d.client_order_code
            """,order);
    }
    @Scheduled(fixedDelay=30000,initialDelay=20000)
    public void dispatch() {
        if (!enabled()) return;
        var jobs=jdbc.queryForList("""
            update logistics.ghn_dispatch set status='SENDING',attempts=attempts+1,next_attempt_at=now()+interval '2 minutes'
            where client_order_code in (select d.client_order_code from logistics.ghn_dispatch d join commerce.orders o on o.order_id=d.order_id
              where d.status in ('QUEUED','SENDING','UNKNOWN') and d.next_attempt_at<=now() and o.order_status='PAID'
              order by d.order_id,d.client_order_code limit 10 for update of d skip locked)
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
                    var request=(ObjectNode)payload.path("request");
                    request.put("client_order_code",partner);
                    response=call("POST","/v2/shipping-order/create",request);
                } else response=call("GET","/v2/shipping-order/detail-by-client-code?client_order_code="+VnpayGateway.encode(partner),null);
                String tracking=response.path("order_code").asText("");
                if (tracking.isBlank()) throw unavailable("Shipment needs reconciliation with GHN before retrying");
                jdbc.update("update logistics.ghn_dispatch set status='CREATED',tracking_number=?,last_error=null where client_order_code=?",tracking,partner);
                jdbc.update("update logistics.shipment set tracking_number=?,status='CREATED',updated_at=now() where order_id=? and warehouse_id=? and carrier_name='GHN'",
                    tracking,order,payload.path("warehouseId").asLong());
            } catch (Exception e) {
                log.warn("GHN dispatch {} will retry: {}",partner,e.getMessage());
                jdbc.update("update logistics.ghn_dispatch set status='UNKNOWN',last_error=?,next_attempt_at=now()+interval '5 minutes' where client_order_code=?",
                    "Awaiting GHN confirmation. Do not create another shipment; contact support if this persists.",partner);
            }
        }
    }
}
