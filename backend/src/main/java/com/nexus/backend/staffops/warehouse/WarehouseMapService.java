package com.nexus.backend.staffops.warehouse;

import static com.nexus.backend.staffops.common.Ops.map;

import com.nexus.backend.audit.service.AuditService;
import com.nexus.backend.staffops.common.Ops;
import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Sơ đồ kho (dãy > kệ > tầng > ô, cộng khu sàn / pallet) cho nhóm OPERATIONS. Quy tắc xếp: đồ nặng để dưới, đồ nhẹ để trên.
 * Mỗi ô có sức chịu tải và số kiện tối đa: ô kệ 1 kiện, ô pallet nhiều kiện miễn tổng cân nặng không quá sức chịu tải.
 * Hệ thống gợi ý ô vừa nhất (sức chịu tải nhỏ nhất mà vẫn đủ) nên đồ nhẹ được đưa lên tầng cao, chừa tầng thấp cho đồ nặng;
 * với pallet, ưu tiên pallet đã có hàng mà còn đủ tải để gom hàng. Từ chối xếp nếu ô không còn đủ tải hoặc đủ chỗ.
 * Hàng nằm trong kho = kiện ký gửi đã nhận (RECEIVED) chưa trả về Seller và chưa bàn giao GHN cho người mua.
 */
@Service
public class WarehouseMapService {

    public static final String SLOT_ASSIGNED = "WAREHOUSE_SLOT_ASSIGNED";

    /** Số ô gợi ý thêm ngoài ô vừa nhất ở màn nhận kiện */
    private static final int RECEIVE_SUGGESTIONS = 4;

    private final JdbcTemplate jdbc;
    private final AuditService audit;

    public WarehouseMapService(com.nexus.backend.staffops.common.OpsJdbc opsJdbc, AuditService audit) {
        this.jdbc = opsJdbc.template();
        this.audit = audit;
    }

    /**
     * Kiện i (bảng ops.inbound_order) còn nằm trong kho: đã nhận, chưa giao GHN trả về Seller (đã bàn giao, GHN đã giao hay
     * Seller đã nhận đều là đã rời kho) và chưa bàn giao GHN cho người mua. Dùng chung cho sơ đồ kho và danh sách hiện vật,
     * nên tên bảng tạm bên trong đặt tiền tố stk_ để không trùng tên với truy vấn bên ngoài.
     */
    static String inStock(String i) {
        return """
                (%1$s.status = 'RECEIVED'
                 and not exists (select 1 from ops.consignment_return stk_r where stk_r.consignment_id = %1$s.consignment_id
                                 and stk_r.status in ('HANDED_OVER', 'DELIVERED', 'RECEIVED'))
                 and not exists (select 1 from ops.outbound_package stk_op join trading.order_product stk_ol on stk_ol.order_id = stk_op.order_id
                                 join ops.consignment stk_c on stk_c.consignment_id = %1$s.consignment_id
                                 where stk_op.status = 'HANDED_OVER' and stk_ol.product_id = stk_c.product_id
                                   and stk_op.handed_over_at >= %1$s.received_at))
                """.formatted(i);
    }

    /** Cân nặng dùng để xếp: số Operations cân, không có thì số khai báo, không có nữa thì cân nặng đóng gói của sản phẩm */
    private static String weight(String i, String p) {
        return "coalesce(" + i + ".measured_weight_kg, " + i + ".declared_weight_kg, " + p + ".shipping_weight_grams / 1000.0)";
    }

    private static final String WEIGHT = weight("i", "p");

    /** Tải hiện tại của ô s: số kiện còn trong kho và tổng cân nặng (dùng như "left join lateral (...) occ on true") */
    private static final String OCCUPANCY = """
            left join lateral (
                select count(*) as items, coalesce(sum(%s), 0) as load_kg
                from ops.warehouse_slot_item si
                join ops.inbound_order x on x.inbound_id = si.inbound_id
                join ops.consignment xc on xc.consignment_id = x.consignment_id
                join catalog.product xp on xp.product_id = xc.product_id
                where si.slot_id = s.slot_id and %s
            ) occ on true""".formatted(weight("x", "xp"), inStock("x"));

