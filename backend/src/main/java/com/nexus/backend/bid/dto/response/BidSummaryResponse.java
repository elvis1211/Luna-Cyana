package com.nexus.backend.bid.dto.response;

import com.fasterxml.jackson.annotation.JsonProperty;

/** Body của GET /bids/me/summary (khớp type BidSummary trong frontend/src/types/bid.ts). */
public record BidSummaryResponse(
        @JsonProperty("all") int all,
        @JsonProperty("active") int active,
        @JsonProperty("leading") int leading,
        @JsonProperty("outbid") int outbid,
        @JsonProperty("won_awaiting_payment") int wonAwaitingPayment,
        @JsonProperty("won") int won,
        @JsonProperty("lost") int lost,
        @JsonProperty("cancelled") int cancelled,
        /** Trong số won_awaiting_payment: lô chờ người bán bổ sung số đo, đồng hồ thanh toán chưa chạy */
        @JsonProperty("won_awaiting_seller") int wonAwaitingSeller) {
}
