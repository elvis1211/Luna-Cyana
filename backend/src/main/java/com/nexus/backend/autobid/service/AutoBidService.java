package com.nexus.backend.autobid.service;

import com.nexus.backend.autobid.dto.request.AutoBidRequest;
import com.nexus.backend.autobid.dto.response.AutoBidDetailResponse;
import com.nexus.backend.autobid.dto.response.AutoBidResponse;

public interface AutoBidService {

    /** Kết quả upsert: created = true -> HTTP 201, false -> HTTP 200. */
    record UpsertResult(AutoBidResponse body, boolean created) {
    }

    /**
     * Tạo hoặc cập nhật auto-bid của user trên một auction rồi chạy engine ngay (có thể đặt bid luôn).
     *
     * @param auctionPublicId "AUC-001" hoặc "1"
     */
    UpsertResult upsert(Long userId, String auctionPublicId, AutoBidRequest request);

    /** Auto-bid của user trên auction; 404 nếu chưa từng bật. */
    AutoBidDetailResponse get(Long userId, String auctionPublicId);

    /** Tắt auto-bid (DEACTIVATED); các bid đã đặt vẫn giữ hiệu lực. 404 nếu chưa từng bật. */
    void deactivate(Long userId, String auctionPublicId);
}
