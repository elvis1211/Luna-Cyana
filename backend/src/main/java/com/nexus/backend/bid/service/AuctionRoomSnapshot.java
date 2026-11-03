package com.nexus.backend.bid.service;

import com.nexus.backend.auction.dto.response.AuctionDetailResponse;
import com.nexus.backend.bid.dto.response.AuctionRoomUpdateResponse;
import com.nexus.backend.bid.dto.response.NextMinimumBidResponse;
import java.time.Instant;

/** Dữ liệu công khai của phòng đấu giá, đọc DB một lần rồi dùng chung cho mọi người xem. */
public record AuctionRoomSnapshot(long version, Long auctionId, AuctionDetailResponse auction, BidLog bids,
                                  NextMinimumBidResponse nextMinimum, Instant builtAt) {

    public boolean isActive() {
        return "ACTIVE".equals(auction.status());
    }

    public AuctionRoomUpdateResponse forViewer(Long viewerId) {
        return new AuctionRoomUpdateResponse(version, auction, bids.forViewer(viewerId), nextMinimum);
    }
}
