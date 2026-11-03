package com.nexus.backend.bid.service;

import com.nexus.backend.bid.dto.response.AuctionBidsResponse;
import com.nexus.backend.common.response.PaginationResponse;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;

/** Bid log chưa gắn với người xem: đọc DB một lần rồi tạo AuctionBidsResponse (is_mine) cho từng người. */
public record BidLog(String auctionId, long totalBids, List<Entry> entries, PaginationResponse pagination) {

    public record Entry(Long bidderId, String bidId, String bidderAlias, BigDecimal bidAmount, Instant bidTime,
                        String status, boolean autoBid) {
    }

    public AuctionBidsResponse forViewer(Long viewerId) {
        List<AuctionBidsResponse.Item> items = entries.stream()
                .map(e -> new AuctionBidsResponse.Item(e.bidId(), e.bidderAlias(), e.bidAmount(), e.bidTime(), e.status(),
                        e.bidderId().equals(viewerId), e.autoBid()))
                .toList();
        return new AuctionBidsResponse(auctionId, totalBids, items, pagination);
    }
}
