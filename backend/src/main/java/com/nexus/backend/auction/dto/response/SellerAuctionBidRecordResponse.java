package com.nexus.backend.auction.dto.response;

import com.fasterxml.jackson.annotation.JsonProperty;
import java.math.BigDecimal;
import java.time.OffsetDateTime;

/** Dòng lịch sử đấu giá trong bảng Live Saleroom Ledger của Seller Auction Detail. */
public record SellerAuctionBidRecordResponse(
        @JsonProperty("sequence") int sequence,
        @JsonProperty("bidder_label") String bidderLabel,
        @JsonProperty("amount") BigDecimal amount,
        @JsonProperty("timestamp") OffsetDateTime timestamp,
        @JsonProperty("audit_status") String auditStatus
) {
}
