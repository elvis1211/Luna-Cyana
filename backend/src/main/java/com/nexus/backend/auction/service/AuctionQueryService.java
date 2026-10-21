package com.nexus.backend.auction.service;

import com.nexus.backend.auction.dto.response.AuctionListResponse;
import java.math.BigDecimal;

/** Các API đọc auction phía người mua. */
public interface AuctionQueryService {

    /** Danh sách lot trên trang Live Auctions; tham số null/rỗng = không lọc. */
    AuctionListResponse listAuctions(String tab, String keyword, String categoryId,
                                     BigDecimal minPrice, BigDecimal maxPrice, String condition,
                                     String sort, int page, int pageSize);
}