    /** Ô s còn nhận thêm được một kiện nặng :need kg (tham số thứ tự) */
    private static final String FITS = "(occ.items < s.max_items and occ.load_kg + ? <= s.max_weight_kg)";

    private long defaultWarehouse() {
        Long id = jdbc.queryForObject("select min(warehouse_id) from catalog.warehouse", Long.class);
        if (id == null) {
            throw Ops.notFound();
        }
        return id;
    }

    /** Kho của kiện: kiện chưa gán kho thì thuộc kho đầu tiên (kho trung tâm) */
    private String warehouseOf(String i) {
        return "coalesce(" + i + ".warehouse_id, " + defaultWarehouse() + ")";
    }

    /** Không biết cân nặng thì coi như cần chỗ của tầng 1 */
    private static BigDecimal need(BigDecimal weight) {
        return weight == null ? WarehouseLayout.LEVEL_MAX_WEIGHT_KG.get(0) : weight;
    }

    /** Kho chưa có ô kệ / khu sàn thì tạo theo bố cục mặc định của WarehouseLayout */
    private void ensureLayout(long warehouseId) {
        Integer shelves = jdbc.queryForObject("select count(*) from ops.warehouse_slot where warehouse_id = ? and kind = 'SHELF'",
                Integer.class, warehouseId);
        Integer floors = jdbc.queryForObject("select count(*) from ops.warehouse_slot where warehouse_id = ? and kind = 'FLOOR'",
                Integer.class, warehouseId);
        if (floors == null || floors == 0) {
            List<Object[]> pallets = new ArrayList<>();
            for (int pos = 1; pos <= WarehouseLayout.FLOOR_SLOTS; pos++) {
                pallets.add(new Object[] {warehouseId, WarehouseLayout.floorCode(pos), WarehouseLayout.FLOOR_ZONE, pos,
                        WarehouseLayout.FLOOR_MAX_WEIGHT_KG, WarehouseLayout.FLOOR_MAX_ITEMS});
            }
            jdbc.batchUpdate("""
                    insert into ops.warehouse_slot (warehouse_id, slot_code, zone, rack, level, position, max_weight_kg, max_items, kind)
                    values (?, ?, ?, 1, 1, ?, ?, ?, 'FLOOR') on conflict do nothing""", pallets);
        }
        if (shelves != null && shelves > 0) {
            return;
        }
        List<Object[]> rows = new ArrayList<>();
        for (String zone : WarehouseLayout.ZONES) {
            for (int rack = 1; rack <= WarehouseLayout.RACKS_PER_ZONE; rack++) {
                for (int level = 1; level <= WarehouseLayout.LEVEL_MAX_WEIGHT_KG.size(); level++) {
                    for (int pos = 1; pos <= WarehouseLayout.POSITIONS_PER_LEVEL; pos++) {
                        rows.add(new Object[] {warehouseId, WarehouseLayout.slotCode(zone, rack, level, pos), zone, rack, level, pos,
                                WarehouseLayout.LEVEL_MAX_WEIGHT_KG.get(level - 1)});
                    }
                }
            }
        }
        jdbc.batchUpdate("""
                insert into ops.warehouse_slot (warehouse_id, slot_code, zone, rack, level, position, max_weight_kg)
                values (?, ?, ?, ?, ?, ?, ?) on conflict do nothing""", rows);
    }

    // ===================================================================== đọc sơ đồ

