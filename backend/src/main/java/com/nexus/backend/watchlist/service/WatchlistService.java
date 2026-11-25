package com.nexus.backend.watchlist.service;

import com.nexus.backend.auction.dto.response.AuctionListResponse;
import com.nexus.backend.watchlist.dto.WatchlistMutationResponse;

/** Theo dõi / bỏ theo dõi auction (icon bookmark trên thẻ lot). */
public interface WatchlistService {

    /** Thêm vào watchlist. {@code added} = false nghĩa là đã có sẵn (API trả 200 thay vì 201). */
    record AddResult(boolean added, WatchlistMutationResponse body) {
    }

    /** auctionId dạng "AUC-007" hoặc "7"; sai định dạng -> 400, không có / đang DRAFT -> 404. */
    AddResult add(Long userId, String auctionId);

    /** Bỏ theo dõi; auction không nằm trong watchlist của user -> 404. */
    WatchlistMutationResponse remove(Long userId, String auctionId);

    /** Trang Đang theo dõi: các phiên đã theo dõi (cùng dạng thẻ với auction_list), tab null = mọi trạng thái công khai. */
    AuctionListResponse list(Long userId, String tab, int page, int pageSize);
}
