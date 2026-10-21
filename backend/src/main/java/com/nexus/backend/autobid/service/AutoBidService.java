package com.nexus.backend.autobid.service;

import com.nexus.backend.autobid.dto.request.AutoBidRequest;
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
}
