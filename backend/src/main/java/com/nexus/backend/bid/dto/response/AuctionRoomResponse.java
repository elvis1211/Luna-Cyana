package com.nexus.backend.bid.dto.response;

import com.fasterxml.jackson.annotation.JsonProperty;
import com.nexus.backend.auction.dto.response.AuctionDetailResponse;
import com.nexus.backend.auctiondeposit.dto.response.DepositRequirementResponse;
import com.nexus.backend.autobid.dto.response.AutoBidDetailResponse;

/**
 * Body của GET /bids/room/{auction_id}: toàn bộ dữ liệu sống của phòng đấu giá trong một request.
 * next_minimum null khi phiên không mở; deposit/auto_bid null khi không có dữ liệu hoặc tài khoản chỉ có role STAFF.
 */
public record AuctionRoomResponse(
        @JsonProperty("version") long version,
        @JsonProperty("auction") AuctionDetailResponse auction,
        @JsonProperty("bids") AuctionBidsResponse bids,
        @JsonProperty("next_minimum") NextMinimumBidResponse nextMinimum,
        @JsonProperty("deposit") DepositRequirementResponse deposit,
        @JsonProperty("auto_bid") AutoBidDetailResponse autoBid,
        /** Private to this buyer; never part of the shared room cache or public SSE. */
        @JsonProperty("viewer_order") java.util.Map<String, Object> viewerOrder) {
}
