package com.nexus.backend.auction;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

import com.nexus.backend.auction.service.BidAnomalyDetector;
import com.nexus.backend.auction.service.StaffAuctionDashboardService;
import com.nexus.backend.common.exception.ApiException;
import java.math.BigDecimal;
import java.sql.ResultSet;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowMapper;

class StaffAuctionDashboardServiceTest {
    private final JdbcTemplate jdbc = mock(JdbcTemplate.class);
    private final BidAnomalyDetector anomalies = mock(BidAnomalyDetector.class);
    private final StaffAuctionDashboardService service = new StaffAuctionDashboardService(jdbc, anomalies);

    @Test
    void rejectsUnknownRangeBeforeReadingData() {
        assertThrows(ApiException.class, () -> service.get("MONTH"));
        verifyNoInteractions(jdbc);
    }

    @Test
    @SuppressWarnings("unchecked")
    void mapsLiveRowsAndKeepsUnavailableMetricsNull() throws Exception {
        ResultSet row = mock(ResultSet.class);
        when(row.getString("auction_id")).thenReturn("10");
        when(row.getString("product_name")).thenReturn("Vase");
        when(row.getString("category_name")).thenReturn("Ceramics");
        when(row.getLong("bid_count")).thenReturn(3L);
        when(row.getBigDecimal("start_price")).thenReturn(new BigDecimal("1000"));
        when(row.getBigDecimal("current_price")).thenReturn(new BigDecimal("1400"));
        when(row.getObject(eq("end_time"), eq(OffsetDateTime.class))).thenReturn(OffsetDateTime.parse("2026-11-19T12:00:00+07:00"));
        when(jdbc.query(anyString(), any(RowMapper.class))).thenAnswer(invocation ->
                List.of(((RowMapper<Map<String, Object>>) invocation.getArgument(1)).mapRow(row, 0)));
        when(jdbc.queryForObject(anyString(), eq(Long.class), any(Object[].class))).thenReturn(2L);

        Map<String, Object> response = service.get("TODAY");
        Map<String, Object> kpis = (Map<String, Object>) response.get("kpis");
        assertEquals(1, response.get("live_total"));
        assertEquals(3L, kpis.get("live_bids"));
        assertEquals(new BigDecimal("1000"), kpis.get("live_opening_value"));
        assertEquals(2L, kpis.get("upcoming_24h"));
        assertTrue(kpis.containsKey("hammer_rate"));
        assertNull(kpis.get("hammer_rate"));
        assertNull(response.get("urgent_appraisals"));
        assertNull(response.get("guard_engine"));
        assertNull(response.get("anomaly")); // không có lượt bid bất thường
        assertEquals(0, response.get("anomaly_total"));
        assertEquals(List.of("Ceramics"), response.get("categories"));
        var sessions = (List<Map<String, Object>>) response.get("live_sessions");
        assertEquals(new BigDecimal("1400"), sessions.getFirst().get("current_price"));
        assertEquals(0, new BigDecimal("10000").compareTo((BigDecimal) sessions.getFirst().get("bid_increment")));
        assertNull(sessions.getFirst().get("priority"));
    }
}
