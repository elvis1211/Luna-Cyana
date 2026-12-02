package com.nexus.backend.staffops;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.nexus.backend.common.security.AuthCookieFactory;
import com.nexus.backend.common.security.JwtService;
import com.nexus.backend.staffops.warehouse.WarehouseLayout;
import jakarta.servlet.Filter;
import jakarta.servlet.http.Cookie;
import java.math.BigDecimal;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.context.WebApplicationContext;

/** Sơ đồ kho: bố cục mặc định, gợi ý ô theo cân nặng (đồ nặng dưới, đồ nhẹ trên), chặn quá tải, ô tự trống khi kiện rời kho */
@SpringBootTest(properties = {
        "app.ops.generator.enabled=false",
        "app.task.lease-check-interval-ms=3600000"})
@Transactional
class WarehouseMapIntegrationTest {

    @Autowired JdbcTemplate jdbc;
    @Autowired WebApplicationContext context;
    @Autowired @Qualifier("springSecurityFilterChain") Filter security;
    @Autowired JwtService jwt;
    MockMvc mvc;
    long warehouse;
    long keeper;
    Cookie ops;

    @BeforeEach
    void setUp() {
        mvc = MockMvcBuilders.webAppContextSetup(context).addFilters(security).build();
        warehouse = jdbc.queryForObject("insert into catalog.warehouse (warehouse_name, warehouse_address) values ('QA map', 'QA') returning warehouse_id", Long.class);
        keeper = user("STAFF");
        jdbc.update("insert into identity.staff_group_member (user_id, group_code) values (?, 'OPERATIONS')", keeper);
        List<String> perms = jdbc.queryForList("""
                select p.code from identity.group_permission gp join identity.permission p on p.permission_id = gp.permission_id
                where gp.group_code = 'OPERATIONS'""", String.class);
        ops = new Cookie(AuthCookieFactory.ACCESS_COOKIE, jwt.createAccessToken(keeper, List.of("STAFF"), perms));
    }

    private long user(String role) {
        String name = "zq-map-" + UUID.randomUUID().toString().substring(0, 12);
        long id = jdbc.queryForObject("insert into identity.users (user_name, password, user_mail, is_verified) values (?, 'x', ?, true) returning user_id",
                Long.class, name, name + "@example.test");
        jdbc.update("insert into identity.role_user (role_id, user_id) select role_id, ? from identity.role where role_name = ?", id, role);
        return id;
    }

    /** Kiện ký gửi đã nhận vào kho QA, cân nặng kg */
    private long receivedParcel(String kg) {
        long seller = user("SELLER");
        long product = jdbc.queryForObject("""
                insert into catalog.product (category_id, product_name, price, status, review_status, sales_channel)
                values ((select min(category_id) from catalog.category), 'QA map lot', 1000000, 'ACTIVE', 'APPROVED', 'CONSIGNMENT') returning product_id""",
                Long.class);
        long cid = jdbc.queryForObject("insert into ops.consignment (product_id, seller_id, service_type, status) values (?, ?, 'PREMIUM', 'RECEIVED') returning consignment_id",
                Long.class, product, seller);
        return jdbc.queryForObject("""
                insert into ops.inbound_order (consignment_id, warehouse_id, status, seal_code, measured_weight_kg, received_at)
                values (?, ?, 'RECEIVED', 'SL-QA', ?, now()) returning inbound_id""", Long.class, cid, warehouse, new BigDecimal(kg));
    }

    private String assign(long inbound, String slot) {
        return "{\"inbound_id\":\"INB-" + inbound + "\",\"slot_code\":\"" + slot + "\"}";
    }

    @Test
    @DisplayName("Mở sơ đồ lần đầu tạo bố cục mặc định; kiện nhẹ gợi ý tầng cao, kiện nặng gợi ý tầng thấp")
    void layoutAndSuggestions() throws Exception {
        long light = receivedParcel("1.5");
        long medium = receivedParcel("12");
        long heavy = receivedParcel("35");
        int total = WarehouseLayout.ZONES.size() * WarehouseLayout.RACKS_PER_ZONE * WarehouseLayout.LEVEL_MAX_WEIGHT_KG.size()
                * WarehouseLayout.POSITIONS_PER_LEVEL + WarehouseLayout.FLOOR_SLOTS;
        mvc.perform(get("/api/v1/staff/warehouse/map").param("warehouse_id", String.valueOf(warehouse)).cookie(ops))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.stats.total").value(total))
                .andExpect(jsonPath("$.stats.unplaced").value(3))
                .andExpect(jsonPath("$.unplaced[?(@.inbound_id == 'INB-%03d')].suggested_slot".formatted(light)).value("A-01-T4-1"))
                .andExpect(jsonPath("$.unplaced[?(@.inbound_id == 'INB-%03d')].suggested_slot".formatted(medium)).value("A-01-T2-1"))
                .andExpect(jsonPath("$.unplaced[?(@.inbound_id == 'INB-%03d')].suggested_slot".formatted(heavy)).value("A-01-T1-1"));
    }

