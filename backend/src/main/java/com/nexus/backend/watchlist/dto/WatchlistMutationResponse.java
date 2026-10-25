package com.nexus.backend.watchlist.dto;

import com.fasterxml.jackson.annotation.JsonProperty;

/** Body của POST /watchlist/ và DELETE /watchlist/{auction_id} (khớp WatchlistMutationResponse ở FE). */
public record WatchlistMutationResponse(
        @JsonProperty("message") String message,
        @JsonProperty("auction_id") String auctionId) {
}
