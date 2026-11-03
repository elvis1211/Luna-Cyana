package com.nexus.backend.auction.event;

/** Giá, giờ kết thúc hoặc trạng thái của phiên vừa đổi; người xem phòng đấu giá được cập nhật sau khi commit. */
public record AuctionChangedEvent(Long auctionId) {
}