    @Transactional
    public Map<String, Object> layout(Long warehouseId) {
        long wid = warehouseId == null ? defaultWarehouse() : warehouseId;
        List<Map<String, Object>> warehouses = jdbc.query("select warehouse_id, warehouse_name from catalog.warehouse order by warehouse_id",
                (rs, n) -> map("warehouse_id", rs.getLong("warehouse_id"), "name", rs.getString("warehouse_name")));
        Map<String, Object> current = warehouses.stream().filter(w -> ((Long) w.get("warehouse_id")) == wid).findFirst()
                .orElseThrow(Ops::notFound);
        // Mọi kho đều cần bố cục để gợi ý kho khác khi kho này hết chỗ
        warehouses.forEach(w -> ensureLayout((Long) w.get("warehouse_id")));

        String itemColumns = """
                i.inbound_id, i.consignment_id, i.received_at, p.product_name, %s as weight_kg,
                (select pi.image_url from catalog.product_image pi where pi.product_id = p.product_id
                 order by pi.is_primary desc, pi.display_order, pi.image_id limit 1) as image_url""".formatted(WEIGHT);

        // Ô theo thứ tự hiển thị; kiện còn trong kho gom vào ô của nó
        Map<Long, Map<String, Object>> slots = new LinkedHashMap<>();
        jdbc.query("""
                select s.slot_id, s.slot_code, s.kind, s.zone, s.rack, s.level, s.position, s.max_weight_kg, s.max_items
                from ops.warehouse_slot s where s.warehouse_id = ?
                order by s.kind desc, s.zone, s.rack, s.level, s.position""", rs -> {
            slots.put(rs.getLong("slot_id"), map("slot_code", rs.getString("slot_code"), "kind", rs.getString("kind"),
                    "zone", rs.getString("zone"), "rack", rs.getInt("rack"), "level", rs.getInt("level"),
                    "position", rs.getInt("position"), "max_weight_kg", rs.getBigDecimal("max_weight_kg"),
                    "max_items", rs.getInt("max_items"), "items", new ArrayList<Map<String, Object>>()));
        }, wid);
        jdbc.query("""
                select si.slot_id, si.assigned_at, %s
                from ops.warehouse_slot_item si
                join ops.warehouse_slot s on s.slot_id = si.slot_id
                join ops.inbound_order i on i.inbound_id = si.inbound_id
                join ops.consignment c on c.consignment_id = i.consignment_id
                join catalog.product p on p.product_id = c.product_id
                where s.warehouse_id = ? and %s
                order by si.assigned_at, si.inbound_id""".formatted(itemColumns, inStock("i")), rs -> {
            Map<String, Object> item = item(rs.getLong("inbound_id"), rs.getLong("consignment_id"), rs.getString("product_name"),
                    rs.getString("image_url"), rs.getBigDecimal("weight_kg"), rs.getObject("received_at", OffsetDateTime.class));
            item.put("assigned_at", rs.getObject("assigned_at", OffsetDateTime.class));
            @SuppressWarnings("unchecked")
            List<Map<String, Object>> items = (List<Map<String, Object>>) slots.get(rs.getLong("slot_id")).get("items");
            items.add(item);
        }, wid);

        long used = 0;
        long overloaded = 0;
        for (Map<String, Object> s : slots.values()) {
            @SuppressWarnings("unchecked")
            List<Map<String, Object>> items = (List<Map<String, Object>>) s.get("items");
            BigDecimal max = (BigDecimal) s.get("max_weight_kg");
            BigDecimal load = items.stream().map(it -> (BigDecimal) it.get("weight_kg")).filter(java.util.Objects::nonNull)
                    .reduce(BigDecimal.ZERO, BigDecimal::add);
            boolean over = load.compareTo(max) > 0;
            for (Map<String, Object> it : items) {
                it.put("overweight", over);
            }
            s.put("load_kg", load);
            s.put("overloaded", over);
            // Ô kệ chỉ 1 kiện: giữ "item" cho tiện đọc
            s.put("item", items.isEmpty() ? null : items.get(0));
            if (!items.isEmpty()) {
                used++;
            }
            if (over) {
                overloaded++;
            }
        }

        List<Map<String, Object>> unplaced = jdbc.query("""
                select %s
                from ops.inbound_order i join ops.consignment c on c.consignment_id = i.consignment_id
                join catalog.product p on p.product_id = c.product_id
                where %s = ? and %s
                  and not exists (select 1 from ops.warehouse_slot_item si where si.inbound_id = i.inbound_id)
                order by i.received_at, i.inbound_id""".formatted(itemColumns, warehouseOf("i"), inStock("i")), (rs, n) -> {
            BigDecimal weight = rs.getBigDecimal("weight_kg");
            Map<String, Object> item = item(rs.getLong("inbound_id"), rs.getLong("consignment_id"), rs.getString("product_name"),
                    rs.getString("image_url"), weight, rs.getObject("received_at", OffsetDateTime.class));
            List<String> best = suggest(wid, weight, 1);
            item.put("suggested_slot", best.isEmpty() ? null : best.get(0));
            // Kho này hết ô vừa với kiện: báo các kho khác còn ô đủ sức chịu tải để điều phối
            item.put("other_warehouses", best.isEmpty() ? otherWarehouses(wid, weight) : List.of());
            return item;
        }, wid);

        List<Map<String, Object>> levels = new ArrayList<>();
        for (int level = 1; level <= WarehouseLayout.LEVEL_MAX_WEIGHT_KG.size(); level++) {
            levels.add(map("level", level, "max_weight_kg", WarehouseLayout.LEVEL_MAX_WEIGHT_KG.get(level - 1)));
        }
        int total = slots.size();
        return map(
                "warehouses", warehouses,
                "warehouse", current,
                "levels", levels,
                "floor", map("max_weight_kg", WarehouseLayout.FLOOR_MAX_WEIGHT_KG, "max_items", WarehouseLayout.FLOOR_MAX_ITEMS),
                "slots", new ArrayList<>(slots.values()),
                "unplaced", unplaced,
                "stats", map("total", total, "used", used, "free", total - used, "overweight", overloaded, "unplaced", unplaced.size()));
    }

