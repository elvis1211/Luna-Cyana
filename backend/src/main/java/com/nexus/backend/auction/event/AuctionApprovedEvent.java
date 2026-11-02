package com.nexus.backend.auction.event;

import java.time.OffsetDateTime;

/**
 * Sự kiện AuctionApproved: Staff vừa duyệt một phiên (PENDING_REVIEW -> SCHEDULED).
 * Chỉ chứa giá trị thuần (không giữ entity lazy) vì listener chạy sau khi transaction đã đóng.
 * sellerId/sellerName/sellerEmail có thể null nếu sản phẩm không có chủ sở hữu.
 */
public record AuctionApprovedEvent(
        Long auctionId,
        Long reviewerId,
        OffsetDateTime reviewedAt,
        String auctionTitle,
        OffsetDateTime startTime,
        Long sellerId,
        String sellerName,
        String sellerEmail) {
}
