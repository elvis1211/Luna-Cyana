package com.nexus.backend.auction.service;

import com.nexus.backend.auction.dto.request.CreateAuctionRequest;
import com.nexus.backend.auction.dto.request.UpdateAuctionRequest;
import com.nexus.backend.auction.dto.response.SellerAuctionListResponse;
import com.nexus.backend.auction.dto.response.SellerAuctionResponse;
import com.nexus.backend.auction.dto.response.SellerAuctionSummaryResponse;
import java.util.List;

public interface SellerAuctionService {

    /**
     * Act-01 & Act-02: Lấy danh sách auction của seller kèm tìm kiếm (keyword),
     * lọc (tab: ALL, LIVE, UPCOMING, DRAFT, ENDED, CANCELLED hoặc status),
     * sắp xếp (UPCOMING_TIME, ADDED_TIME) và phân trang.
     */
    SellerAuctionListResponse listMyAuctions(Long userId, String tab, String status, String sort, String search, int page, int size);

    /**
     * Act-03: Tạo auction mới cho sản phẩm trong inventory của seller (trạng thái DRAFT hoặc SCHEDULED).
     */
    SellerAuctionResponse createAuction(Long userId, CreateAuctionRequest request);

    /**
     * Act-04: Thống kê số lượng auction của seller (Total, Live now, Upcoming, Drafts, Ended, Cancelled, New this month...).
     */
    SellerAuctionSummaryResponse getMyAuctionSummary(Long userId);

    /**
     * Lấy thông tin chi tiết của một auction (kèm danh sách hình ảnh và lịch sử đặt giá).
     */
    SellerAuctionResponse getAuctionDetail(Long userId, Long auctionId);

    /**
     * Chỉnh sửa thông tin auction (khi auction còn ở trạng thái DRAFT hoặc SCHEDULED chưa tới giờ bắt đầu).
     */
    SellerAuctionResponse updateAuction(Long userId, Long auctionId, UpdateAuctionRequest request);

    /**
     * Hủy auction (khi auction còn ở trạng thái DRAFT hoặc SCHEDULED, hoặc chưa có bid).
     * reason bắt buộc (thiếu => 400); lưu reason, evidence và ghi audit AUCTION_CANCELLED cùng transaction (BR-STA-05).
     */
    SellerAuctionResponse cancelAuction(Long userId, Long auctionId, String reason, List<String> evidence);
}