    private static Map<String, Object> item(long inbound, long consignment, String name, String image, BigDecimal weight,
                                            OffsetDateTime receivedAt) {
        return map("inbound_id", Ops.id(Ops.INBOUND, inbound), "consignment_id", Ops.id(Ops.CONSIGNMENT, consignment),
                "product_name", name, "image_url", image, "weight_kg", weight, "received_at", receivedAt);
    }

    /** Các kho khác còn ô nhận được kiện nặng weight kg, nhiều chỗ trước */
    private List<Map<String, Object>> otherWarehouses(long warehouseId, BigDecimal weight) {
        return jdbc.query("""
                select w.warehouse_id, w.warehouse_name, count(*) as free_slots
                from ops.warehouse_slot s %s
                join catalog.warehouse w on w.warehouse_id = s.warehouse_id
                where s.warehouse_id <> ? and %s
                group by w.warehouse_id, w.warehouse_name
                order by free_slots desc, w.warehouse_id""".formatted(OCCUPANCY, FITS), (rs, n) -> map(
                "warehouse_id", rs.getLong("warehouse_id"), "name", rs.getString("warehouse_name"), "free_slots", rs.getInt("free_slots")),
                warehouseId, need(weight));
    }

    /**
     * Ô nên xếp cho kiện nặng weight kg, tốt nhất trước: sức chịu tải nhỏ nhất mà vẫn đủ (đồ nhẹ lên tầng cao), ô đã có
     * hàng trước (gom hàng trên pallet), rồi theo dãy, kệ, ô gần cửa trước. Kiện nặng hơn tầng 1 của kệ chỉ vừa ô pallet;
     * kệ đầy thì kiện nhẹ cũng được gợi ý xuống khu sàn.
     */
    public List<String> suggest(long warehouseId, BigDecimal weight, int limit) {
        return jdbc.queryForList("""
                select s.slot_code from ops.warehouse_slot s %s
                where s.warehouse_id = ? and %s
                order by s.max_weight_kg, occ.items desc, s.zone, s.rack, s.position, s.level desc
                limit ?""".formatted(OCCUPANCY, FITS), String.class, warehouseId, need(weight), limit);
    }