    @Test
    @DisplayName("Kiện nặng hơn sức chịu tải của ô bị từ chối; xếp đúng tầng thì ghi ô, vị trí và audit; chuyển ô thì ô cũ trống")
    void assignRespectsWeightLimit() throws Exception {
        long medium = receivedParcel("12");
        mvc.perform(post("/api/v1/staff/warehouse/map/assign").cookie(ops).contentType(MediaType.APPLICATION_JSON).content(assign(medium, "B-02-T4-1")))
                .andExpect(status().isBadRequest());
        mvc.perform(post("/api/v1/staff/warehouse/map/assign").cookie(ops).contentType(MediaType.APPLICATION_JSON).content(assign(medium, "b-02-t2-1")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.stats.used").value(1))
                .andExpect(jsonPath("$.slots[?(@.slot_code == 'B-02-T2-1')].item.weight_kg").value(12.0));
        assertEquals("B-02-T2-1", jdbc.queryForObject("select location_id from ops.inbound_order where inbound_id = ?", String.class, medium));
        mvc.perform(post("/api/v1/staff/warehouse/map/assign").cookie(ops).contentType(MediaType.APPLICATION_JSON).content(assign(medium, "C-01-T1-2")))
                .andExpect(status().isOk());
        assertEquals(0, jdbc.queryForObject("""
                select count(*) from ops.warehouse_slot_item si join ops.warehouse_slot s on s.slot_id = si.slot_id
                where s.warehouse_id = ? and s.slot_code = 'B-02-T2-1'""", Integer.class, warehouse));
        assertEquals(2, jdbc.queryForObject("select count(*) from audit.audit_log where action = 'WAREHOUSE_SLOT_ASSIGNED' and target_id = ?",
                Integer.class, "INB-" + String.format("%03d", medium)));
    }

    @Test
    @DisplayName("Ô đang có kiện thì không xếp kiện khác; kiện trả về Seller thì ô tự trống")
    void occupiedUntilParcelLeaves() throws Exception {
        long first = receivedParcel("2");
        long second = receivedParcel("2");
        mvc.perform(post("/api/v1/staff/warehouse/map/assign").cookie(ops).contentType(MediaType.APPLICATION_JSON).content(assign(first, "A-01-T4-1")))
                .andExpect(status().isOk());
        mvc.perform(post("/api/v1/staff/warehouse/map/assign").cookie(ops).contentType(MediaType.APPLICATION_JSON).content(assign(second, "A-01-T4-1")))
                .andExpect(status().isConflict());
        long cid = jdbc.queryForObject("select consignment_id from ops.inbound_order where inbound_id = ?", Long.class, first);
        jdbc.update("""
                insert into ops.consignment_return (consignment_id, reason, shipping_paid_by, status, handed_over_at)
                values (?, 'CLOSED', 'SELLER', 'HANDED_OVER', now())""", cid);
        mvc.perform(post("/api/v1/staff/warehouse/map/assign").cookie(ops).contentType(MediaType.APPLICATION_JSON).content(assign(second, "A-01-T4-1")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.slots[?(@.slot_code == 'A-01-T4-1')].item.inbound_id").value("INB-%03d".formatted(second)));
        mvc.perform(post("/api/v1/staff/warehouse/map/assign").cookie(ops).contentType(MediaType.APPLICATION_JSON).content(assign(first, "A-01-T4-2")))
                .andExpect(status().isConflict());
    }

    @Test
    @DisplayName("Kiện nặng hơn tầng 1 của kệ được gợi ý vào ô pallet khu sàn; kệ không nhận được kiện đó")
    void overweightGoesToFloorZone() throws Exception {
        long bulky = receivedParcel("80");
        mvc.perform(get("/api/v1/staff/warehouse/map").param("warehouse_id", String.valueOf(warehouse)).cookie(ops))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.floor.max_weight_kg").value(500.0))
                .andExpect(jsonPath("$.unplaced[0].suggested_slot").value(WarehouseLayout.floorCode(1)))
                .andExpect(jsonPath("$.slots[?(@.slot_code == 'PL-01')].kind").value("FLOOR"));
        mvc.perform(post("/api/v1/staff/warehouse/map/assign").cookie(ops).contentType(MediaType.APPLICATION_JSON).content(assign(bulky, "A-01-T1-1")))
                .andExpect(status().isBadRequest());
        mvc.perform(post("/api/v1/staff/warehouse/map/assign").cookie(ops).contentType(MediaType.APPLICATION_JSON).content(assign(bulky, "PL-02")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.slots[?(@.slot_code == 'PL-02')].item.overweight").value(false));
    }

    @Test
    @DisplayName("Kho hết ô vừa với kiện: không gợi ý ô, liệt kê kho khác còn chỗ; kiện quá khổ mọi kho thì danh sách rỗng")
    void fullWarehouseSuggestsOtherWarehouses() throws Exception {
        long other = jdbc.queryForObject("insert into catalog.warehouse (warehouse_name, warehouse_address) values ('QA map 2', 'QA') returning warehouse_id", Long.class);
        long medium = receivedParcel("12");
        long huge = receivedParcel("650");
        // Mở sơ đồ để tạo bố cục, rồi giả lập kho QA hết chỗ cho kiện 12 kg: mọi ô chỉ còn chịu 1 kg
        mvc.perform(get("/api/v1/staff/warehouse/map").param("warehouse_id", String.valueOf(warehouse)).cookie(ops)).andExpect(status().isOk());
        jdbc.update("update ops.warehouse_slot set max_weight_kg = 1 where warehouse_id = ?", warehouse);
        mvc.perform(get("/api/v1/staff/warehouse/map").param("warehouse_id", String.valueOf(warehouse)).cookie(ops))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.unplaced[?(@.inbound_id == 'INB-%03d')].suggested_slot".formatted(medium)).value(org.hamcrest.Matchers.contains(org.hamcrest.Matchers.nullValue())))
                .andExpect(jsonPath("$.unplaced[?(@.inbound_id == 'INB-%03d')].other_warehouses[?(@.warehouse_id == %d)].name".formatted(medium, other))
                        .value("QA map 2"))
                .andExpect(jsonPath("$.unplaced[?(@.inbound_id == 'INB-%03d')].other_warehouses".formatted(huge)).value(org.hamcrest.Matchers.contains(org.hamcrest.Matchers.empty())));
    }

    @Test
    @DisplayName("Một pallet chất nhiều kiện tới giới hạn tổng tải và số kiện; gợi ý gom vào pallet đã có hàng")
    void palletHoldsSeveralParcels() throws Exception {
        long a = receivedParcel("200");
        long b = receivedParcel("150");
        long c = receivedParcel("180");
        long d = receivedParcel("60");
        mvc.perform(post("/api/v1/staff/warehouse/map/assign").cookie(ops).contentType(MediaType.APPLICATION_JSON).content(assign(a, "PL-03")))
                .andExpect(status().isOk());
        // Pallet PL-03 đã có 200 kg: kiện 150 kg được gợi ý gom vào đó thay vì mở pallet trống PL-01
        mvc.perform(get("/api/v1/staff/warehouse/map").param("warehouse_id", String.valueOf(warehouse)).cookie(ops))
                .andExpect(jsonPath("$.unplaced[?(@.inbound_id == 'INB-%03d')].suggested_slot".formatted(b)).value("PL-03"));
        mvc.perform(post("/api/v1/staff/warehouse/map/assign").cookie(ops).contentType(MediaType.APPLICATION_JSON).content(assign(b, "PL-03")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.slots[?(@.slot_code == 'PL-03')].load_kg").value(350.0))
                .andExpect(jsonPath("$.slots[?(@.slot_code == 'PL-03')].items.length()").value(2));
        // 350 + 180 > 500 kg: từ chối; kiện 60 kg thì vẫn chất thêm được
        mvc.perform(post("/api/v1/staff/warehouse/map/assign").cookie(ops).contentType(MediaType.APPLICATION_JSON).content(assign(c, "PL-03")))
                .andExpect(status().isBadRequest());
        mvc.perform(post("/api/v1/staff/warehouse/map/assign").cookie(ops).contentType(MediaType.APPLICATION_JSON).content(assign(d, "PL-03")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.stats.used").value(1));
        // Đủ số kiện tối đa: kiện nhẹ cũng không chất thêm được
        jdbc.update("update ops.warehouse_slot set max_items = 3 where warehouse_id = ? and slot_code = 'PL-03'", warehouse);
        long e = receivedParcel("1");
        mvc.perform(post("/api/v1/staff/warehouse/map/assign").cookie(ops).contentType(MediaType.APPLICATION_JSON).content(assign(e, "PL-03")))
                .andExpect(status().isConflict());
    }
}
