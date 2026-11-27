package com.nexus.backend.auction;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

import com.nexus.backend.staffops.common.OpsJdbc;
import com.nexus.backend.staffops.session.StaffMonitorService;
import java.math.BigDecimal;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.springframework.jdbc.core.JdbcTemplate;

class StaffMonitorStatusTest {
    @ParameterizedTest
    @CsvSource({"ACTIVE,LIVE", "UNSOLD,UNSOLD", "ENDED,ENDED", "CANCELLED,CANCELLED", "SCHEDULED,SCHEDULED"})
    void monitorPreservesServerClosureAndScheduledStates(String stored, String expected) {
        JdbcTemplate jdbc = mock(JdbcTemplate.class);
        OpsJdbc ops = mock(OpsJdbc.class);
        when(ops.template()).thenReturn(jdbc);
        when(jdbc.queryForList(contains("select a.*"), eq(1L))).thenReturn(List.of(Map.of(
            "status", stored, "start_price", new BigDecimal("100000"),
            "bid_increment_percent", new BigDecimal("5"), "product_name", "QA timed lot")));
        when(jdbc.queryForList(contains("select bid_id"), eq(1L))).thenReturn(List.of());
        when(jdbc.queryForObject(anyString(), eq(Long.class), eq(1L))).thenReturn(0L);
        assertEquals(expected, new StaffMonitorService(ops).monitor("AUC-001").get("status"));
    }
}
