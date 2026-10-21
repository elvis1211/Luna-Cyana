package com.nexus.backend.auction.dto.response;

import com.fasterxml.jackson.annotation.JsonProperty;
import com.nexus.backend.common.response.PaginationResponse;
import java.util.List;

/**
 * Danh sách auction có phân trang dành cho Seller (khớp SellerAuctionListResponse trên frontend).
 */
public record SellerAuctionListResponse(
        @JsonProperty("data") List<SellerAuctionResponse> data,
        @JsonProperty("items") List<SellerAuctionResponse> items,
        @JsonProperty("pagination") PaginationResponse pagination,
        @JsonProperty("page") int page,
        @JsonProperty("page_size") int pageSize,
        @JsonProperty("total") long total
) {
    public static SellerAuctionListResponse of(List<SellerAuctionResponse> list, PaginationResponse pagination) {
        return new SellerAuctionListResponse(
                list,
                list,
                pagination,
                pagination.page(),
                pagination.size(),
                pagination.totalItems()
        );
    }
}
