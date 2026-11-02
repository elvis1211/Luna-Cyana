package com.nexus.backend.dashboard.dto;

import com.fasterxml.jackson.annotation.JsonProperty;
import java.math.BigDecimal;
import java.util.List;
import java.util.Map;

/**
 * Admin Dashboard (khớp type AdminDashboard trong frontend/src/types/adminDashboard.ts).
 * null = Nexus chưa ghi nhận số liệu này, khác với 0 là đã đo và bằng không. Lộ trình: docs/admin-dashboard-roadmap.md.
 */
public record AdminDashboardResponse(
        String period,
        @JsonProperty("comparison_label") String comparisonLabel,
        List<Kpi> kpis,
        @JsonProperty("cash_flow") List<Object> cashFlow,
        @JsonProperty("net_cash") BigDecimal netCash,
        Object escrow,
        Object settlements,
        @JsonProperty("payment_methods") List<PaymentMethodRow> paymentMethods,
        @JsonProperty("shipping_economics") List<Object> shippingEconomics,
        @JsonProperty("shipping_margin") BigDecimal shippingMargin,
        @JsonProperty("shipment_status") Map<String, Long> shipmentStatus,
        @JsonProperty("tracked_shipments") List<TrackedShipment> trackedShipments,
        List<Object> carriers,
        Auctions auctions,
        Users users) {

    public record Kpi(
            String id,
            String label,
            String definition,
            String unit,
            BigDecimal value,
            BigDecimal previous,
            @JsonProperty("up_is_good") boolean upIsGood,
            List<TrendPoint> trend) {
    }

    public record TrendPoint(String label, BigDecimal current, BigDecimal previous) {
    }

    public record PaymentMethodRow(
            String method,
            long transactions,
            BigDecimal volume,
            @JsonProperty("success_rate") Double successRate,
            BigDecimal fees) {
    }

    public record TrackedShipment(
            String id,
            @JsonProperty("tracking_code") String trackingCode,
            String lot,
            String carrier,
            String status,
            String destination,
            @JsonProperty("days_late") long daysLate) {
    }

    public record Auctions(
            long live,
            long closed,
            @JsonProperty("sell_through_rate") Double sellThroughRate,
            @JsonProperty("average_bids") Double averageBids,
            @JsonProperty("previous_sell_through_rate") Double previousSellThroughRate) {
    }

    public record Users(
            @JsonProperty("new_buyers") long newBuyers,
            @JsonProperty("new_sellers") long newSellers,
            @JsonProperty("active_bidders") long activeBidders,
            @JsonProperty("previous_active_bidders") long previousActiveBidders) {
    }
}
