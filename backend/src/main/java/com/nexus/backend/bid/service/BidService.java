package com.nexus.backend.bid.service;

import com.nexus.backend.bid.dto.response.BidSummaryResponse;
import com.nexus.backend.bid.dto.response.MyBidsResponse;

public interface BidService {

    /**
     * Trang Bid History: bid mới nhất của user trên từng auction, bid mới nhất đứng đầu.
     *
     * @param status  null hoặc LEADING | OUTBID | WON | LOST | CANCELLED (sai -> 400 "Invalid filter")
     * @param keyword lọc theo tên sản phẩm (không phân biệt hoa thường), null/rỗng = không lọc
     */
    MyBidsResponse myBids(Long userId, String status, String keyword, int page, int size);

    /** Số liệu 4 thẻ thống kê của trang Bid History. */
    BidSummaryResponse mySummary(Long userId);
}
