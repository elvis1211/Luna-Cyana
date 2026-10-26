package com.nexus.backend.bid.service;

import com.nexus.backend.bid.dto.request.PlaceBidRequest;
import com.nexus.backend.bid.dto.response.AuctionBidsResponse;
import com.nexus.backend.bid.dto.response.NextMinimumBidResponse;
import com.nexus.backend.bid.dto.response.PlaceBidResponse;

/** Phòng đấu giá: giá tối thiểu kế tiếp, đặt giá thủ công, bid log của một auction. */
public interface BidPlacementService {

    /** 410 khi auction chưa mở hoặc đã đóng. */
    NextMinimumBidResponse nextMinimum(String auctionPublicId);

    /**
     * Đặt giá trong một transaction giữ khoá auction: kiểm tra trạng thái, cọc, bước giá;
     * bid rơi vào 5 phút cuối thì gia hạn 5 phút; sau đó cho các auto-bid phản ứng lại.
     */
    PlaceBidResponse placeBid(Long userId, PlaceBidRequest request);

    /** Bid log mới nhất trước; bid dẫn đầu có status LEADING, còn lại OUTBID. */
    AuctionBidsResponse history(Long userId, String auctionPublicId, int page, int size);
}
