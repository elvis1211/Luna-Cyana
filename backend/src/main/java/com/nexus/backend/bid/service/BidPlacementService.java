package com.nexus.backend.bid.service;

import com.nexus.backend.bid.dto.request.PlaceBidRequest;
import com.nexus.backend.bid.dto.response.AuctionBidsResponse;
import com.nexus.backend.bid.dto.response.NextMinimumBidResponse;
import com.nexus.backend.bid.dto.response.PlaceBidResponse;

/** Phòng đấu giá: giá tối thiểu kế tiếp, đặt giá thủ công, bid log của một auction. */
public interface BidPlacementService {

    /** Kết quả đặt giá: created = true -> HTTP 201 (bid mới), false -> HTTP 200 (gửi trùng, trả về bid gốc). */
    record PlaceResult(PlaceBidResponse body, boolean created) {
    }

    /** 410 khi auction chưa mở hoặc đã đóng. */
    NextMinimumBidResponse nextMinimum(String auctionPublicId);

    /**
     * Đặt giá trong một transaction giữ khoá auction: kiểm tra trạng thái, cọc, bước giá;
     * bid rơi vào 5 phút cuối thì gia hạn 5 phút; sau đó cho các auto-bid phản ứng lại.
     * Gửi lại cùng idempotencyKey (có thể null) thì trả về bid gốc, không tạo bid mới.
     */
    PlaceResult placeBid(Long userId, PlaceBidRequest request, String idempotencyKey);

    /** Bid log mới nhất trước; bid dẫn đầu có status LEADING, còn lại OUTBID. */
    AuctionBidsResponse history(Long userId, String auctionPublicId, int page, int size);

    /** Bid log chưa gắn với người xem, để nhiều người xem dùng chung một lần đọc DB. */
    BidLog bidLog(String auctionPublicId, int page, int size);
}