    /** Gợi ý ô cho màn nhận kiện, theo dạng StorageLocation của trang nhận hàng */
    @Transactional
    public List<Map<String, Object>> receiveSuggestions(Long warehouseId, BigDecimal declaredWeight) {
        long wid = warehouseId == null ? defaultWarehouse() : warehouseId;
        ensureLayout(wid);
        List<String> codes = suggest(wid, declaredWeight, RECEIVE_SUGGESTIONS);
        if (codes.isEmpty()) {
            return List.of();
        }
        // Đếm ô còn chỗ cùng loại và cùng tầng để hiện "Trống x/y"
        Map<String, int[]> tiers = new java.util.HashMap<>();
        jdbc.query("""
                select s.kind, s.level, count(*) as total, count(*) filter (where occ.items < s.max_items) as free
                from ops.warehouse_slot s %s where s.warehouse_id = ? group by s.kind, s.level""".formatted(OCCUPANCY),
                rs -> {
                    tiers.put(rs.getString("kind") + rs.getInt("level"), new int[] {rs.getInt("free"), rs.getInt("total")});
                }, wid);
        return jdbc.query("""
                select s.slot_code, s.kind, s.zone, s.rack, s.level, s.position, s.max_weight_kg, s.max_items, occ.items, occ.load_kg
                from ops.warehouse_slot s %s where s.warehouse_id = ? and s.slot_code = any (?)
                order by array_position(?, s.slot_code)""".formatted(OCCUPANCY), (rs, n) -> {
            boolean floor = "FLOOR".equals(rs.getString("kind"));
            int[] tier = tiers.getOrDefault(rs.getString("kind") + rs.getInt("level"), new int[] {0, 0});
            String max = rs.getBigDecimal("max_weight_kg").stripTrailingZeros().toPlainString();
            return map(
                    "location_id", rs.getString("slot_code"),
                    "name", floor
                            ? "Khu sàn · Pallet " + String.format("%02d", rs.getInt("position"))
                            : "Dãy " + rs.getString("zone") + " · Kệ " + String.format("%02d", rs.getInt("rack")) + " · Tầng " + rs.getInt("level")
                                    + " · Ô " + rs.getInt("position"),
                    "description", (floor
                            ? "Đang chất " + rs.getInt("items") + "/" + rs.getInt("max_items") + " kiện, "
                                    + rs.getBigDecimal("load_kg").stripTrailingZeros().toPlainString() + "/" + max + " kg"
                            : "Chịu tải tối đa " + max + " kg")
                            + (n == 0 ? " · vừa nhất với cân nặng khai báo" : ""),
                    "free_slots", tier[0],
                    "total_slots", tier[1],
                    "vip_priority", false);
        }, wid, codes.toArray(String[]::new), codes.toArray(String[]::new));
    }

    // ===================================================================== xếp kiện vào ô

    /** Xếp (hoặc chuyển) kiện vào ô; trả lại sơ đồ của kho đó */
    @Transactional
    public Map<String, Object> assign(long staffId, String inboundId, String slotCode) {
        long id = Ops.parse(Ops.INBOUND, inboundId);
        long warehouseId = place(staffId, id, Ops.required(slotCode, "slot_code"), null);
        return layout(warehouseId);
    }

