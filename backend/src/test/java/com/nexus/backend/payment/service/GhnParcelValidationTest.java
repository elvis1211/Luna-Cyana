package com.nexus.backend.payment.service;

import static org.junit.jupiter.api.Assertions.*;

import com.nexus.backend.common.exception.ApiException;
import com.nexus.backend.payment.dto.CheckoutModels.Address;
import java.math.BigDecimal;
import java.util.*;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mock.env.MockEnvironment;
import tools.jackson.databind.ObjectMapper;

class GhnParcelValidationTest {
    private static final Address ADDRESS = new Address("Buyer", "0901234567", "Street", "City", "District", "Ward");

    private GhnService shipping(int grams, int length, boolean live) {
        return shipping(grams,length,live,"","");
    }

    private GhnService shipping(int grams,int length,boolean live,String category,String productName) {
        var env = new MockEnvironment();
        if (live) env.withProperty("GHN_TOKEN", "unused").withProperty("GHN_SHOP_ID", "1")
                .withProperty("GHN_BASE_URL", "http://127.0.0.1:1");
        var jdbc = new JdbcTemplate() {
            @Override public List<Map<String, Object>> queryForList(String sql, Object... args) {
                return List.of(Map.of("inventory_id", 1L, "warehouse_id", 1L,
                        "category_name",category,"catalog_product_name",productName,
                        "shipping_weight_grams", grams, "shipping_length_cm", length,
                        "shipping_width_cm", 20, "shipping_height_cm", 15));
            }
        };
        return new GhnService(env, jdbc, new ObjectMapper());
    }

    @Test void demoRejectsRealCarWeightRatherThanOfferingCheapDelivery() {
        var error = assertThrows(ApiException.class, () -> shipping(1_400_000, 30, false)
                .quoteFee(1, "Xe thật", BigDecimal.TEN, 1, ADDRESS, 1));
        assertEquals(HttpStatus.UNPROCESSABLE_CONTENT, error.getStatus());
        assertTrue(error.getMessage().contains("50.000 g"));
    }

    @Test void demoRejectsOversizedParcel() {
        var error = assertThrows(ApiException.class, () -> shipping(1000, 201, false)
                .quoteFee(List.of(new GhnService.Line(1, "Oversize", BigDecimal.TEN, 1, 1)), ADDRESS));
        assertTrue(error.getMessage().contains("200 cm"));
    }

    @Test void demoRejectsCombinedWeightBeyondOneParcel() {
        assertThrows(ApiException.class, () -> shipping(30_000, 30, false)
                .quoteFee(1, "Two items", BigDecimal.TEN, 2, ADDRESS, 1));
    }

    @Test void demoWaybillCannotBypassParcelEligibility() {
        assertThrows(ApiException.class, () -> shipping(1_400_000, 30, false)
                .createDirectWaybill(1, ADDRESS, 1, "Xe thật", BigDecimal.TEN, 1, 1, BigDecimal.ZERO));
    }

    @Test void liveRejectsUnsupportedWeightBeforeCallingCarrier() {
        var error = assertThrows(ApiException.class, () -> shipping(1_400_000, 30, true)
                .quoteFee(1, "Xe thật", BigDecimal.TEN, 1, ADDRESS, 1));
        assertEquals(HttpStatus.UNPROCESSABLE_CONTENT, error.getStatus());
    }

    @Test void supportedModelKeepsConfiguredDemoFee() {
        assertEquals(new BigDecimal("30000"), shipping(1200, 35, false,"Mô hình xe","Mô hình xe 1:18")
                .quoteFee(1, "Mô hình xe 1:18", BigDecimal.TEN, 1, ADDRESS, 1));
    }

    @Test void renamedCategoryCannotTurnOriginalRealCarIntoModel() {
        var error=assertThrows(ApiException.class, () -> shipping(1000,30,false,"Mô hình xe","Xe sưu tầm Porsche 911 đời 1990")
                .quoteFee(1,"Misleading client name",BigDecimal.TEN,1,ADDRESS,1));
        assertEquals(HttpStatus.UNPROCESSABLE_CONTENT,error.getStatus());
        assertTrue(error.getMessage().contains("không hỗ trợ mua hoặc vận chuyển xe thật"));
    }

    @Test void groupedLinesCannotExceedOneWarehouseParcelWeight() {
        assertThrows(ApiException.class, () -> shipping(30_000,30,false).quoteFee(List.of(
                new GhnService.Line(1,"First",BigDecimal.TEN,1,1),
                new GhnService.Line(2,"Second",BigDecimal.TEN,1,1)),ADDRESS));
    }

    @Test void realTeslaModelNameIsNotEvidenceOfScaleModel() {
        assertThrows(ApiException.class, () -> shipping(1000,30,false,"Mô hình xe","Tesla Model 3")
                .quoteFee(1,"Tesla Model 3",BigDecimal.TEN,1,ADDRESS,1));
    }

    @Test void missingMeasurementsCannotBeInventedFromGenericDefaults() {
        var jdbc=new JdbcTemplate() {
            @Override public List<Map<String,Object>> queryForList(String sql,Object... args) {
                return List.of(Map.of("inventory_id",1L,"warehouse_id",1L));
            }
        };
        var shipping=new GhnService(new MockEnvironment().withProperty("GHN_DEFAULT_WEIGHT_GRAMS","1000"),jdbc,new ObjectMapper());
        var error=assertThrows(ApiException.class, () -> shipping.quoteFee(1,"Unmeasured",BigDecimal.TEN,1,ADDRESS,1));
        assertEquals(HttpStatus.UNPROCESSABLE_CONTENT,error.getStatus());
        assertTrue(error.getMessage().contains("người bán"));
    }

    /** Đơn nhiều kho: COD chia theo giá trị hàng từng kiện, tổng đúng bằng COD của đơn, kiện cuối nhận phần lẻ */
    @Test void codIsSplitAcrossWarehouseParcelsWithoutLosingADong() {
        var parts=GhnService.splitCod(new BigDecimal("830001"),List.of(new BigDecimal("600000"),new BigDecimal("200000")));
        assertEquals(List.of(new BigDecimal("622500"),new BigDecimal("207501")),parts);
        assertEquals(List.of(new BigDecimal("50000")),GhnService.splitCod(new BigDecimal("50000"),List.of(new BigDecimal("40000"))));
        assertEquals(List.of(BigDecimal.ZERO,BigDecimal.ZERO),GhnService.splitCod(BigDecimal.ZERO,List.of(BigDecimal.ONE,BigDecimal.ONE)));
    }
}
