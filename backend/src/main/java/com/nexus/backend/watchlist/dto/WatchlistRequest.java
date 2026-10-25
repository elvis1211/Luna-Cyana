package com.nexus.backend.watchlist.dto;

import com.fasterxml.jackson.annotation.JsonProperty;

/** Body của POST /watchlist/. */
public record WatchlistRequest(
        @JsonProperty("auction_id") String auctionId) {
}