    /**
     * Đặt kiện id vào ô slotCode của kho chứa kiện. weightOverride: cân nặng vừa cân khi nhận kiện (dữ liệu kiện chưa
     * được cập nhật trong cùng lệnh thì dùng số này). Khoá dòng ô để hai người xếp cùng lúc không vượt tải. Trả về kho của ô.
     */
    @Transactional
    public long place(long staffId, long id, String slotCode, BigDecimal weightOverride) {
        List<Map<String, Object>> rows = jdbc.queryForList("""
                select i.inbound_id, %s as warehouse_id, %s as weight_kg, %s as in_stock
                from ops.inbound_order i join ops.consignment c on c.consignment_id = i.consignment_id
                join catalog.product p on p.product_id = c.product_id
                where i.inbound_id = ? for update of i""".formatted(warehouseOf("i"), WEIGHT, inStock("i")), id);
        if (rows.isEmpty()) {
            throw Ops.notFound();
        }
        Map<String, Object> inbound = rows.get(0);
        if (!Boolean.TRUE.equals(inbound.get("in_stock"))) {
            throw Ops.conflict("Parcel is not in the warehouse");
        }
        long warehouseId = ((Number) inbound.get("warehouse_id")).longValue();
        ensureLayout(warehouseId);
        String code = slotCode.trim().toUpperCase();
        List<Map<String, Object>> slots = jdbc.queryForList("""
                select s.slot_id, s.max_weight_kg, s.max_items from ops.warehouse_slot s
                where s.warehouse_id = ? and s.slot_code = ? for update""", warehouseId, code);
        if (slots.isEmpty()) {
            throw Ops.badRequest("Unknown warehouse slot");
        }
        Map<String, Object> slot = slots.get(0);
        long slotId = ((Number) slot.get("slot_id")).longValue();
        Long current = jdbc.queryForList("select slot_id from ops.warehouse_slot_item where inbound_id = ?", Long.class, id)
                .stream().findFirst().orElse(null);
        if (current != null && current == slotId) {
            return warehouseId;
        }
        Map<String, Object> occ = jdbc.queryForMap("select occ.items, occ.load_kg from ops.warehouse_slot s %s where s.slot_id = ?"
                .formatted(OCCUPANCY), slotId);
        BigDecimal weight = weightOverride != null ? weightOverride : (BigDecimal) inbound.get("weight_kg");
        BigDecimal max = (BigDecimal) slot.get("max_weight_kg");
        BigDecimal load = (BigDecimal) occ.get("load_kg");
        if (weight != null && weight.compareTo(max) > 0) {
            throw Ops.badRequest("Parcel is heavier than the slot weight limit");
        }
        if (((Number) occ.get("items")).intValue() >= ((Number) slot.get("max_items")).intValue()) {
            throw Ops.conflict("Warehouse slot is already occupied");
        }
        if (weight != null && load.add(weight).compareTo(max) > 0) {
            throw Ops.badRequest("Slot load would exceed its weight limit");
        }
        String previous = current == null ? null
                : jdbc.queryForObject("select slot_code from ops.warehouse_slot where slot_id = ?", String.class, current);
        jdbc.update("delete from ops.warehouse_slot_item where inbound_id = ?", id);
        jdbc.update("insert into ops.warehouse_slot_item (slot_id, inbound_id, assigned_by) values (?, ?, ?)", slotId, id, staffId);
        jdbc.update("update ops.inbound_order set location_id = ? where inbound_id = ?", code, id);
        audit.record(staffId, SLOT_ASSIGNED, "INBOUND", Ops.id(Ops.INBOUND, id), null, null,
                map("slot_code", previous), map("slot_code", code, "weight_kg", weight));
        return warehouseId;
    }

    /** location_id gửi lên từ màn nhận kiện có phải mã ô trong sơ đồ không */
    public boolean isSlot(Long warehouseId, String code) {
        if (code == null) {
            return false;
        }
        long wid = warehouseId == null ? defaultWarehouse() : warehouseId;
        Integer n = jdbc.queryForObject("select count(*) from ops.warehouse_slot where warehouse_id = ? and slot_code = ?",
                Integer.class, wid, code.trim().toUpperCase());
        return n != null && n > 0;
    }
}
