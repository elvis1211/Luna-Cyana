package com.nexus.backend.auction.service;

import com.nexus.backend.auction.entity.Auction;
import com.nexus.backend.common.exception.ApiException;
import org.springframework.http.HttpStatus;

/** New financial commitments require a listed product; replay and history do not. */
public final class AuctionProductAvailability {
    private AuctionProductAvailability() {}

    public static boolean listed(Auction auction) {
        return auction.getProduct()!=null && "ACTIVE".equals(auction.getProduct().getStatus());
    }

    public static void requireListed(Auction auction) {
        if (!listed(auction)) throw new ApiException(HttpStatus.CONFLICT,
                "Sản phẩm đã ngừng niêm yết; không thể đặt cọc, đặt giá hoặc mua ngay. Lịch sử và các khoản tiền đã có được giữ nguyên; vui lòng liên hệ hỗ trợ.");
    }
}
