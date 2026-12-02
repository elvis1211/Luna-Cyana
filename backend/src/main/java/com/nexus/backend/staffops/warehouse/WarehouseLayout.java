package com.nexus.backend.staffops.warehouse;

import java.math.BigDecimal;
import java.util.List;

/**
 * Bố cục mặc định của một kho khi tạo sơ đồ lần đầu: dãy > kệ > tầng > ô.
 * Quy tắc xếp: đồ nặng để dưới, đồ nhẹ để trên. Tầng 1 sát sàn chịu tải lớn nhất, càng lên cao sức chịu tải càng nhỏ.
 */
public final class WarehouseLayout {

    private WarehouseLayout() {
    }

    /** Tên các dãy kệ, theo thứ tự từ cửa kho vào trong */
    public static final List<String> ZONES = List.of("A", "B", "C");

    /** Số kệ trong mỗi dãy */
    public static final int RACKS_PER_ZONE = 4;

    /** Số ô trên mỗi tầng của một kệ */
    public static final int POSITIONS_PER_LEVEL = 3;

    /** Sức chịu tải tối đa của mỗi ô theo tầng; phần tử đầu là tầng 1 (sát sàn) */
    public static final List<BigDecimal> LEVEL_MAX_WEIGHT_KG = List.of(
            new BigDecimal("50.00"), new BigDecimal("20.00"), new BigDecimal("8.00"), new BigDecimal("3.00"));

    /** Khu sàn / pallet cho hàng quá tải (nặng hơn tầng 1 của kệ): mã khu, số ô pallet, sức chịu tải mỗi ô */
    public static final String FLOOR_ZONE = "PL";
    public static final int FLOOR_SLOTS = 6;
    public static final BigDecimal FLOOR_MAX_WEIGHT_KG = new BigDecimal("500.00");
    /** Số kiện tối đa chất trên một ô pallet (tổng cân nặng vẫn không quá FLOOR_MAX_WEIGHT_KG); ô kệ luôn 1 kiện */
    public static final int FLOOR_MAX_ITEMS = 4;

    /** Mã ô pallet: PL-03 = ô pallet số 3 trong khu sàn */
    public static String floorCode(int position) {
        return FLOOR_ZONE + "-" + String.format("%02d", position);
    }

    /** Mã ô: A-02-T3-1 = dãy A, kệ 02, tầng 3, ô 1 */
    public static String slotCode(String zone, int rack, int level, int position) {
        return zone + "-" + String.format("%02d", rack) + "-T" + level + "-" + position;
    }
}
